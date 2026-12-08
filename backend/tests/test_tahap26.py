"""Tahap 26: kotak tanda tangan voucher tidak terpisah dari TOTAL; ukuran huruf tabel diatur dari simulasi."""
import io
import re
from datetime import date, datetime, timezone
from decimal import Decimal
from types import SimpleNamespace as N

import pytest
from pypdf import PdfReader

from app.services.voucher_service import FONT_MAX, FONT_MIN, check_font_pt, layout_voucher
from tests.test_documents import api, detail, extractor, invoice, make_pdf, send, tx  # noqa: F401
from tests.test_draft import upload_draft
from tests.test_review import reviewer_of

PIC = "pic.alpha@amiga.test"
DESC = ("Invoice 005-PI-2604-00323 - PT Dayakarya Solusi Sejati - Management Fee & Development",
        "Potongan PPh 23 (Rp 8.933.846 x 2%) 005-PI-2604-00323")
PROFILE = {"kind": "PENGAJU", "name": "Rina (PIC Alpha)", "position": "PIC Klien", "company": "PT Klien Alpha"}
APPROVER = {"kind": "PENYETUJU", "name": "Budi Santoso", "position": "Direktur"}
SIGNERS = {"tanpa": [], "1+1 profil": [PROFILE, APPROVER], "4+4 penuh": [PROFILE] * 4 + [APPROVER] * 4}


def _doc(n: int, signers: list) -> N:
    lines = [N(position=i, description=DESC[i % 2], qty=Decimal(1), unit_price=Decimal(1000), subtotal=Decimal(1000))
             for i in range(1, n + 1)]
    ex = N(vendor_name="X", invoice_no="1", invoice_date=date(2026, 4, 9), total=Decimal(1000 * n), bank_name=None,
           account_no=None, account_name=None, line_items=lines)
    return N(extraction=ex, client=N(name="PT Klien Alpha"), request_id="R", signers=signers,
             purpose="Operasional Desember")


def _layout(n, signers, font_pt=None):
    pdf, layout = layout_voucher(_doc(n, signers), "VCH/2026/12/0001", N(full_name="D"), datetime.now(timezone.utc),
                                 font_pt=font_pt)
    pages = [re.sub(r"\s+", " ", p.extract_text()) for p in PdfReader(io.BytesIO(pdf)).pages]
    return pages, layout


def _assert_together(pages, layout):
    total = next(i for i, t in enumerate(pages) if "TOTAL DIBAYARKAN" in t)
    assert layout.signature_with_total
    assert "Diajukan oleh" in pages[total] and "Disetujui oleh" in pages[total]
    # Tidak ada halaman yang isinya hanya kotak tanda tangan
    for text in pages:
        assert "Diajukan oleh" not in text or "TOTAL DIBAYARKAN" in text


@pytest.mark.parametrize("signers", SIGNERS, ids=list(SIGNERS))
@pytest.mark.parametrize("font_pt", [None, FONT_MIN, 9.0, FONT_MAX], ids=["otomatis", "7.5", "9", "11"])
def test_signature_boxes_never_separated_from_total(signers, font_pt):
    for n in (1, 5, 11, 12, 13, 14, 15, 16, 17, 18, 25, 30, 38, 45):
        pages, layout = _layout(n, SIGNERS[signers], font_pt)
        _assert_together(pages, layout)
        assert len(pages) == layout.pages


def test_client_sample_13_rows_fits_one_page_automatically():
    # Contoh klien 8 Des: 13 baris, pengaju berprofil 4 baris + 1 penyetuju → dulu kotak sendirian di halaman 2
    pages, layout = _layout(13, SIGNERS["1+1 profil"])
    assert layout.pages == 1 and layout.auto and layout.carried == 0
    assert FONT_MIN <= layout.font_pt <= 9


