"""Tahap 20 (feedback 6 Nov 2026): terapkan saran pajak per bukti, tabel voucher diatur PIC, lampiran diatur PIC
dengan saran tata letak dari bentuk bukti."""
import io
import re
from decimal import Decimal

from pypdf import PdfReader, PdfWriter

from app.services import voucher_attachments
from tests.test_documents import api, detail, extractor, invoice, make_pdf, send, tx, upload  # noqa: F401
from tests.test_multi_invoice import upload_many
from tests.test_reimburse import REIMBURSE, bon_tol
from tests.test_tax import JASA, PIC, set_tax

REVIEWER = "reviewer1@amiga.test"


def pdf_of(width: float, height: float, pages: int = 1) -> bytes:
    writer = PdfWriter()
    for _ in range(pages):
        writer.add_blank_page(width=width, height=height)
    buf = io.BytesIO()
    writer.write(buf)
    return buf.getvalue()


def preview(doc_id: str, attachments: bool = True) -> PdfReader:
    r = api(PIC).get(f"/documents/{doc_id}/voucher-preview", params={"attachments": attachments})
    assert r.status_code == 200, r.text
    return PdfReader(io.BytesIO(r.content))


def text_of(reader: PdfReader) -> str:
    return " ".join(" ".join(p.extract_text().split()) for p in reader.pages)


# --- Terapkan saran sistem per bukti ---

def test_apply_suggestion_to_one_bukti_keeps_its_method(extractor):
    extractor.result = invoice(line_items=JASA)
    doc_id = upload(submit=False).json()["id"]
    set_tax(doc_id, code="NONE", method="add")
    r = api(PIC).post(f"/documents/{doc_id}/files/1/tax/apply-suggestion")
    assert r.status_code == 200, r.text
    tax = r.json()["files"][0]["data"]["tax"]
    assert (tax["code"], tax["method"], tax["amount"]) == ("PPH23", "add", "18000")
    assert Decimal(r.json()["tax_summary"]["net"]) == 918000
    history = api(PIC).get(f"/documents/{doc_id}/history").json()
    assert any("Saran sistem" in (h.get("new_value") or "") for h in history)
    send(doc_id)
    assert api(PIC).post(f"/documents/{doc_id}/files/1/tax/apply-suggestion").status_code == 409


# --- Tabel voucher diatur PIC ---

def test_default_rows_have_stable_keys_and_sources(extractor):
    extractor.result = invoice(line_items=JASA)
    doc_id = upload(submit=False).json()["id"]
    rows = set_tax(doc_id, code="PPH23").json()["voucher_rows"]
    assert [(r["key"], r["source"], r["cut"]) for r in rows] == [("f1:l0", "Bukti 1", False),
                                                                 ("f1:pph", "Pajak bukti 1", True)]
    assert rows[1]["tax"] is True


def test_pic_renames_reorders_merges_and_adds_a_note(extractor):
    extractor.result = [bon_tol(1), bon_tol(2), bon_tol(3)]
    doc_id = upload_many([make_pdf() for _ in range(3)], submit=False, request_type=REIMBURSE).json()["id"]
    for pos in (1, 2, 3):
        set_tax(doc_id, pos, code="NONE")
    layout = [{"note": "Perjalanan dinas survei lokasi"},
              {"keys": ["f3:l0"], "text": "Tol pulang"},
              {"keys": ["f1:l0", "f2:l0"], "text": "Tol berangkat (2 bukti)"}]
    r = api(PIC).put(f"/documents/{doc_id}/voucher-rows", json={"rows": layout})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["voucher_rows_custom"] is True
    assert [(x["text"], x["amount"] and Decimal(x["amount"])) for x in body["voucher_rows"]] == [
        ("Perjalanan dinas survei lokasi", None), ("Tol pulang", 27000), ("Tol berangkat (2 bukti)", 54000)]
    text = text_of(preview(doc_id, attachments=False))
    # Tahap 23: kolom Tanggal dan Qty di antara uraian dan jumlah
    assert re.search(r"Perjalanan dinas survei lokasi 1 \S+ Tol pulang 1 Rp 27\.000 2 \S+ Tol berangkat \(2 bukti\) 1 Rp 54\.000",
                     text)
    assert "TOTAL DIBAYARKAN Rp 81.000" in text
    # Kembali ke bawaan
    r = api(PIC).delete(f"/documents/{doc_id}/voucher-rows")
    assert r.json()["voucher_rows_custom"] is False and len(r.json()["voucher_rows"]) == 3


