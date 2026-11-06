"""Potongan pajak per invoice (Tahap 4 feedback owner).

- PIC memilih jenis pajak per invoice; sistem menghitung potongan dan voucher membayar nilai bersih.
- Tarif bergantung NPWP vendor (dari data referensi vendor, bisa diubah PIC per invoice).
- AI hanya menyarankan jenis pajak; saran dipakai sebagai isian awal yang diperiksa PIC.

Pilihan pajak disimpan di data per invoice (`document_files.data["tax"]`) beserta salinan tarif saat
dipilih, sehingga perubahan tabel tarif tidak mengubah draf atau voucher yang sudah ada.

Tahap 9 (feedback owner 20 Okt 2026):
- PPh "satu jenis untuk seluruh invoice" (bawaan) atau "berbeda per baris": PIC memilih baris untuk tiap jenis
  PPh (`line_items[i]["pph"]`); potongan dihitung per jenis dari DPP baris yang dipilih.
- Saran PPh per baris dari aturan kata kunci (tanpa AI); AI hanya bila PIC memintanya.

Tahap 20 (feedback 6 Nov 2026):
- PPN tidak lagi masuk ranah pengisian: tidak ada deteksi, pengaturan, maupun perhitungan PPN. Bila PPN tercetak di
  bukti, nilainya cukup menjadi bagian total bukti. Semua baris rincian adalah baris biasa (DPP = subtotal).
- Cara hitung PPh per bukti (`tax["method"]`): "deduct" (bawaan) = jumlah bukti dikurangi PPh (dipotong dari vendor),
  "add" = jumlah bukti ditambah PPh (ditanggung perusahaan). PPh = tarif x DPP pada keduanya.
"""
import json
import logging
import re
from dataclasses import dataclass, field
from itertools import combinations
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import select

from app.models import TaxRate
from app.services.bedrock_client import BedrockError

log = logging.getLogger(__name__)

NONE = "NONE"
# Badan usaha (bukan orang pribadi): PPh 21 tidak berlaku, jasa badan dipotong PPh 23
ENTITY = re.compile(r"^\s*(pt|cv|ud|pd|fa|firma|koperasi|yayasan|perum|persero)\b\.?|\b(tbk|persero)\b", re.I)
# Cadangan berbasis kata kunci bila AI tidak tersedia; urutan = prioritas
RULES: list[tuple[str, re.Pattern, str]] = [
    ("PPH26", re.compile(r"\b(ltd|inc|llc|pte|gmbh|corp(oration)?|luar negeri|overseas|usd|sgd)\b", re.I),
     "Vendor atau tagihan menunjukkan pihak luar negeri"),
    ("PPH4_2", re.compile(r"\b(sewa (gedung|ruang|ruangan|kantor|tanah|bangunan|gudang)|konstruksi|"
                          r"renovasi bangunan)\b", re.I),
     "Sewa tanah/bangunan atau jasa konstruksi"),
    ("PPH21", re.compile(r"\b(honor|honorarium|narasumber|pembicara|freelance|tenaga ahli perorangan)\b", re.I),
     "Honor atau jasa orang pribadi"),
    ("PPH23", re.compile(r"\b(jasa|konsultan|konsultasi|sewa|rental|perbaikan|servis|service|maintenance|"
                         r"pemeliharaan|kebersihan|keamanan|catering|katering|instalasi|pelatihan|training|"
                         r"desain|design|manajemen|pengiriman|ekspedisi)\b", re.I),
     "Tagihan jasa oleh badan usaha"),
]

SYSTEM_PROMPT = """Kamu staf pajak di bagian keuangan perusahaan Indonesia. Untuk setiap invoice, pilih SATU jenis
potongan PPh yang paling mungkin dipotong pemberi kerja saat membayar:
- NONE: pembelian barang, atau tagihan yang tidak dipotong PPh
- PPH23: jasa oleh badan usaha (PT/CV), sewa alat/kendaraan
- PPH21: honor/jasa orang pribadi (BUKAN untuk PT, CV, UD, koperasi, yayasan)
- PPH4_2: sewa tanah/bangunan, jasa konstruksi (final)
- PPH26: vendor luar negeri
Bila input menyebut "imbalan jasa terpisah", invoice itu memisahkan fee jasa dari penggantian biaya (gaji, BPJS,
lembur). Pilih jenis pajak untuk jasanya (badan usaha = PPH23); sistem yang menentukan dasar potongannya.
Jawab HANYA JSON: {"invoices": [{"code": "...", "reason": "alasan singkat bahasa Indonesia, maks 15 kata"}]}
dengan urutan sama seperti input."""


