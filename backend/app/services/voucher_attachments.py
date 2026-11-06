"""Lampiran bukti di Voucher Pengeluaran (feedback owner): halaman 2 dst. berisi bukti yang diunggah PIC.

Halaman bukti ditempel apa adanya (vektor, bukan hasil foto ulang), sehingga teks invoice tetap tajam saat
diperbesar.

Tahap 20 (feedback 6 Nov 2026): lampiran diatur PER BUKTI (`document_files.data["attachment"]`):
- `show`: dicetak atau tidak (bukti tetap tersimpan di sistem);
- `pages`: halaman bukti yang dicetak (nomor 1.. di dalam bukti; kosong = semua);
- `rotate`: putar 0/90/180/270 derajat;
- `order`: urutan di lampiran (kosong = urutan bukti).
Tahap 21 (review 6 Nov): tata letak berlaku untuk SELURUH voucher (`documents.attachment_settings`):
- `per_page`: 1, 2, 4, 6, 8, atau 10 bukti per lembar (kosong = saran sistem dari bentuk semua halaman);
- `dedupe` (bawaan aktif): halaman yang sama (file unggahan sama, nomor halaman sama) dilampirkan sekali saja, mis.
  satu halaman voucher berisi 6 tagihan yang menjadi 6 bukti.
"""
import io
from dataclasses import dataclass, field

from fpdf import FPDF
from pypdf import PdfReader, PdfWriter, Transformation

from app.models import CATEGORY_REIMBURSE, Document
from app.services import storage
from app.services.invoice_split import base_name, upload_key

A4_W, A4_H = 595.28, 841.89  # pt
MARGIN, HEADER, CAPTION, GAP = 30, 44, 16, 14
TEAL = (47, 111, 120)
LAYOUTS = (1, 2, 4, 6, 8, 10)
ROTATIONS = (0, 90, 180, 270)
# Kolom x baris tiap tata letak: 2 = dua bukti bertumpuk (cocok untuk kuitansi/struk melebar),
# 6 dan 8 = kotak tinggi-sempit untuk struk kasir dan bon tol, 10 = 2 kolom x 5 baris (Tahap 21)
GRIDS = {1: (1, 1), 2: (1, 2), 4: (2, 2), 6: (3, 2), 8: (4, 2), 10: (2, 5)}


def _t(text: str) -> str:
    return text.encode("latin-1", "replace").decode("latin-1")


def _grid(per_page: int) -> tuple[int, int]:
    return GRIDS.get(per_page, (1, 1))


def _slots(cols: int, rows: int) -> list[tuple[float, float, float, float]]:
    """Kotak (x, y_atas, lebar, tinggi) dalam pt, koordinat dari kiri atas."""
    w = (A4_W - 2 * MARGIN - GAP * (cols - 1)) / cols
    h = (A4_H - 2 * MARGIN - HEADER - GAP * (rows - 1)) / rows
    return [(MARGIN + c * (w + GAP), MARGIN + HEADER + r * (h + GAP), w, h) for r in range(rows) for c in range(cols)]


def recommend(sizes: list[tuple[float, float]], reimburse: bool) -> tuple[int, str]:
    """Saran tata letak satu bukti dari bentuk halamannya (lebar, tinggi; sudah termasuk putaran).
    Invoice vendor tetap 1 per lembar supaya terbaca. Reimburse (bon tol, parkir, struk kasir) digabung: struk
    tinggi-sempit 6 atau 8 per lembar, nota biasa dan bon melebar 4 per lembar."""
    if not reimburse:
        return 1, "Invoice vendor: 1 per lembar agar tetap terbaca"
    ratios = [h / w for w, h in sizes if w > 0]
    if not ratios:
        return 4, "Nota reimburse: 4 per lembar"
    ratio = min(ratios)  # halaman paling "lebar" menentukan supaya semua halaman muat
    if ratio >= 2.6:
        return 8, "Struk sangat sempit dan panjang (mis. bon tol, parkir): 8 per lembar"
    if ratio >= 1.8:
        return 6, "Struk tinggi dan sempit: 6 per lembar masih terbaca"
    if ratio < 0.85:
        return 4, "Bon kecil melebar (mis. tiket tol): 4 per lembar"
    return 4, "Nota reimburse: 4 per lembar"


