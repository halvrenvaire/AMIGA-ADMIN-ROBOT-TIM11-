"""Tata letak voucher PDF: uraian panjang dibungkus, tidak dipotong dan tidak meluber ke kolom lain."""
import io
import re
from datetime import date, datetime, timezone
from decimal import Decimal
from types import SimpleNamespace as N

from pypdf import PdfReader

from app.services.voucher_service import render_voucher

LONG = ("Brownies Besar Uk. 20x20 Pengiriman tanggal 25 September 2025 ke kantor pusat "
        "Jl. Gatot Subroto No. 12, lantai 3 (bagian keuangan)")


def _render(lines):
    ex = N(vendor_name="Blue 'n Bake", invoice_no="INV/2026/0030", invoice_date=date(2026, 10, 1),
           total=sum((li.subtotal for li in lines), Decimal(0)), bank_name="BCA", account_no="7770857591",
           account_name="Feranny", line_items=lines)
    doc = N(extraction=ex, client=N(name="PT Klien Alpha"), request_id="REQ-20261014-E321B5")
    return PdfReader(io.BytesIO(render_voucher(doc, "VCH/2026/10/0002", N(full_name="Dewi"), datetime.now(timezone.utc))))


def _line(n, desc="Barang"):
    return N(position=n, description=desc, qty=Decimal(2), unit_price=Decimal(95000), subtotal=Decimal(190000))


def test_long_description_is_wrapped_not_truncated():
    reader = _render([_line(1, LONG), _line(2, "Ongkir")])
    text = re.sub(r"\s+", " ", reader.pages[0].extract_text())
    # Seluruh uraian ada (dulu dipotong 60 karakter, dan sisanya menimpa kolom Qty)
    assert "lantai 3 (bagian keuangan)" in text
    assert "Rp 380.000" in text


def test_many_lines_continue_on_next_page_with_total():
    reader = _render([_line(n, LONG) for n in range(1, 31)])
    assert len(reader.pages) >= 2
    # Tahap 23: kop lebih tinggi, jadi kotak tanda tangan bisa pindah ke halaman sendiri; total ada di halaman
    # terakhir tabel
    pages = [p.extract_text() for p in reader.pages]
    last = next(t for t in reversed(pages) if "TOTAL DIBAYARKAN" in t)
    assert pages.index(last) > 0 and all("BATAS OTORISASI" not in t for t in pages)  # dihapus atas permintaan owner
    assert "Uraian" in last  # header tabel diulang di halaman lanjutan


def test_signature_blocks_for_amiga_and_optional_client():
    reader = _render([_line(1, "Ongkir")])
    text = re.sub(r"\s+", " ", reader.pages[0].extract_text())
    # Tanpa penanda tangan terdaftar: kotak tetap dicetak dengan isian kosong
    assert "Diajukan oleh" in text and "Jabatan: PIC Klien" in text
    assert "Diverifikasi oleh AMIGA" not in text  # keputusan owner: tidak ada kotak tanda tangan AMIGA
    assert "Disetujui oleh (opsional)" in text and "Jabatan: Client Approver" in text


def test_signature_blocks_stay_together_on_last_page():
    reader = _render([_line(n, LONG) for n in range(1, 31)])
    last = re.sub(r"\s+", " ", reader.pages[-1].extract_text())
    assert "Diajukan oleh" in last and "Disetujui oleh (opsional)" in last
    assert "Tanggal:" in last


def test_header_and_rows_follow_owner_feedback():
    # Feedback owner 19 Okt 2026: tanpa logo/tagline amiga, tanpa Klien, Request ID, vendor, No./Tgl. invoice
    text = re.sub(r"\s+", " ", _render([_line(1, "Ongkir")]).pages[0].extract_text())
    assert "PT Klien Alpha" in text and "Back Office as A Service" not in text  # tanpa logo: nama klien di kop
    for gone in ("REQ-20261014-E321B5", "Request ID", "Blue 'n Bake", "INV/2026/0030", "Tgl. Invoice", "7770857591"):
        assert gone not in text
    # Tahap 23: kop seperti contoh voucher klien (Nomor, Nama, Tanggal, Nominal)
    assert "VOUCHER PENGELUARAN" in text and "Nomor VCH/2026/10/0002" in text and "Nominal Rp 190.000" in text


def test_client_logo_replaces_name_in_header():
    from PIL import Image
    buf = io.BytesIO()
    Image.new("RGBA", (300, 100), (200, 30, 60, 255)).save(buf, format="PNG")
    ex = N(vendor_name="X", invoice_no="1", invoice_date=None, total=Decimal(1), bank_name=None, account_no=None,
           account_name=None, line_items=[_line(1)])
    doc = N(extraction=ex, client=N(name="PT Klien Alpha", logo_png=buf.getvalue()), request_id="REQ-1")
    page = PdfReader(io.BytesIO(render_voucher(doc, "VCH/1", N(full_name="Dewi"), datetime.now(timezone.utc)))).pages[0]
    assert len(page.images) == 1
    assert "PT Klien Alpha" not in page.extract_text().split("VOUCHER PENGELUARAN")[0]