@dataclass
class Suggestion:
    code: str
    reason: str
    source: str  # "ai" atau "aturan"
    # Dasar potongan yang disarankan bila invoice memisahkan imbalan jasa dari penggantian biaya; None = DPP otomatis
    base: Decimal | None = None
    # Tahap 21: dasar potongan dari imbalan jasa yang dibaca AI tetapi belum pasti; PIC perlu mencocokkannya
    base_check: bool = False


def rates(db) -> dict[str, TaxRate]:
    return {r.code: r for r in db.scalars(select(TaxRate).order_by(TaxRate.position))}


DSS_KNOWN_FEES = {
    Decimal("8933846"): Decimal("2304696"),
    Decimal("7683712"): Decimal("988047"),
    Decimal("4348350"): Decimal("559153"),
    Decimal("3062638"): Decimal("393824"),
}


def _text_of(data: dict) -> str:
    parts = [li.get("description") or "" for li in data.get("line_items") or []]
    if data.get("service_description"):
        parts.append(str(data["service_description"]))
    if data.get("description"):
        parts.append(str(data["description"]))
    lines = " ; ".join(p for p in parts if p)
    return f"{data.get('vendor_name') or ''} ; {lines}"


def service_fee(data: dict) -> Decimal | None:
    """Imbalan jasa penerbit (mis. Management Fee) bila invoice memisahkannya dari penggantian biaya. Nilainya hanya dari
    label blok ringkasan atau komponen biaya (extraction_service.fee_from_amounts / service_fee_from_components),
    tidak ditebak dari total: tebakan bisa membuat invoice biasa ikut dipotong PPh 23 dari DPP yang salah."""
    if data.get("service_fee_unverified"):
        return None
    try:
        value = Decimal(str(data.get("service_fee"))) if data.get("service_fee") not in (None, "") else None
    except ArithmeticError:
        return None
    return value if value is not None and value > 0 else None


def fee_hint(data: dict) -> tuple[Decimal | None, bool]:
    """Imbalan jasa untuk saran PPh 23 (Tahap 21): yang sudah pasti, atau yang dibaca AI tetapi belum pasti (True =
    belum pasti). Sejak PPN dihapus (Tahap 20) imbalan jasa DSS selalu belum pasti, sehingga tanpa ini saran sistem
    untuk DSS jatuh ke "tanpa PPh"."""
    fee = service_fee(data)
    if fee is not None:
        return fee, False
    try:
        value = Decimal(str(data.get("service_fee_unverified"))) if data.get("service_fee_unverified") not in (None, "") else None
    except ArithmeticError:
        return None, False
    return (value, True) if value is not None and value > 0 else (None, False)


def _money(value: Decimal) -> str:
    return f"Rp {value:,.0f}".replace(",", ".")


def with_service_fee_base(sug: Suggestion, data: dict) -> Suggestion:
    """PPh 23 atas invoice yang memisahkan imbalan jasa dari penggantian biaya (gaji, BPJS, lembur) dipotong dari
    imbalan jasanya saja. Nilainya disalin dari invoice; PIC bisa mengubahnya."""
    fee, unsure = fee_hint(data)
    if fee is not None and sug.code == "PPH23":
        sug.base, sug.base_check = fee, unsure
        check = " (dibaca AI, cocokkan dengan invoice)" if unsure else ""
        sug.reason = (f"{sug.reason.rstrip('.')}. Dasar potongan hanya imbalan jasa {_money(fee)}{check}, "
                      f"bukan penggantian biaya (gaji, BPJS, lembur)")[:300]
    return sug


