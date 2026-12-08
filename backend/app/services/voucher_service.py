"""Pembuatan voucher PDF setelah disetujui (F5). Target <= 3 detik (FR-5.1).

Kop memakai logo klien yang mengajukan. Teks batas otorisasi (FR-5.2) tidak lagi dicetak atas permintaan
owner (19 Okt 2026).
"""
import io
from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal
from zoneinfo import ZoneInfo

from fpdf import FPDF, FontFace
from PIL import Image
from fpdf.enums import TableCellFillMode
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import BACKEND_DIR, settings
from app.models import Document, User, Voucher
from app.services import audit_service, signature_service, storage, tax_service, voucher_attachments
from app.services.signer_service import COMPANY_POSITION
from app.services.verification import rupiah

TEAL = (54, 127, 137)  # #367F89, teal brand amiga yang cukup kontras untuk teks putih
PINK = (255, 128, 180)  # #FF80B4
WIB = ZoneInfo("Asia/Jakarta")


LOGO = BACKEND_DIR / "app" / "assets" / "logo-amiga.png"  # logo resmi amiga (250x78 px)


def brand_header(pdf: FPDF, page_width: float, title: str) -> None:
    """Kop dokumen: logo amiga di kiri, jenis dokumen di kanan, garis teal + pink di bawah."""
    pdf.image(str(LOGO), x=12, y=7, h=13)  # lebar mengikuti rasio logo
    pdf.set_text_color(*TEAL)
    pdf.set_font("Helvetica", "B", 11)
    pdf.set_xy(page_width - 12 - 120, 8.5)
    pdf.cell(120, 5, title, align="R")
    pdf.set_font("Helvetica", "", 8.5)
    pdf.set_text_color(90, 105, 110)
    pdf.set_xy(page_width - 12 - 120, 14)
    pdf.cell(120, 4.5, "Back Office as A Service", align="R")
    pdf.set_fill_color(*TEAL)
    pdf.rect(0, 24, page_width, 1.2, style="F")
    pdf.set_fill_color(*PINK)
    pdf.rect(0, 25.2, page_width, 0.8, style="F")
    pdf.set_text_color(15, 23, 42)


def client_header(pdf: FPDF, client, title: str) -> None:
    """Kop Voucher Pengeluaran: logo klien yang mengajukan (nama klien bila belum ada logo), jenis dokumen
    di kanan. Logo dan tagline amiga tidak dicetak (feedback owner 19 Okt 2026)."""
    logo = getattr(client, "logo_png", None)
    if logo:
        with Image.open(io.BytesIO(logo)) as img:
            ratio = img.width / img.height
        h = 13 if 13 * ratio <= 70 else 70 / ratio  # tinggi 13 mm, lebar maks. 70 mm
        pdf.image(io.BytesIO(logo), x=12, y=7 + (13 - h) / 2, h=h)
    else:
        pdf.set_font("Helvetica", "B", 13)
        pdf.set_text_color(15, 23, 42)
        pdf.set_xy(12, 9)
        pdf.cell(110, 7, _t(client.name))
    pdf.set_text_color(51, 65, 85)
    pdf.set_font("Helvetica", "B", 11)
    pdf.set_xy(210 - 12 - 80, 10.5)
    pdf.cell(80, 5, title, align="R")
    pdf.set_draw_color(51, 65, 85)
    pdf.set_line_width(0.4)
    pdf.line(12, 24, 198, 24)
    pdf.set_line_width(0.2)
    pdf.set_text_color(15, 23, 42)


def _simulation_mark(pdf: FPDF) -> None:
    """Tanda SIMULASI diagonal di setiap halaman: tidak bisa dipakai sebagai voucher resmi."""
    pdf.set_auto_page_break(False)
    for page in range(1, pdf.page_no() + 1):
        pdf.page = page
        with pdf.local_context(fill_opacity=0.12, text_color=(176, 48, 106)):
            pdf.set_font("Helvetica", "B", 64)
            with pdf.rotation(35, x=105, y=150):
                pdf.set_xy(5, 140)
                pdf.cell(200, 24, "SIMULASI", align="C")
        pdf.set_xy(12, 287)
        pdf.set_font("Helvetica", "B", 8)
        pdf.set_text_color(176, 48, 106)
        pdf.cell(186, 4, "SIMULASI - bukan voucher resmi. Nomor voucher terbit setelah disetujui Finance Reviewer.",
                 align="C")
    pdf.set_text_color(15, 23, 42)


def next_voucher_no(db: Session, now: datetime) -> str:
    """VCH/2026/10/0001: urut per bulan (WIB)."""
    now = now.astimezone(WIB)
    prefix = f"{settings.voucher_prefix}/{now:%Y/%m}/"
    count = db.scalar(select(func.count()).select_from(Voucher).where(Voucher.voucher_no.like(f"{prefix}%")))
    return f"{prefix}{count + 1:04d}"


def _t(value) -> str:
    """Font bawaan PDF hanya Latin-1; karakter lain diganti tanda tanya, bukan error."""
    return ("-" if value in (None, "") else str(value)).encode("latin-1", "replace").decode("latin-1")


def _money(value: Decimal | None) -> str:
    return "-" if value is None else rupiah(value)