def test_bad_layouts_are_rejected(extractor):
    # Tahap 21: jumlah boleh diubah dari tabel (lihat test_tahap21.py); susunan yang salah tetap ditolak
    extractor.result = invoice(line_items=JASA)
    doc_id = upload(submit=False).json()["id"]
    set_tax(doc_id, code="PPH23")
    put = lambda rows: api(PIC).put(f"/documents/{doc_id}/voucher-rows", json={"rows": rows})  # noqa: E731
    assert put([{"keys": ["f1:l0", "f1:pph"], "text": "x"}]).status_code == 422  # potongan + barang
    assert put([{"keys": ["f9:l0"]}]).status_code == 422  # baris tidak ada
    assert put([{"keys": ["f1:l0"]}, {"keys": ["f1:l0"]}]).status_code == 422  # ganda
    assert put([{"note": "  "}]).status_code == 422
    assert put([{"keys": ["f1:l0", "f1:l0"]}]).status_code == 422


def test_rows_added_later_appear_after_their_neighbour(extractor):
    extractor.result = invoice(line_items=JASA)
    doc_id = upload(submit=False).json()["id"]
    api(PIC).put(f"/documents/{doc_id}/voucher-rows", json={"rows": [{"keys": ["f1:l0"], "text": "Konsultan"}]})
    # Pajak dipilih setelah tabel diatur: baris PPh muncul di bawah barangnya, uraian PIC tetap
    rows = set_tax(doc_id, code="PPH23").json()["voucher_rows"]
    assert [r["key"] for r in rows] == ["f1:l0", "f1:pph"] and rows[0]["text"] == "Konsultan"


def test_reviewer_cannot_change_the_table(extractor):
    extractor.result = invoice(line_items=JASA)
    doc_id = upload(submit=False).json()["id"]
    send(doc_id)
    r = api(REVIEWER).put(f"/documents/{doc_id}/voucher-rows", json={"rows": []})
    assert r.status_code in (403, 409)
    assert api(PIC).put(f"/documents/{doc_id}/voucher-rows", json={"rows": []}).status_code == 409


# --- Lampiran diatur PIC ---

def test_layout_recommendation_follows_the_shape_of_the_bukti():
    rec = voucher_attachments.recommend
    assert rec([(595, 842)], False)[0] == 1  # invoice vendor
    assert rec([(595, 842)], True)[0] == 4  # nota reimburse
    assert rec([(200, 450)], True)[0] == 6  # struk kasir
    assert rec([(150, 450)], True)[0] == 8  # bon tol/parkir
    assert rec([(400, 200)], True)[0] == 4  # tiket melebar
    assert voucher_attachments._grid(6) == (3, 2) and voucher_attachments._grid(8) == (4, 2)


def test_pic_hides_rotates_and_lays_out_attachments(extractor):
    extractor.result = [bon_tol(1), bon_tol(2), bon_tol(3)]
    pdfs = [pdf_of(150, 450), pdf_of(150, 450), pdf_of(595, 842, pages=2)]
    doc_id = upload_many(pdfs, submit=False, request_type=REIMBURSE).json()["id"]
    info = api(PIC).get(f"/documents/{doc_id}/attachments").json()
    # Tahap 21: satu tata letak untuk seluruh voucher; halaman A4 bukti 3 menentukan saran 4 per lembar
    assert (info["per_page"], info["recommended"], info["choice"]) == (4, 4, None)
    assert [a["position"] for a in info["items"]] == [1, 2, 3]
    assert len(preview(doc_id).pages) == 1 + 1

    put = lambda pos, **b: api(PIC).put(f"/documents/{doc_id}/files/{pos}/attachment", json=b)  # noqa: E731
    assert api(PIC).put(f"/documents/{doc_id}/attachments/settings", json={"per_page": 1}).json()["per_page"] == 1
    r = put(3, pages=[2], rotate=90)
    assert r.status_code == 200, r.text
    third = next(a for a in r.json()["items"] if a["position"] == 3)
    assert (third["pages"], third["rotate"]) == ([2], 90)
    assert put(2, show=False).status_code == 200
    reader = preview(doc_id)
    text = text_of(reader)
    assert len(reader.pages) == 1 + 2 and "Bukti 2:" not in text and "3 halaman bukti" not in text
    # Urutan: bukti 3 di depan
    assert put(3, order=0).status_code == 200
    assert [a["position"] for a in api(PIC).get(f"/documents/{doc_id}/attachments").json()["items"]] == [3, 1, 2]
    # Kembali ke saran sistem; pilihan tampil/halaman/putar tetap
    after = api(PIC).post(f"/documents/{doc_id}/attachments/recommend").json()
    assert after["choice"] is None and next(a for a in after["items"] if a["position"] == 2)["show"] is False


def test_at_least_one_bukti_stays_in_the_attachments(extractor):
    doc_id = upload(submit=False).json()["id"]
    r = api(PIC).put(f"/documents/{doc_id}/files/1/attachment", json={"show": False})
    assert r.status_code == 422
    assert api(PIC).put(f"/documents/{doc_id}/attachments/settings", json={"per_page": 3}).status_code == 422
    send(doc_id)
    assert api(PIC).put(f"/documents/{doc_id}/files/1/attachment", json={"rotate": 90}).status_code == 409
    assert api(REVIEWER).get(f"/documents/{doc_id}/attachments").status_code == 200