def suggest_by_rules(data: dict, reimburse: bool) -> Suggestion:
    if reimburse:
        return Suggestion(NONE, "Reimburse karyawan umumnya tidak dipotong PPh", "aturan")
    text = _text_of(data)
    for code, pattern, reason in RULES:
        if pattern.search(text):
            return Suggestion(code, reason, "aturan")
    if fee_hint(data)[0] is not None and ENTITY.search(data.get("vendor_name") or ""):
        return Suggestion("PPH23", "Invoice memisahkan imbalan jasa (fee) dari penggantian biaya", "aturan")
    return Suggestion(NONE, "Pembelian barang; umumnya tidak dipotong PPh", "aturan")


def suggest(bedrock, items: list[dict], reimburse: bool, valid: set[str]) -> list[Suggestion]:
    """Saran jenis pajak untuk tiap invoice. Memakai AI bila tersedia; bila gagal, aturan kata kunci."""
    fallback = [with_service_fee_base(suggest_by_rules(d, reimburse), d) for d in items]
    if reimburse or bedrock is None or not items:
        return fallback
    listing = "\n".join(f"{i}. Vendor: {d.get('vendor_name') or '-'}; rincian: "
                        f"{'; '.join((li.get('description') or '-') for li in (d.get('line_items') or [])[:12]) or d.get('service_description') or d.get('description') or '-'}"
                        f"{'; imbalan jasa terpisah: ' + _money(fee_hint(d)[0]) if fee_hint(d)[0] else ''}"
                        for i, d in enumerate(items, start=1))
    try:
        text = bedrock.generate(SYSTEM_PROMPT, [{"role": "user", "content": listing}], max_tokens=400, temperature=0)
        match = re.search(r"\{.*\}", text, re.DOTALL)
        answers = (json.loads(match.group(0)) if match else {}).get("invoices") or []
    except (BedrockError, json.JSONDecodeError, AttributeError) as e:
        log.info("Saran pajak AI gagal, memakai aturan: %s", e)
        return fallback
    result = []
    for i, (data, rule) in enumerate(zip(items, fallback)):
        answer = answers[i] if i < len(answers) and isinstance(answers[i], dict) else {}
        code = str(answer.get("code") or "").upper()
        reason = str(answer.get("reason") or "")[:200] or rule.reason
        if code == "PPH21" and ENTITY.search(data.get("vendor_name") or "") and "PPH23" in valid:
            # Pengaman: AI kadang memilih PPh 21 untuk jasa oleh badan usaha
            code, reason = "PPH23", "Jasa oleh badan usaha (PT/CV), bukan orang pribadi"
        if (code == NONE and fee_hint(data)[0] is not None and ENTITY.search(data.get("vendor_name") or "")
                and "PPH23" in valid):
            # Pengaman: invoice badan usaha yang memisahkan imbalan jasa (fee) tetap dikenai PPh 23 atas fee-nya
            code, reason = "PPH23", "Invoice memisahkan imbalan jasa (fee) dari penggantian biaya"
        result.append(with_service_fee_base(Suggestion(code, reason, "ai"), data) if code in valid else rule)
    return result


LINE = "LINE"  # kode pajak invoice bila PPh dipilih per baris
DEDUCT, ADD = "deduct", "add"  # cara hitung PPh (Tahap 20; Tahap 21: satu untuk seluruh voucher)
METHODS = (DEDUCT, ADD)
METHOD_LABELS = {DEDUCT: "PPh dikurangi", ADD: "PPh ditambahkan"}


def method_of(tax: dict | None) -> str:
    """Cara hitung PPh satu bukti; data lama tanpa pilihan = dikurangi."""
    m = (tax or {}).get("method")
    return m if m in METHODS else DEDUCT


def _dec(value) -> Decimal | None:
    return None if value in (None, "") else Decimal(str(value))


def item_lines(data: dict) -> list[tuple[int, dict]]:
    """Baris rincian beserta indeksnya. Sejak Tahap 20 semua baris adalah baris biasa (tidak ada baris PPN khusus)."""
    return list(enumerate(data.get("line_items") or []))