def test_manual_font_is_kept_and_last_rows_move_with_signatures():
    # 10 baris pada 11 pt: tabel muat di halaman 1, kotak tidak → baris 9-10 ikut pindah bersama TOTAL dan kotak
    pages, layout = _layout(10, SIGNERS["1+1 profil"], font_pt=11)
    assert layout.font_pt == 11 and not layout.auto and layout.carried == 2
    assert "TOTAL DIBAYARKAN" in pages[1] and "Uraian" in pages[1]  # header tabel diulang di halaman 2
    assert "Jumlah 9 " in pages[1] and " 10 - " in pages[1] and " 10 - " not in pages[0]  # nomor berlanjut


def test_page_footer_with_page_numbers_and_voucher_no():
    pages, layout = _layout(10, SIGNERS["1+1 profil"], font_pt=11)
    assert "Halaman 1 dari 2 - VCH/2026/12/0001" in pages[0] and "Halaman 2 dari 2" in pages[1]


@pytest.mark.parametrize("value, expected", [(None, None), ("", None), (8.3, 8.5), (7.5, 7.5), ("11", 11.0)])
def test_font_value_rounded_to_half_point(value, expected):
    assert check_font_pt(value) == expected


@pytest.mark.parametrize("value", [7, 11.5, "besar"])
def test_font_value_out_of_range_rejected(value):
    with pytest.raises(ValueError):
        check_font_pt(value)


# --- API ---

def test_pic_saves_font_and_official_voucher_uses_it(extractor, monkeypatch):
    doc = upload_draft([make_pdf()])
    r = api(PIC).get(f"/documents/{doc['id']}/voucher-layout", params={"font": "10"})
    assert r.status_code == 200 and r.json()["font_pt"] == 10 and r.json()["saved_font_pt"] is None
    assert detail(doc["id"])["voucher_font_pt"] is None  # pratinjau angka sementara tidak menyimpan
    r = api(PIC).put(f"/documents/{doc['id']}/voucher-font", json={"font_pt": 10})
    assert r.status_code == 200 and r.json()["saved_font_pt"] == 10 and r.json()["pages"] == 1
    saved = detail(doc["id"])
    assert saved["voucher_font_pt"] == 10 and saved["voucher_pages"] == 1
    # Pratinjau tanpa parameter memakai pilihan tersimpan; "auto" = Otomatis
    assert api(PIC).get(f"/documents/{doc['id']}/voucher-layout").json()["font_pt"] == 10
    assert api(PIC).get(f"/documents/{doc['id']}/voucher-layout", params={"font": "auto"}).json()["auto"] is True
    pdf = api(PIC).get(f"/documents/{doc['id']}/voucher-preview", params={"attachments": False, "font": "8"})
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF-")
    # Voucher resmi memakai ukuran tersimpan
    import app.services.voucher_service as vs
    used = []
    original = vs.layout_voucher
    monkeypatch.setattr(vs, "layout_voucher", lambda *a, **k: used.append(k.get("font_pt")) or original(*a, **k))
    send(doc["id"])
    approved = reviewer_of(detail(doc["id"])).post(f"/documents/{doc['id']}/approve", json={"account_confirmed": True})
    assert approved.status_code == 200 and used == [10.0]
    assert detail(doc["id"])["voucher_pages"] == 1


def test_font_validation_and_permissions(extractor):
    doc = upload_draft([make_pdf()])
    assert api(PIC).put(f"/documents/{doc['id']}/voucher-font", json={"font_pt": 12}).status_code == 422
    assert api(PIC).get(f"/documents/{doc['id']}/voucher-layout", params={"font": "6"}).status_code == 422
    assert api("reviewer1@amiga.test").put(f"/documents/{doc['id']}/voucher-font",
                                           json={"font_pt": 9}).status_code == 403
    assert api("pic.beta@amiga.test").put(f"/documents/{doc['id']}/voucher-font",
                                          json={"font_pt": 9}).status_code in (403, 404)
    # Kembali ke Otomatis
    api(PIC).put(f"/documents/{doc['id']}/voucher-font", json={"font_pt": 9})
    assert api(PIC).put(f"/documents/{doc['id']}/voucher-font", json={"font_pt": None}).json()["saved_font_pt"] is None
    # Setelah diajukan tidak bisa diubah lagi
    send(doc["id"])
    assert api(PIC).put(f"/documents/{doc['id']}/voucher-font", json={"font_pt": 9}).status_code == 409