@dataclass
class Unit:
    """Satu bukti di lampiran, dengan halaman yang akan ditempel."""
    position: int
    name: str
    page_count: int
    pages: list[tuple[str, object]] = field(default_factory=list)  # (label, halaman PDF) setelah pilihan & putar
    show: bool = True
    rotate: int = 0
    selected: list[int] | None = None
    order: int | None = None
    # Identitas tiap halaman terpilih: (file unggahan, indeks halaman) dan nomor halaman di dalam bukti
    page_ids: list[tuple[str, int]] = field(default_factory=list)
    page_numbers: list[int] = field(default_factory=list)
    sizes: list[tuple[float, float]] = field(default_factory=list)


def _settings(data: dict | None) -> dict:
    a = (data or {}).get("attachment") or {}
    rotate = a.get("rotate") if a.get("rotate") in ROTATIONS else 0
    pages = [int(p) for p in a.get("pages") or [] if str(p).isdigit()] or None
    order = a.get("order") if isinstance(a.get("order"), int) else None
    return {"show": a.get("show") is not False, "rotate": rotate, "pages": pages, "order": order}


def doc_settings(doc: Document) -> dict:
    """Pengaturan lampiran seluruh voucher (Tahap 21): {"per_page": int|None, "dedupe": bool}."""
    a = getattr(doc, "attachment_settings", None) or {}
    per_page = a.get("per_page") if a.get("per_page") in LAYOUTS else None
    return {"per_page": per_page, "dedupe": a.get("dedupe") is not False}


def units(doc: Document, load_pages: bool = True) -> list[Unit]:
    """Bukti di lampiran, urut sesuai pengaturan PIC. Bukti dari satu PDF unggahan yang dipecah (Tahap 15) memakai
    rentang halamannya; halaman unggahan yang tidak masuk bukti mana pun ikut di bukti terakhir dari unggahan itu,
    supaya tidak ada halaman yang hilang dari lampiran."""
    files = sorted(doc.files or [], key=lambda f: f.position)
    readers: dict[str, tuple[PdfReader, str]] = {}

    def reader(key: str) -> tuple[PdfReader, str]:
        if key not in readers:
            # Identitas halaman = file unggahan yang tersimpan + nomor halaman (bukti hasil pecahan satu unggahan)
            readers[key] = (PdfReader(io.BytesIO(storage.load(key))), key)
        return readers[key]

    def size(page, turn_extra: int) -> tuple[float, float]:
        box = page.mediabox
        w, h = float(box.width), float(box.height)
        return (h, w) if (int(page.get("/Rotate", 0) or 0) + turn_extra) % 180 else (w, h)

    if not files:
        r, digest = reader(doc.file_key)
        unit = Unit(1, doc.original_filename, len(r.pages), page_ids=[(digest, i) for i in range(len(r.pages))],
                    page_numbers=list(range(1, len(r.pages) + 1)), sizes=[size(p, 0) for p in r.pages])
        if load_pages:
            unit.pages = [(f"Lampiran 1: {doc.original_filename}", p) for p in r.pages]
        return [unit]

    # Halaman tiap bukti di PDF unggahannya (0-based)
    ranges: dict[int, list[int]] = {}
    by_upload: dict[str, list] = {}
    for f in files:
        by_upload.setdefault(upload_key(f), []).append(f)
    for key, group in by_upload.items():
        total = len(reader(key)[0].pages)
        used: set[int] = set()
        for f in group:
            if f.page_from and f.page_to:
                idx = list(range(f.page_from - 1, min(f.page_to, total)))
            else:
                idx = list(range(total))
            ranges[f.id] = idx
            used.update(idx)
        rest = [i for i in range(total) if i not in used]
        if rest:
            ranges[group[-1].id] = sorted(ranges[group[-1].id] + rest)

    out: list[Unit] = []
    for f in files:
        s = _settings(f.data)
        src, digest = reader(upload_key(f))
        idx = ranges[f.id]
        chosen = [(n, i) for n, i in enumerate(idx, start=1) if s["pages"] is None or n in s["pages"]] \
            or list(enumerate(idx, start=1))
        name = base_name(f.original_filename)
        unit = Unit(f.position, name, len(idx), show=s["show"], rotate=s["rotate"], selected=s["pages"],
                    order=s["order"], page_ids=[(digest, i) for _, i in chosen], page_numbers=[n for n, _ in chosen],
                    sizes=[size(src.pages[i], s["rotate"]) for _, i in chosen])
        if load_pages:
            for k, (n, i) in enumerate(chosen, start=1):
                suffix = f" (hal. {k}/{len(chosen)})" if len(chosen) > 1 else ""
                unit.pages.append((f"Bukti {f.position}: {name}{suffix}", src.pages[i]))
        out.append(unit)
    return sorted(out, key=lambda u: (u.order if u.order is not None else u.position, u.position))