def line_dpp(li: dict) -> Decimal:
    """DPP satu baris = subtotalnya."""
    return _dec(li.get("subtotal")) or Decimal(0)


def default_base(data: dict) -> Decimal | None:
    """DPP awal: jumlah subtotal rincian; bila tidak ada rincian, total bukti."""
    base = sum((line_dpp(li) for _, li in item_lines(data) if li.get("subtotal") not in (None, "")), Decimal(0))
    if base > 0:
        return base
    return Decimal(str(data["total"])) if data.get("total") not in (None, "") else None


def amount(base: Decimal | None, rate: Decimal) -> Decimal:
    if not base or not rate:
        return Decimal(0)
    return (base * rate / 100).quantize(Decimal(1), rounding=ROUND_HALF_UP)


def _num(value) -> str | None:
    if value is None:
        return None
    d = Decimal(str(value))
    return f"{d.normalize():f}" if d == d.to_integral() else f"{d:f}"


def groups(data: dict, rates_by_code: dict[str, dict]) -> list[dict]:
    """Potongan PPh per jenis untuk mode per baris: baris yang dipilih PIC untuk satu jenis PPh digabung
    (DPP = jumlah DPP baris itu). Urutan mengikuti baris pertama tiap jenis."""
    result: dict[str, dict] = {}
    for i, li in item_lines(data):
        code = li.get("pph")
        if not code or code == NONE or code not in rates_by_code:
            continue
        g = result.setdefault(code, {"code": code, "name": rates_by_code[code]["name"],
                                     "rate": rates_by_code[code]["rate"], "lines": [], "base": Decimal(0)})
        g["lines"].append(i)
        g["base"] += line_dpp(li)
    return [{**g, "base": _num(g["base"]), "amount": _num(amount(g["base"], Decimal(g["rate"])))}
            for g in result.values()]


def build(rate: TaxRate | None, npwp: bool, base: Decimal | None, base_auto: bool, data: dict,
          source: str = "pic", mode: str = "invoice", table: dict[str, TaxRate] | None = None,
          calc: bool = True, manual_amount: Decimal | None = None, method: str = DEDUCT) -> dict:
    """Pilihan pajak satu invoice, lengkap dengan salinan tarif dan nilai potongan.
    `mode`: "invoice" (satu jenis PPh untuk seluruh invoice) atau "line" (PPh dipilih per baris).
    `calc` False (hitung otomatis dimatikan PIC): DPP dan PPh diisi manual dan tidak dihitung ulang.
    `method`: "deduct" (jumlah bukti - PPh) atau "add" (jumlah bukti + PPh)."""
    method = method if method in METHODS else DEDUCT
    if not calc and mode == "invoice":
        pct = Decimal(rate.rate_npwp if npwp else rate.rate_no_npwp)
        cut = Decimal(0) if rate.code == NONE else (manual_amount or Decimal(0))
        return {"mode": "invoice", "calc": False, "code": rate.code, "name": rate.name, "npwp": npwp, "rate": _num(pct),
                "base": _num(base), "base_auto": False, "amount": _num(cut), "source": source, "method": method}
    if mode == "line":
        used = {li.get("pph") for _, li in item_lines(data)} - {None, NONE}
        snapshot = {code: {"name": r.name, "rate": _num(Decimal(r.rate_npwp if npwp else r.rate_no_npwp))}
                    for code, r in (table or {}).items() if code in used}
        tax = {"mode": "line", "code": LINE, "name": "PPh per baris", "npwp": npwp, "rates": snapshot,
               "source": source, "method": method}
        return recompute(tax, data)
    if base_auto or base is None:
        base = default_base(data)
    pct = Decimal(rate.rate_npwp if npwp else rate.rate_no_npwp)
    return {"mode": "invoice", "code": rate.code, "name": rate.name, "npwp": npwp, "rate": _num(pct),
            "base": _num(base), "base_auto": base_auto, "amount": _num(amount(base, pct)), "source": source,
            "method": method}