# Tahap 26: ukuran huruf tabel voucher. None = Otomatis; angka manual dibatasi 7,5-11 pt (kop dan kotak tetap)
FONT_DEFAULT, FONT_MIN, FONT_MAX = 9.0, 7.5, 11.0
CARRY_ROWS = 2  # baris terakhir yang ikut pindah bersama TOTAL dan kotak tanda tangan bila tetap tidak muat


@dataclass(frozen=True)
class VoucherStyle:
    font_pt: float = FONT_DEFAULT
    compact: bool = False  # jarak tabel-kotak dan tinggi kotak tanda tangan diringkas
    carry: int = 0  # jumlah baris terakhir yang dipindah ke halaman baru bersama TOTAL dan kotak


@dataclass
class VoucherLayout:
    """Hasil tata letak: ukuran huruf terpakai, jumlah halaman voucher (tanpa lampiran), dan apakah semua kotak
    tanda tangan berada di halaman yang sama dengan TOTAL."""
    font_pt: float
    pages: int
    signature_with_total: bool
    auto: bool
    carried: int = 0

    def header(self) -> str:
        return (f"font={self.font_pt:g}; pages={self.pages}; signature_with_total={int(self.signature_with_total)}; "
                f"auto={int(self.auto)}; carried={self.carried}")


def check_font_pt(value) -> float | None:
    """None/kosong = Otomatis; angka dibulatkan ke 0,5 pt dan harus di rentang 7,5-11."""
    if value in (None, ""):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        raise ValueError("Ukuran huruf harus angka") from None
    if not FONT_MIN <= number <= FONT_MAX:
        raise ValueError(f"Ukuran huruf tabel harus {FONT_MIN:g}-{FONT_MAX:g} pt")
    return round(number * 2) / 2


def _candidates(font_pt: float | None) -> list[VoucherStyle]:
    """Urutan percobaan. Otomatis: biasa, ringkas, huruf turun 0,5 pt sampai 7,5 pt, lalu baris terakhir ikut
    pindah. Manual: ukuran itu saja (biasa, ringkas, lalu baris terakhir ikut pindah)."""
    if font_pt is None:
        fonts = [FONT_DEFAULT - 0.5 * i for i in range(int((FONT_DEFAULT - FONT_MIN) / 0.5) + 1)]
        return ([VoucherStyle(FONT_DEFAULT), *[VoucherStyle(f, compact=True) for f in fonts]]
                + [VoucherStyle(FONT_DEFAULT, compact=True, carry=CARRY_ROWS)])
    return [VoucherStyle(font_pt), VoucherStyle(font_pt, compact=True),
            VoucherStyle(font_pt, compact=True, carry=CARRY_ROWS)]


def render_voucher(doc: Document, voucher_no: str, approver: User, approved_at: datetime,
                   signatures: list[bytes | None] | None = None, simulation: bool = False,
                   submitter: str | None = None, font_pt: float | None = None) -> bytes:
    """`signatures`: spesimen tanda tangan elektronik per penanda tangan di `doc.signers` (urutan sama).
    `simulation`: simulasi untuk PIC sebelum dikirim ke reviewer; diberi tanda SIMULASI di setiap halaman.
    `submitter`: nama pengaju untuk kop (Tahap 23); kosong = dari penanda tangan "Diajukan oleh".
    `font_pt`: ukuran huruf tabel (Tahap 26); None = Otomatis."""
    return layout_voucher(doc, voucher_no, approver, approved_at, signatures, simulation, submitter, font_pt)[0]


def layout_voucher(doc: Document, voucher_no: str, approver: User, approved_at: datetime,
                   signatures: list[bytes | None] | None = None, simulation: bool = False,
                   submitter: str | None = None, font_pt: float | None = None) -> tuple[bytes, VoucherLayout]:
    """Voucher PDF dan tata letaknya (Tahap 26). Voucher dirender di memori dengan gaya berurutan (_candidates)
    sampai TOTAL dan semua kotak tanda tangan satu halaman, supaya kotak tidak pernah berdiri sendiri di halaman
    baru. Bila tidak ada yang muat, gaya terakhir memindah baris terakhir bersama TOTAL dan kotak."""
    tries = _candidates(font_pt)
    for i, style in enumerate(tries):
        pdf, meta = _draw(doc, voucher_no, approved_at, signatures or [], simulation, submitter, style)
        if meta["together"] or i == len(tries) - 1:
            layout = VoucherLayout(font_pt=style.font_pt, pages=pdf.page_no(), signature_with_total=meta["together"],
                                   auto=font_pt is None, carried=meta["carried"])
            _page_footer(pdf, "SIMULASI" if simulation else voucher_no)
            if simulation:
                _simulation_mark(pdf)
            return bytes(pdf.output()), layout
    raise AssertionError("tidak terjangkau")


def _page_footer(pdf: FPDF, label: str) -> None:
    """U26.1: "Halaman 1 dari 2 - nomor voucher" di kaki setiap halaman voucher (lampiran punya penanda sendiri)."""
    total = pdf.page_no()
    pdf.set_auto_page_break(False)
    for page in range(1, total + 1):
        pdf.page = page
        pdf.set_xy(12, 291)
        pdf.set_font("Helvetica", "", 7)
        pdf.set_text_color(110, 120, 125)
        pdf.cell(186, 3.5, _t(f"Halaman {page} dari {total} - {label}"), align="R")
    pdf.set_text_color(15, 23, 42)