def _range_label(positions: list[int]) -> str:
    """[1, 2, 3, 5] → "1-3, 5"."""
    out, run = [], [positions[0]]
    for p in positions[1:]:
        if p == run[-1] + 1:
            run.append(p)
        else:
            out.append(run)
            run = [p]
    out.append(run)
    return ", ".join(f"{r[0]}-{r[-1]}" if len(r) > 2 else ", ".join(map(str, r)) for r in out)


@dataclass
class Cell:
    """Satu kotak di lembar lampiran: halaman bukti beserta semua bukti yang memakai halaman itu."""
    label: str
    page: object | None
    positions: list[int]
    page_number: int
    page_count: int


def layout(doc: Document, items: list[Unit]) -> tuple[int, int, str]:
    """(tata letak dipakai, saran sistem, alasan saran) untuk seluruh voucher."""
    shown = [sz for u in items if u.show for sz in u.sizes]
    rec, why = recommend(shown, doc.request_type == CATEGORY_REIMBURSE)
    return (doc_settings(doc)["per_page"] or rec), rec, why


def cells(doc: Document, items: list[Unit]) -> tuple[list[Cell], list[list[int]]]:
    """Halaman yang dicetak berurutan, dan kelompok bukti yang memakai halaman yang sama. Bila `dedupe` aktif,
    halaman yang sama ditempel sekali dengan keterangan semua buktinya (mis. "Bukti 1–6: voucher.pdf")."""
    dedupe = doc_settings(doc)["dedupe"]
    seen: dict[tuple[str, int], Cell] = {}
    owners: dict[tuple[str, int], list[int]] = {}
    out: list[Cell] = []
    for u in items:
        for k, pid in enumerate(u.page_ids):
            owners.setdefault(pid, [])
            if u.position not in owners[pid]:
                owners[pid].append(u.position)
        if not u.show:
            continue
        for k, pid in enumerate(u.page_ids):
            label, page = u.pages[k] if k < len(u.pages) else (f"Bukti {u.position}: {u.name}", None)
            if dedupe and pid in seen:
                cell = seen[pid]
                if u.position not in cell.positions:
                    cell.positions.append(u.position)
                continue
            cell = Cell(label, page, [u.position], u.page_numbers[k], u.page_count)
            seen[pid] = cell
            out.append(cell)
    if dedupe:
        for cell in out:
            if len(cell.positions) > 1:
                name = cell.label.split(": ", 1)[1] if ": " in cell.label else cell.label
                cell.label = f"Bukti {_range_label(sorted(cell.positions))}: {name}"
    groups = [sorted(p) for p in owners.values() if len(p) > 1]
    unique = [g for i, g in enumerate(groups) if g not in groups[:i]]
    return out, unique


def sheets(items: list[Cell], per_page: int) -> list[tuple[int, list[tuple[str, object]]]]:
    """Lembar lampiran: (tata letak, halaman di lembar itu); satu tata letak untuk seluruh voucher (Tahap 21)."""
    pages = [(c.label, c.page) for c in items]
    return [(per_page, pages[i:i + per_page]) for i in range(0, len(pages), per_page)]