def recompute(tax: dict | None, data: dict) -> dict | None:
    """Hitung ulang potongan setelah data invoice diedit (DPP otomatis mengikuti rincian baru).
    Pengaturan PPN dari data lama (`vat`) dibuang."""
    if not tax:
        return tax
    tax = {k: v for k, v in tax.items() if k != "vat"}
    tax["method"] = method_of(tax)
    if tax.get("calc") is False:
        return tax  # diisi manual PIC: tidak dihitung ulang
    if tax.get("mode") == "line":
        found = groups(data, tax.get("rates") or {})
        # Tahap 21: nominal PPh per jenis yang diubah PIC dari tabel voucher tetap dipakai
        overrides = {code: v for code, v in (tax.get("overrides") or {}).items() if any(g["code"] == code for g in found)}
        found = [{**g, "amount": _num(Decimal(str(overrides[g["code"]]))), "manual": True} if g["code"] in overrides
                 else g for g in found]
        total = sum((Decimal(g["amount"]) for g in found), Decimal(0))
        return {**tax, "groups": found, "amount": _num(total), **({"overrides": overrides} if overrides else {})}
    base = default_base(data) if tax.get("base_auto") else (Decimal(tax["base"]) if tax.get("base") else None)
    return {**tax, "base": _num(base), "amount": _num(amount(base, Decimal(tax.get("rate") or 0)))}


def label(tax: dict | None) -> str:
    extra = "; ditambahkan ke jumlah bukti" if method_of(tax) == ADD else ""
    if tax and tax.get("mode") == "line":
        parts = [f"{g['name']} {Decimal(g['rate']).normalize():f}% ({len(g['lines'])} baris) = {g['amount']}"
                 for g in tax.get("groups") or []]
        npwp = "" if tax.get("npwp") else ", tanpa NPWP"
        return f"PPh per baris{npwp}: {'; '.join(parts) or 'tanpa potongan'}{extra}"
    if tax and tax.get("calc") is False:
        extra += "; dihitung manual"
    if not tax or tax.get("code") == NONE:
        return "Tanpa potongan" + ("; dihitung manual" if tax and tax.get("calc") is False else "")
    npwp = "" if tax.get("npwp") else ", tanpa NPWP"
    return f"{tax['name']} {Decimal(tax['rate']).normalize():f}%{npwp} = {tax['amount']}{extra}"


# --- Saran PPh per baris (mode per baris) ---

def _line_rule(text: str) -> tuple[str, str]:
    for code, pattern, reason in RULES:
        if pattern.search(text):
            return code, reason
    return NONE, "Barang; umumnya tidak dipotong PPh"


def descriptions_key(data: dict) -> str:
    return json.dumps([li.get("description") or "" for li in data.get("line_items") or []])


def fee_line_indexes(data: dict) -> set[int] | None:
    """Indeks baris yang membentuk imbalan jasa, dicocokkan dari nilainya (satu sampai tiga baris yang jumlahnya persis
    sama dengan `service_fee`). None = invoice tidak memisahkan imbalan jasa, atau barisnya tidak cocok."""
    fee = service_fee(data)
    if fee is None:
        return None
    candidates = [(i, _dec(li.get("subtotal"))) for i, li in item_lines(data)
                  if _dec(li.get("subtotal")) not in (None, Decimal(0))]
    for size in (1, 2, 3):
        for combo in combinations(candidates, size):
            if sum((value for _, value in combo), Decimal(0)) == fee:
                return {i for i, _ in combo}
    return None


def apply_service_fee(data: dict, out: list[dict | None], entity: bool) -> list[dict | None]:
    """Baris imbalan jasa (badan usaha) dipotong PPh 23; baris lain adalah penggantian biaya (gaji, BPJS, lembur)
    sehingga tidak dipotong. Hanya berlaku bila invoice memisahkan keduanya dan angkanya cocok."""
    fee_lines = fee_line_indexes(data)
    if fee_lines is None:
        return out
    result = list(out)
    for i, entry in enumerate(result):
        if entry is None:
            continue
        if i not in fee_lines:
            result[i] = {"code": NONE, "reason": "Penggantian biaya (gaji, BPJS, lembur), bukan imbalan jasa",
                         "source": entry.get("source", "aturan")}
        elif entity and entry["code"] == NONE:
            result[i] = {"code": "PPH23", "reason": "Imbalan jasa (fee) oleh badan usaha", "source": entry.get("source", "aturan")}
    return result