def _draw(doc: Document, voucher_no: str, approved_at: datetime, signatures: list[bytes | None], simulation: bool,
          submitter: str | None, style: VoucherStyle) -> tuple[FPDF, dict]:
    approved_at = approved_at.astimezone(WIB)
    pdf = FPDF(format="A4")
    pdf.set_auto_page_break(True, margin=18)
    pdf.add_page()

    client_header(pdf, doc.client, "Simulasi Voucher Pengeluaran" if simulation else "Voucher Pengeluaran")
    pdf.set_y(32)

    rows, paid = voucher_table(doc)
    # Kop mengikuti contoh voucher klien (Tahap 23): pita judul, lalu Nomor, Nama pengaju, Peruntukan, Tanggal, Nominal.
    # Klien, Request ID, vendor, serta nomor dan tanggal invoice tetap tidak dicetak (feedback owner 19 Okt 2026)
    pdf.set_draw_color(70, 70, 70)
    pdf.set_fill_color(221, 221, 221)
    pdf.set_font("Helvetica", "B", 13)
    pdf.cell(0, 9, "VOUCHER PENGELUARAN", border=1, align="C", fill=True, new_x="LMARGIN", new_y="NEXT")
    pending = "(terbit setelah disetujui)"
    purpose = (getattr(doc, "purpose", None) or "").strip()
    kop = [("Nomor", pending if simulation else voucher_no),
           ("Nama", submitter or submitter_name(doc) or "-"),
           *([("Peruntukan", purpose)] if purpose else []),
           ("Tanggal", pending if simulation else approved_at.strftime("%d-%m-%Y")),
           ("Nominal", _money(paid))]
    top = pdf.get_y()
    pdf.ln(2)
    for label, value in kop:
        pdf.set_x(pdf.l_margin + 4)
        pdf.set_font("Helvetica", "B", 10)
        pdf.cell(36, 6, label)
        pdf.set_font("Helvetica", "", 10)
        # multi_cell: peruntukan panjang dibungkus ke baris berikutnya
        pdf.multi_cell(pdf.epw - 44, 6, _t(value), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(2)
    pdf.rect(pdf.l_margin, top, pdf.epw, pdf.get_y() - top)
    pdf.ln(5)

    # Baris bernomor (keterangan PIC tanpa nomor); `carry` baris terakhir ditulis di tabel kedua pada halaman baru
    numbered, no = [], 0
    for r in rows:
        if r["amount"] is not None:
            no += 1
        numbered.append((no if r["amount"] is not None else None, r))
    carried = min(style.carry, len(numbered))
    parts = [numbered[:len(numbered) - carried], numbered[len(numbered) - carried:]] if carried else [numbered]
    for index, part in enumerate(parts):
        last = index == len(parts) - 1
        if index:
            pdf.add_page()
        if part or last:
            _table(pdf, part, paid if last else None, style.font_pt)
    total_page = pdf.page_no()
    pdf.ln(4 if style.compact else 12)

    # Rekening tujuan hanya dicetak bila fitur rekening diaktifkan PIC untuk pengajuan ini (Tahap 14)
    accounts = payee_accounts(doc) if getattr(doc, "include_account", False) else []
    if accounts:
        pdf.set_font("Helvetica", "B", 9.5)
        pdf.cell(0, 5.5, "Rekening tujuan", new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 9)
        for bank, number, name in accounts:
            text = " ".join(x for x in (bank, number) if x) + (f" a.n. {name}" if name else "")
            pdf.multi_cell(0, 5, _t(text), new_x="LMARGIN", new_y="NEXT")
        pdf.ln(2 if style.compact else 4)
    pdf.ln(0 if style.compact else 2)

    # Catatan tanda tangan elektronik dan kotak batas otorisasi tidak dicetak (feedback owner 19 Okt 2026);
    # pembubuhan tanda tangan tetap tercatat di jejak audit
    sign_pages: list[int] = []
    _signature_blocks(pdf, doc, signatures, approved_at, compact=style.compact, pages=sign_pages)
    return pdf, {"together": all(p == total_page for p in sign_pages), "carried": carried}


def _table(pdf: FPDF, part: list, paid: Decimal | None, font_pt: float) -> None:
    """Tabel fpdf2: uraian panjang dibungkus ke baris berikutnya dan tinggi baris menyesuaikan, sehingga teks tidak
    meluber ke kolom lain. Header diulang bila tabel berlanjut ke halaman baru. `paid` diisi = baris TOTAL dicetak."""
    scale = font_pt / FONT_DEFAULT
    pdf.set_draw_color(150, 160, 165)
    pdf.set_fill_color(255, 255, 255)
    pdf.set_font("Helvetica", "", font_pt)
    with pdf.table(
        cell_fill_mode=TableCellFillMode.NONE,
        col_widths=(10, 24, 112, 12, 32),
        text_align=("CENTER", "CENTER", "LEFT", "CENTER", "RIGHT"),
        headings_style=FontFace(emphasis="BOLD", fill_color=(235, 245, 246)),
        line_height=5 * scale,
        padding=1.5 * min(1.0, scale),
        v_align="MIDDLE",
        first_row_as_headings=True,
        repeat_headings=1,
    ) as table:
        header = table.row()
        # Kolom Tanggal dan Qty mengikuti contoh voucher klien (Tahap 23)
        for title in ("No", "Tanggal", "Uraian", "Qty", "Jumlah"):
            header.cell(title, align="CENTER")
        for no, r in part:
            row = table.row()
            if no is None:  # baris keterangan dari PIC: tanpa nomor dan jumlah
                row.cell("")
                row.cell("")
                row.cell(_t(r["text"]), style=FontFace(emphasis="ITALICS"))
                row.cell("")
                row.cell("")
                continue
            row.cell(str(no))
            row.cell(_date_text(r.get("date")))
            row.cell(_t(r["text"]))
            row.cell(_qty(r["qty"]) if r.get("qty") is not None else "1")
            row.cell(f"({_money(r['amount'])})" if r["cut"] else _money(r["amount"]))
        if paid is not None:
            total = table.row(style=FontFace(emphasis="BOLD", size_pt=font_pt + 1))
            total.cell("TOTAL DIBAYARKAN", colspan=4, align="RIGHT")
            total.cell(_money(paid))


def payee_accounts(doc) -> list[tuple[str | None, str | None, str | None]]:
    """Rekening tujuan unik di voucher (bank, nomor, atas nama), urut sesuai bukti."""
    from app.services.document_processing import file_data  # hindari import melingkar

    files = getattr(doc, "files", None) or []
    rows = [file_data(doc, f) for f in files] if files else [vars(doc.extraction)] if doc.extraction else []
    seen, out = set(), []
    for data in rows:
        number = (data.get("account_no") or "").strip()
        if not number or number in seen:
            continue
        seen.add(number)
        out.append((data.get("bank_name"), number, data.get("account_name")))
    return out


def _date_text(value) -> str:
    """Tanggal baris voucher (dd-mm-yyyy); kosong = "-"."""
    if value in (None, ""):
        return "-"
    try:
        return (value if hasattr(value, "strftime") else datetime.fromisoformat(str(value))).strftime("%d-%m-%Y")
    except ValueError:
        return _t(value)


def submitter_name(doc, db: Session | None = None) -> str | None:
    """Nama pengaju untuk kop voucher (Tahap 23): kotak "Diajukan oleh" pertama (profil PIC atau isian manual). Bila
    kosong, nama akun PIC yang diwakili Intake Support, lalu nama pengunggah."""
    for s in getattr(doc, "signers", None) or []:
        if s.get("kind") == "PENGAJU" and (s.get("name") or "").strip():
            return s["name"].strip()
    if db is not None:
        for user_id in (getattr(doc, "on_behalf_of", None), getattr(doc, "uploaded_by", None)):
            user = db.get(User, user_id) if user_id else None
            if user and user.full_name:
                return user.full_name
    return None


def _dec(value) -> Decimal | None:
    return None if value in (None, "") else Decimal(str(value))


def _qty(value: Decimal) -> str:
    return f"{value.normalize():f}".replace(".", ",")


def _cut_text(tax: dict, name: str, rate, base, what: str) -> str:
    """Format contoh owner (voucher DSS 1702): "Potongan PPh 23 (Rp 2.304.696 x 2%) <yang dipotong>".
    Cara hitung "ditambahkan" (Tahap 20): "PPh 23 ditanggung perusahaan (Rp ... x 2%) <yang dikenai>"."""
    npwp = " tanpa NPWP" if not tax.get("npwp") else ""
    head = f"{name} ditanggung perusahaan" if tax_service.method_of(tax) == tax_service.ADD else f"Potongan {name}"
    return f"{head} ({_money(_dec(base))} x {_qty(Decimal(str(rate)))}%{npwp}) {what}"


def default_rows(doc) -> list[dict]:
    """Baris bawaan tabel voucher (feedback owner 20 Okt 2026; PPN dihapus Tahap 20). Per bukti:
    - satu baris per rincian barang/jasa (atau satu baris uraian transaksi bila tanpa rincian / mode total saja);
    - PPh satu jenis untuk seluruh bukti → satu baris di bawah barangnya; PPh per baris → satu baris per jenis PPh,
      tepat di bawah barang terakhir yang dikenai jenis itu. PPh dikurangi dicetak "(x)", PPh ditambahkan tanpa kurung.
    Tiap baris punya kunci tetap (`f<bukti>:l<baris>`, `f<bukti>:t`, `f<bukti>:pph`, `f<bukti>:pph:<kode>`) untuk
    pengaturan tabel oleh PIC (Tahap 20). Jumlah semua baris = total dibayarkan."""
    from app.services.document_processing import default_description, file_data  # hindari import melingkar

    files = getattr(doc, "files", None) or []
    if files:
        groups = [(getattr(f, "position", None) or n, file_data(doc, f)) for n, f in enumerate(files, start=1)]
    else:  # dokumen lama tanpa data per invoice
        ex = doc.extraction
        groups = [(1, {"invoice_no": ex.invoice_no, "total": ex.total,
                       "line_items": [{"description": li.description, "qty": li.qty, "unit_price": li.unit_price,
                                       "subtotal": li.subtotal} for li in ex.line_items]})]
    multi = len(groups) > 1
    rows: list[dict] = []
    for pos, data in groups:
        tax = data.get("tax") or {}
        items = tax_service.item_lines(data)
        total = _dec(data.get("total"))
        tag = f"[{data.get('invoice_no')}] " if multi and data.get("invoice_no") else ""
        source, tax_source = f"Bukti {pos}", f"Pajak bukti {pos}"
        cut = tax_service.method_of(tax) != tax_service.ADD

        # Tahap 23: kolom Tanggal = tanggal bukti (cadangan: tanggal pengajuan), Qty = qty rincian (lainnya 1)
        day = data.get("invoice_date") or getattr(doc, "submitted_date", None)

        def tax_row(key: str, name: str, rate, base, what: str, value: Decimal) -> dict:
            return {"key": key, "text": _cut_text(tax, name, rate, base, what), "amount": value, "cut": cut,
                    "source": tax_source, "tax": True, "date": day, "qty": Decimal(1)}

        # PPh per baris: dicetak setelah barang terakhir yang dikenai jenis itu
        cuts_after: dict[int, list[dict]] = {}
        if tax.get("mode") == "line":
            for g in tax.get("groups") or []:
                if g.get("lines") and _dec(g.get("amount")):
                    cuts_after.setdefault(max(g["lines"]), []).append(g)
        for index, li in items:
            qty, unit = _dec(li.get("qty")), _dec(li.get("unit_price"))
            detail = f" ({_qty(qty)} x {_money(unit)})" if qty is not None and unit is not None else ""
            rows.append({"key": f"f{pos}:l{index}", "text": f"{tag}{li.get('description') or '-'}{detail}",
                         "amount": _dec(li.get("subtotal")) or Decimal(0), "cut": False, "source": source,
                         "date": day, "qty": qty if qty is not None else Decimal(1)})
            for g in cuts_after.get(index, []):
                rows.append(tax_row(f"f{pos}:pph:{g['code']}", g["name"], g["rate"], g["base"],
                                    tax_service.line_names(data, g["lines"]), _dec(g["amount"])))
        if not items and total is not None:
            # Invoice tanpa rincian / mode total saja: satu baris per invoice berisi uraian transaksinya
            # (uraian sudah menyebut nomor invoice, jadi tanpa awalan [nomor])
            text = (data.get("description") or "").strip() or default_description(data) or "Invoice"
            rows.append({"key": f"f{pos}:t", "text": text, "amount": total, "cut": False, "source": source,
                         "date": day, "qty": Decimal(1)})
        if tax.get("mode") != "line" and tax and tax.get("code") != tax_service.NONE and _dec(tax.get("amount")):
            what = items[0][1].get("description") if len(items) == 1 else (data.get("invoice_no") or "invoice ini")
            rows.append(tax_row(f"f{pos}:pph", tax["name"], tax["rate"], tax.get("base"), what or "-",
                                _dec(tax["amount"])))
    return rows


TEXT_MAX = 300


def _amount_in(value, what: str) -> Decimal:
    try:
        amount = Decimal(str(value).strip().replace(" ", ""))
    except (ArithmeticError, ValueError):
        raise ValueError(f"Jumlah {what} harus berupa angka") from None
    if not amount.is_finite() or abs(amount) >= Decimal("1e15"):
        raise ValueError(f"Jumlah {what} tidak valid")
    return amount.quantize(Decimal("0.01")).normalize() if amount != amount.to_integral() else amount.to_integral()


def validate_layout(defaults: list[dict], layout: list) -> tuple[list[dict], dict[str, Decimal]]:
    """Periksa pengaturan tabel voucher dari PIC. Entri:
    - {"keys": [...], "text": str|None, "amount": angka|None}: satu kunci = baris, beberapa kunci = baris gabungan.
      `amount` (Tahap 21) hanya untuk satu kunci: jumlah baru baris bukti atau nominal PPh. Jumlah itu TIDAK disimpan di
      susunan tabel, tetapi dikembalikan terpisah untuk ditulis ke data bukti/pajaknya (satu sumber angka).
    - {"note": str}: baris keterangan tanpa jumlah.
    - {"extra": str, "amount": angka}: baris tambahan PIC (Tahap 21, mis. Biaya Admin); boleh plus atau minus.
    Mengembalikan (susunan yang disimpan, {kunci: jumlah baru}). Melempar ValueError dengan pesan untuk PIC."""
    by_key = {r["key"]: r for r in defaults}
    seen: set[str] = set()
    out: list[dict] = []
    amounts: dict[str, Decimal] = {}
    if not isinstance(layout, list):
        raise ValueError("Format tabel voucher tidak dikenali")
    for entry in layout:
        if not isinstance(entry, dict):
            raise ValueError("Format tabel voucher tidak dikenali")
        if "note" in entry:
            note = str(entry.get("note") or "").strip()
            if not note:
                raise ValueError("Baris keterangan tidak boleh kosong")
            out.append({"note": note[:TEXT_MAX]})
            continue
        if "extra" in entry:
            text = str(entry.get("extra") or "").strip()
            if not text:
                raise ValueError("Isi uraian baris tambahan")
            if entry.get("amount") in (None, ""):
                raise ValueError(f"Isi jumlah baris tambahan \"{text[:40]}\"")
            amount = _amount_in(entry["amount"], f"baris \"{text[:40]}\"")
            if amount == 0:
                raise ValueError(f"Jumlah baris tambahan \"{text[:40]}\" tidak boleh nol")
            # Tahap 23: catatan alasan biaya tanpa lampiran untuk reviewer (tidak dicetak di voucher)
            reason = str(entry.get("reason") or "").strip()[:TEXT_MAX]
            out.append({"extra": text[:TEXT_MAX], "amount": str(amount), **({"reason": reason} if reason else {})})
            continue
        keys = [str(k) for k in entry.get("keys") or []]
        if not keys:
            raise ValueError("Baris tabel voucher harus menyebut barisnya")
        for k in keys:
            if k not in by_key:
                raise ValueError("Baris voucher sudah berubah. Muat ulang halaman lalu atur ulang tabelnya.")
            if k in seen:
                raise ValueError("Satu baris hanya boleh muncul sekali di tabel voucher")
            seen.add(k)
        if len({by_key[k]["cut"] for k in keys}) > 1:
            raise ValueError("Potongan PPh tidak bisa digabung dengan baris yang dibayarkan")
        text = entry.get("text")
        text = str(text).strip()[:TEXT_MAX] if text not in (None, "") else None
        if len(keys) > 1 and not text:
            raise ValueError("Isi uraian untuk baris gabungan")
        if entry.get("amount") not in (None, ""):
            if len(keys) > 1:
                raise ValueError("Jumlah baris gabungan tidak bisa diubah. Pisahkan barisnya dulu.")
            amount = _amount_in(entry["amount"], "baris")
            if amount < 0:
                raise ValueError("Jumlah baris bukti dan nominal PPh tidak boleh minus. Pakai baris tambahan.")
            if amount != Decimal(str(by_key[keys[0]]["amount"])):
                amounts[keys[0]] = amount
        out.append({"keys": keys, "text": text})
    return out, amounts


def drop_tax_texts(layout: list | None, pos: int) -> tuple[list | None, bool]:
    """Hapus uraian buatan PIC untuk baris pajak bukti `pos` (`f<pos>:pph`, `f<pos>:pph:<kode>`); baris gabungan
    dibiarkan. Mengembalikan (susunan baru, ada yang berubah?)."""
    prefix = f"f{pos}:pph"
    out, changed = [], False
    for entry in layout or []:
        keys = entry.get("keys") or [] if isinstance(entry, dict) else []
        if len(keys) == 1 and entry.get("text") and (keys[0] == prefix or keys[0].startswith(prefix + ":")):
            entry, changed = {**entry, "text": None}, True
        out.append(entry)
    return (out if layout else layout), changed


def extra_total(layout: list | None) -> Decimal:
    """Jumlah baris tambahan PIC (Tahap 21); ikut menambah/mengurangi total dibayarkan."""
    total = Decimal(0)
    for entry in layout or []:
        if isinstance(entry, dict) and entry.get("extra") and entry.get("amount") not in (None, ""):
            try:
                total += Decimal(str(entry["amount"]))
            except ArithmeticError:
                continue
    return total


def apply_layout(defaults: list[dict], layout: list | None, submitted=None) -> list[dict]:
    """Baris tabel voucher setelah pengaturan PIC. Jumlah selalu dari baris bawaan (bukti dan pajak terbaru).
    Kunci yang sudah tidak ada dilewati; baris bawaan yang belum diatur disisipkan setelah baris sebelumnya.
    Baris tambahan (Tahap 21) membawa jumlahnya sendiri; jumlah minus dicetak sebagai potongan.
    `submitted`: tanggal pengajuan, dipakai sebagai tanggal baris tambahan (Tahap 23)."""
    if not layout:
        return [dict(r) for r in defaults]
    by_key = {r["key"]: r for r in defaults}
    entries: list[dict] = []
    placed: dict[str, int] = {}
    for entry in layout:
        if not isinstance(entry, dict):
            continue
        if entry.get("note"):
            entries.append({"key": None, "keys": [], "text": str(entry["note"]), "amount": None, "cut": False,
                            "source": "Keterangan", "note": True})
            continue
        if entry.get("extra"):
            try:
                amount = Decimal(str(entry.get("amount")))
            except ArithmeticError:
                continue
            entries.append({"key": None, "keys": [], "text": str(entry["extra"]), "amount": abs(amount),
                            "cut": amount < 0, "source": "Ditambahkan PIC", "extra": True,
                            "reason": entry.get("reason"), "date": submitted, "qty": Decimal(1)})
            continue
        keys = [k for k in entry.get("keys") or [] if k in by_key and k not in placed]
        if not keys or len({by_key[k]["cut"] for k in keys}) > 1:
            continue
        first = by_key[keys[0]]
        text = entry.get("text") or (first["text"] if len(keys) == 1 else " + ".join(by_key[k]["text"] for k in keys))
        entries.append({**first, "keys": keys, "text": text, "default_text": first["text"] if len(keys) == 1 else None,
                        "amount": sum((by_key[k]["amount"] for k in keys), Decimal(0)), "merged": len(keys) > 1})
        for k in keys:
            placed[k] = len(entries) - 1
    for i, r in enumerate(defaults):
        if r["key"] in placed:
            continue
        prev = next((placed[d["key"]] for d in reversed(defaults[:i]) if d["key"] in placed), -1)
        entries.insert(prev + 1, {**r, "keys": [r["key"]], "default_text": r["text"]})
        placed = {k: (j + 1 if j > prev else j) for k, j in placed.items()}
        placed[r["key"]] = prev + 1
    return entries


def voucher_table(doc) -> tuple[list[dict], Decimal]:
    """Baris tabel voucher untuk PDF (Tahap 23: dengan tanggal dan qty) dan total dibayarkan."""
    rows = apply_layout(default_rows(doc), getattr(doc, "voucher_rows", None), getattr(doc, "submitted_date", None))
    paid = sum((-r["amount"] if r["cut"] else r["amount"] for r in rows if r["amount"] is not None), Decimal(0))
    return rows, paid


def voucher_rows(doc) -> tuple[list[tuple[str, Decimal | None, bool]], Decimal]:
    """Baris tabel voucher setelah pengaturan PIC (Tahap 20): [(uraian, jumlah, potongan?)] dan total dibayarkan.
    Baris keterangan berjumlah None (tidak ikut dihitung dan tidak bernomor)."""
    rows = apply_layout(default_rows(doc), getattr(doc, "voucher_rows", None))
    out = [(r["text"], r["amount"], r["cut"]) for r in rows]
    paid = sum((-a if cut else a for _, a, cut in out if a is not None), Decimal(0))
    return out, paid


SIGN_BLOCK_H = 46  # mm per kotak: judul, ruang tanda tangan, garis, tiga baris keterangan
SIGN_BLOCK_H_COMPACT = 38
SIGN_MAX_PER_ROW = 3
BLANK = "..............................................."


def _sign_boxes(doc: Document) -> list[tuple[str, str, list[str], bool]]:
    """(judul, petunjuk, baris keterangan, opsional). Hanya pihak klien: diajukan → disetujui.
    Persetujuan Finance Reviewer AMIGA tidak ditandatangani di voucher (keputusan owner); tercatat di jejak audit."""
    signers = getattr(doc, "signers", None) or []
    pengaju = [s for s in signers if s["kind"] == "PENGAJU"]
    penyetuju = [s for s in signers if s["kind"] == "PENYETUJU"]
    client_lines = lambda s: [_t(s["name"]), _t(s["position"]), f"Tanggal: {BLANK[:30]}"]  # noqa: E731
    # Profil pengaju (Tahap 14): nama, jabatan, perusahaan/unit; baris kosong dilewati
    profile_lines = lambda s: [_t(x) for x in (s["name"], s.get("position"), s.get("company")) if x] + [  # noqa: E731
        f"Tanggal: {BLANK[:30]}"]
    # Diajukan oleh = perusahaan klien; nama penanda tangan ditulis tangan
    company_lines = lambda s: [_t(s["name"]), f"Nama: {BLANK[:26]}", f"Tanggal: {BLANK[:24]}"]  # noqa: E731
    boxes = [("Diajukan oleh", "Tanda tangan", profile_lines(p), False) if "company" in p else
             ("Diajukan oleh", "Tanda tangan & cap perusahaan" if p["position"] == COMPANY_POSITION else "Tanda tangan",
              (company_lines if p["position"] == COMPANY_POSITION else client_lines)(p), False) for p in pengaju] or [
        ("Diajukan oleh", "Tanda tangan", [f"Nama: {BLANK[:26]}", "Jabatan: PIC Klien", f"Tanggal: {BLANK[:24]}"], False)]
    boxes += [("Disetujui oleh", "Tanda tangan", client_lines(p), False) for p in penyetuju] or [
        ("Disetujui oleh (opsional)", "Tanda tangan bila diperlukan klien",
         [f"Nama: {BLANK[:26]}", "Jabatan: Client Approver", f"Tanggal: {BLANK[:24]}"], True)]
    return boxes


def _box_images(doc: Document, signatures: list[bytes | None]) -> list[bytes | None]:
    """Spesimen untuk tiap kotak dari _sign_boxes (pengaju dulu, lalu penyetuju)."""
    signers = getattr(doc, "signers", None) or []
    paired = list(zip(signers, signatures + [None] * len(signers)))
    return ([img for s, img in paired if s["kind"] == "PENGAJU"] or [None]) + \
           ([img for s, img in paired if s["kind"] == "PENYETUJU"] or [None])


def _signature_blocks(pdf: FPDF, doc: Document, signatures: list[bytes | None], signed_at: datetime,
                      compact: bool = False, pages: list[int] | None = None) -> int:
    """Kotak tanda tangan agar voucher sah. Satu baris kotak tidak pernah terbelah halaman.
    Kotak dengan spesimen elektronik berisi gambar tanda tangan; kotak lain kosong untuk tanda tangan basah.
    Mengembalikan jumlah kotak yang ditandatangani secara elektronik."""
    boxes = _sign_boxes(doc)
    images = _box_images(doc, signatures)
    pengaju_boxes = sum(1 for s in getattr(doc, "signers", None) or [] if s["kind"] == "PENGAJU") or 1
    submitted = getattr(doc, "submitted_date", None)
    # Tinggi kotak mengikuti jumlah baris keterangan terbanyak (profil pengaju bisa 4 baris). Ringkas (Tahap 26):
    # ruang tanda tangan 13 mm dan baris keterangan 4,1 mm; ukuran huruf tetap
    line_gap, line_off = (4.1, 25) if compact else (4.6, 29)
    lines_max = max(len(b[2]) for b in boxes)
    block_h = max(SIGN_BLOCK_H_COMPACT if compact else SIGN_BLOCK_H, line_off + 2 + line_gap * lines_max)
    signed = 0
    # 2 atau 4 kotak → 2 per baris; selain itu maks. 3 per baris
    per_row = 2 if len(boxes) in (2, 4) else min(SIGN_MAX_PER_ROW, len(boxes))
    gap = 8
    width = (pdf.epw - gap * (per_row - 1)) / per_row
    for row_start in range(0, len(boxes), per_row):
        if pdf.will_page_break(block_h + 4):
            pdf.add_page()
        top = pdf.get_y()
        if pages is not None:
            pages.append(pdf.page_no())
        for i, (title, hint, lines, optional) in enumerate(boxes[row_start:row_start + per_row]):
            x = pdf.l_margin + i * (width + gap)
            image = images[row_start + i] if row_start + i < len(images) else None
            if image:
                signed += 1
                hint = "Tanda tangan elektronik"
                if row_start + i < pengaju_boxes and submitted:
                    # Pengaju menandatangani saat mengajukan, bukan saat voucher disetujui
                    lines = lines[:-1] + [f"Tanggal: {submitted.strftime('%d-%m-%Y')}"]
                else:
                    lines = lines[:-1] + [f"Ditandatangani: {signed_at.strftime('%d-%m-%Y %H:%M')} WIB"]
            pdf.set_line_width(0.3)
            pdf.set_draw_color(150, 160, 165)
            if optional:
                pdf.set_dash_pattern(dash=1.2, gap=1)
            pdf.rect(x, top, width, block_h)
            pdf.set_dash_pattern()

            pdf.set_xy(x + 3, top + 2.5)
            pdf.set_font("Helvetica", "B", 8.5)
            pdf.set_text_color(40, 50, 55)
            pdf.cell(width - 6, 5, title)
            pdf.set_xy(x + 3, top + 7)
            pdf.set_font("Helvetica", "", 6.5)
            pdf.set_text_color(120, 130, 135)
            pdf.cell(width - 6, 4, hint)
            pdf.set_text_color(15, 23, 42)

            line_y = top + line_off
            if image:
                # Gambar menyesuaikan kotak (rasio dijaga, rata tengah) di atas garis tanda tangan
                pdf.image(io.BytesIO(image), x=x + 5, y=top + 11.5, w=width - 10, h=line_y - top - 12.5,
                          keep_aspect_ratio=True)
            pdf.set_draw_color(120, 130, 135)
            pdf.line(x + 3, line_y, x + width - 3, line_y)
            pdf.set_y(line_y + 1.2)
            for n, text in enumerate(lines):
                pdf.set_font("Helvetica", "B" if n == 0 and not text.startswith("Nama:") else "", 7.5)
                pdf.set_x(x + 3)
                pdf.cell(width - 6, line_gap, text[:48], new_x="LMARGIN", new_y="NEXT")
        pdf.set_y(top + block_h + 4)
    pdf.set_draw_color(*TEAL)
    return signed


def create_voucher(db: Session, doc: Document, approver: User) -> Voucher:
    now = datetime.now(timezone.utc)
    voucher_no = next_voucher_no(db, now)
    file_key = f"vouchers/{voucher_no.replace('/', '-')}.pdf"
    signers = getattr(doc, "signers", None) or []
    signatures = signature_service.for_signers(db, signers, doc)
    font_pt = float(doc.voucher_font_pt) if getattr(doc, "voucher_font_pt", None) is not None else None
    pdf, layout = layout_voucher(doc, voucher_no, approver, now, signatures, submitter=submitter_name(doc, db),
                                 font_pt=font_pt)
    doc.voucher_pages = layout.pages
    storage.save(file_key, voucher_attachments.append_attachments(pdf, doc, voucher_no))
    names = [s["name"] for s, img in zip(signers, signatures) if img]
    if names:
        audit_service.record(db, approver, "E_SIGNATURE_APPLIED", document_id=doc.id, client_id=doc.client_id,
                             new_value="; ".join(names),
                             note=f"Tanda tangan elektronik dibubuhkan pada voucher {voucher_no}")
    voucher = Voucher(document_id=doc.id, voucher_no=voucher_no, file_key=file_key, generated_by=approver.id)
    db.add(voucher)
    db.flush()
    return voucher