def append_attachments(voucher_pdf: bytes, doc: Document, voucher_no: str) -> bytes:
    items = units(doc)
    turned: set[tuple[str, int]] = set()  # halaman yang sama dipakai beberapa bukti: diputar sekali saja
    for u in items:
        if u.rotate:
            for (_, page), pid in zip(u.pages, u.page_ids):
                if pid not in turned:
                    turned.add(pid)
                    page.rotate(u.rotate)
    per_page, _, _ = layout(doc, items)
    plan = sheets(cells(doc, items)[0], per_page)
    if not plan:
        return voucher_pdf
    n_pages = sum(len(p) for _, p in plan)

    # Halaman lampiran: judul, bingkai, dan keterangan tiap bukti (bukti ditempel kemudian)
    sheet = FPDF(unit="pt", format="A4")
    sheet.set_auto_page_break(False)
    for s, (per_page, pages) in enumerate(plan):
        sheet.add_page()
        sheet.set_text_color(*TEAL)
        sheet.set_font("Helvetica", "B", 13)
        sheet.set_xy(MARGIN, MARGIN)
        sheet.cell(0, 16, _t(f"LAMPIRAN BUKTI  ·  {voucher_no}"))
        sheet.set_font("Helvetica", "", 9)
        sheet.set_text_color(90, 105, 110)
        sheet.set_xy(MARGIN, MARGIN + 18)
        sheet.cell(0, 12, _t(f"Lembar {s + 1} dari {len(plan)}  ·  {n_pages} halaman bukti"))
        sheet.set_draw_color(*TEAL)
        sheet.set_line_width(1)
        sheet.line(MARGIN, MARGIN + 36, A4_W - MARGIN, MARGIN + 36)
        sheet.set_draw_color(200, 210, 212)
        sheet.set_line_width(0.6)
        slots = _slots(*_grid(per_page))
        for (x, y, w, h), (label, _) in zip(slots, pages):
            sheet.rect(x, y, w, h)
            sheet.set_font("Helvetica", "B", 8.5 if per_page <= 4 else 7)
            sheet.set_text_color(40, 50, 55)
            sheet.set_xy(x + 4, y + 3)
            while sheet.get_string_width(_t(label)) > w - 8 and len(label) > 10:
                label = label[:-4] + "..."
            sheet.cell(w - 8, 10, _t(label))

    writer = PdfWriter(clone_from=PdfReader(io.BytesIO(voucher_pdf)))
    first = len(writer.pages)
    for page in PdfReader(io.BytesIO(bytes(sheet.output()))).pages:
        writer.add_page(page)
    for s, (per_page, pages) in enumerate(plan):
        target = writer.pages[first + s]
        for (x, y, w, h), (_, src) in zip(_slots(*_grid(per_page)), pages):
            if src.get("/Rotate", 0):
                src.transfer_rotation_to_content()
            box = src.mediabox
            sw, sh = float(box.width), float(box.height)
            cw, ch = w - 8, h - CAPTION - 6
            scale = min(cw / sw, ch / sh)
            ox = x + 4 + (cw - sw * scale) / 2
            oy_top = y + CAPTION + 2 + (ch - sh * scale) / 2
            oy = A4_H - oy_top - sh * scale  # koordinat PDF dari kiri bawah
            t = Transformation().translate(-float(box.left), -float(box.bottom)).scale(scale).translate(ox, oy)
            target.merge_transformed_page(src, t)
    out = io.BytesIO()
    writer.write(out)
    return out.getvalue()


def describe(doc: Document) -> dict:
    """Pengaturan lampiran untuk layar (tab Lampiran): tata letak seluruh voucher, halaman ganda, satu entri per bukti
    (urut seperti dicetak), dan isi tiap lembar untuk pratinjau."""
    items = units(doc, load_pages=False)
    per_page, rec, why = layout(doc, items)
    settings = doc_settings(doc)
    printed, duplicates = cells(doc, items)
    return {
        "per_page": per_page, "choice": settings["per_page"], "recommended": rec, "reason": why,
        "dedupe": settings["dedupe"], "duplicates": duplicates,
        "items": [{"position": u.position, "name": u.name, "page_count": u.page_count, "show": u.show,
                   "pages": u.selected, "rotate": u.rotate, "order": u.order} for u in items],
        "sheets": [[{"positions": c.positions, "page": c.page_number, "page_count": c.page_count}
                    for c in printed[i:i + per_page]] for i in range(0, len(printed), per_page)],
    }