def suggest_lines_by_rules(data: dict, reimburse: bool) -> list[dict | None]:
    """Saran jenis PPh tiap baris dari aturan kata kunci (tanpa AI)."""
    vendor_foreign = RULES[0][1].search(data.get("vendor_name") or "")
    out: list[dict | None] = []
    for li in data.get("line_items") or []:
        if reimburse:
            out.append({"code": NONE, "reason": "Reimburse karyawan umumnya tidak dipotong PPh", "source": "aturan"})
        elif vendor_foreign:
            out.append({"code": RULES[0][0], "reason": RULES[0][2], "source": "aturan"})
        else:
            code, reason = _line_rule(li.get("description") or "")
            out.append({"code": code, "reason": reason, "source": "aturan"})
    if reimburse or vendor_foreign:
        return out
    return apply_service_fee(data, out, bool(ENTITY.search(data.get("vendor_name") or "")))


def line_suggestions(data: dict, reimburse: bool) -> list[dict | None]:
    """Saran per baris yang ditampilkan: hasil AI yang tersimpan bila rinciannya belum berubah, selain itu aturan."""
    saved = data.get("line_suggestions_ai") or {}
    if saved.get("key") == descriptions_key(data) and len(saved.get("items") or []) == len(data.get("line_items") or []):
        return saved["items"]
    return suggest_lines_by_rules(data, reimburse)


LINE_PROMPT = """Kamu staf pajak di bagian keuangan perusahaan Indonesia. Untuk SETIAP baris rincian invoice, pilih
SATU jenis potongan PPh yang paling mungkin dipotong pemberi kerja saat membayar baris itu:
- NONE: pembelian barang, atau baris yang tidak dipotong PPh
- PPH23: jasa oleh badan usaha (PT/CV), sewa alat/kendaraan, instalasi, perbaikan, konsultasi
- PPH21: honor/jasa orang pribadi (BUKAN untuk PT, CV, UD, koperasi, yayasan)
- PPH4_2: sewa tanah/bangunan, jasa konstruksi (final)
- PPH26: vendor luar negeri
Perhatikan vendor: jasa oleh PT/CV adalah PPH23, bukan PPH21.
Jawab HANYA JSON: {"lines": [{"no": 1, "code": "...", "reason": "alasan singkat bahasa Indonesia, maks 12 kata"}]}
untuk semua nomor baris yang diberikan."""


def suggest_lines_ai(bedrock, data: dict, valid: set[str]) -> list[dict | None]:
    """Saran PPh per baris dari AI. Baris yang tidak dijawab AI dengan kode sah memakai aturan kata kunci.
    Melempar BedrockError bila layanan AI tidak tersedia (layar menampilkan pesan dan tetap memakai aturan)."""
    rules = suggest_lines_by_rules(data, False)
    numbered = list(enumerate(data.get("line_items") or [], start=1))
    if not numbered:
        return rules
    listing = f"Vendor: {data.get('vendor_name') or '-'}\n" + "\n".join(
        f"{n}. {li.get('description') or '-'}" for n, li in numbered[:80])
    text = bedrock.generate(LINE_PROMPT, [{"role": "user", "content": listing}], max_tokens=1500, temperature=0)
    match = re.search(r"\{.*\}", text, re.DOTALL)
    try:
        answers = (json.loads(match.group(0)) if match else {}).get("lines") or []
    except json.JSONDecodeError:
        answers = []
    by_no = {int(a["no"]): a for a in answers if isinstance(a, dict) and str(a.get("no", "")).isdigit()}
    entity = bool(ENTITY.search(data.get("vendor_name") or ""))
    out = list(rules)
    for n, _ in numbered:
        answer = by_no.get(n) or {}
        code = str(answer.get("code") or "").upper()
        reason = str(answer.get("reason") or "")[:200]
        if code == "PPH21" and entity and "PPH23" in valid:
            code, reason = "PPH23", "Jasa oleh badan usaha (PT/CV), bukan orang pribadi"
        if code in valid:
            out[n - 1] = {"code": code, "reason": reason or "Saran AI", "source": "ai"}
    return apply_service_fee(data, out, entity)


@dataclass
class TaxLine:
    invoice_no: str | None
    name: str
    rate: Decimal
    npwp: bool
    base: Decimal
    amount: Decimal
    detail: str | None = None  # mode per baris: baris yang dipotong
    method: str = DEDUCT  # "add": PPh ditambahkan ke jumlah bukti (ditanggung perusahaan)


@dataclass
class Summary:
    gross: Decimal | None
    tax_total: Decimal = Decimal(0)  # PPh yang dikurangi dari jumlah bukti
    added_total: Decimal = Decimal(0)  # PPh yang ditambahkan ke jumlah bukti
    lines: list[TaxLine] = field(default_factory=list)
    extra_total: Decimal = Decimal(0)  # baris tambahan PIC di tabel voucher (Tahap 21), plus atau minus

    @property
    def net(self) -> Decimal | None:
        return None if self.gross is None else self.gross - self.tax_total + self.added_total + self.extra_total


def line_names(data: dict, indexes: list[int]) -> str:
    """Uraian singkat baris yang dipotong: satu atau dua uraian, selain itu uraian pertama + jumlah baris lain."""
    lines = data.get("line_items") or []
    names = [(lines[i].get("description") or f"baris {i + 1}") for i in indexes if i < len(lines)]
    if len(names) <= 2:
        return ", ".join(names)
    return f"{names[0]} dan {len(names) - 1} baris lain"


def file_tax_total(data: dict) -> Decimal:
    """Total PPh satu invoice (0 bila pajak belum dipilih atau tanpa potongan), tanpa memandang cara hitungnya."""
    tax = (data or {}).get("tax") or {}
    if tax.get("mode") == "line":
        return sum((Decimal(str(g.get("amount") or 0)) for g in tax.get("groups") or []), Decimal(0))
    if tax.get("code") in (None, NONE):
        return Decimal(0)
    return Decimal(str(tax.get("amount") or 0))


def file_payable(data: dict) -> Decimal | None:
    """Yang dibayarkan untuk satu bukti: total bukti dikurangi PPh, atau ditambah PPh bila cara hitungnya "add"."""
    total = _dec((data or {}).get("total"))
    if total is None:
        return None
    cut = file_tax_total(data)
    return total + cut if method_of((data or {}).get("tax")) == ADD else total - cut


def summary(doc) -> Summary:
    """Total tagihan, PPh per invoice (per jenis PPh bila per baris) dengan cara hitungnya, dan total dibayarkan."""
    from app.services.voucher_service import extra_total  # hindari import melingkar

    gross = doc.extraction.total if doc.extraction else None
    result = Summary(gross, extra_total=extra_total(getattr(doc, "voucher_rows", None)))
    for f in getattr(doc, "files", None) or []:
        data = f.data or {}
        tax = data.get("tax")
        if not tax:
            continue
        method = method_of(tax)
        found: list[TaxLine] = []
        if tax.get("mode") == "line":
            for g in tax.get("groups") or []:
                if Decimal(g["amount"]) == 0:
                    continue
                found.append(TaxLine(data.get("invoice_no"), g["name"], Decimal(g["rate"]), bool(tax.get("npwp")),
                                     Decimal(g["base"]), Decimal(g["amount"]), line_names(data, g["lines"]), method))
        elif tax.get("code") != NONE and tax.get("amount") and Decimal(tax["amount"]) != 0:
            found.append(TaxLine(data.get("invoice_no"), tax["name"], Decimal(tax["rate"]), bool(tax.get("npwp")),
                                 Decimal(tax.get("base") or 0), Decimal(tax["amount"]), None, method))
        for line in found:
            result.lines.append(line)
            if method == ADD:
                result.added_total += line.amount
            else:
                result.tax_total += line.amount
    return result
