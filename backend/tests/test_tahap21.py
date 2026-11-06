"""Tahap 21 (review Tahap 20, 6 Nov 2026): Terapkan saran sistem untuk DSS, cara hitung PPh per voucher, tabel voucher
bebas diubah (uraian, jumlah, baris tambahan, nominal PPh), lampiran global dan halaman ganda, unggah bukti di draf."""
import re
from decimal import Decimal

from tests.test_documents import api, detail, extractor, invoice, make_pdf, send, tx  # noqa: F401
from tests.test_documents import upload as upload_t
from tests.test_tax import JASA, set_tax as set_tax_t
from tests.test_multi_invoice import upload_many
from tests.test_reimburse import REIMBURSE, bon_tol
from tests.test_tahap20 import pdf_of, preview, text_of
from tests.test_tax_per_line import draft_id, per_line, voucher_text
from tests.test_dss_pph23 import DSS, DssExtractor, dss_fronts
from tests.test_invoice_split import numbered_pdf, use
from tests.test_total_only import PIC, upload


def _dss_doc() -> dict:
    use(DssExtractor(dss_fronts()))
    return detail(upload(numbered_pdf(32), auto_tax="true").json()["id"])


# --- 6. Terapkan saran sistem (DSS: imbalan jasa belum pasti) ---

def test_apply_all_sets_pph23_from_unsure_service_fee(tx):
    doc = _dss_doc()
    assert all(f["data"].get("tax") is None for f in doc["files"])  # unggah otomatis tetap tidak memasang
    r = api(PIC).post(f"/documents/{doc['id']}/tax/apply-all")
    assert r.status_code == 200, r.text
    for f, (_, _, _, fee, _) in zip(r.json()["files"], DSS):
        tax = f["data"]["tax"]
        assert tax["code"] == "PPH23" and Decimal(tax["base"]) == Decimal(fee) and tax["base_check"] is True
        assert Decimal(tax["amount"]) == round(Decimal(fee) * Decimal("0.02"))


def test_apply_suggestion_one_bukti_sets_pph23_from_unsure_service_fee(tx):
    doc = _dss_doc()
    r = api(PIC).post(f"/documents/{doc['id']}/files/1/tax/apply-suggestion")
    assert r.status_code == 200, r.text
    tax = r.json()["files"][0]["data"]["tax"]
    assert (tax["code"], Decimal(tax["base"]), tax["base_check"]) == ("PPH23", Decimal(DSS[0][3]), True)
    assert all(f["data"].get("tax") is None for f in r.json()["files"][1:])


# --- 7. Cara hitung PPh per voucher ---

def test_pph_method_is_chosen_at_upload_and_changed_for_all_bukti(extractor):
    extractor.result = invoice(line_items=JASA)
    doc = upload_t(submit=False, pph_method="add").json()
    assert doc["pph_method"] == "add"
    r = api(PIC).put(f"/documents/{doc['id']}/files/1/tax", json={"code": "PPH23", "method": "deduct"})  # diabaikan
    assert r.json()["files"][0]["data"]["tax"]["method"] == "add" and Decimal(r.json()["tax_summary"]["net"]) == 918000
    r = api(PIC).put(f"/documents/{doc['id']}/pph-method", json={"method": "deduct"})
    assert r.status_code == 200 and r.json()["pph_method"] == "deduct"
    assert r.json()["files"][0]["data"]["tax"]["method"] == "deduct" and Decimal(r.json()["tax_summary"]["net"]) == 882000
    history = api(PIC).get(f"/documents/{doc['id']}/history").json()
    assert any(h.get("field") == "Cara hitung PPh (semua bukti)" for h in history)
    send(doc["id"])
    assert api(PIC).put(f"/documents/{doc['id']}/pph-method", json={"method": "add"}).status_code == 409


# --- 3 & 1. Tabel voucher: uraian, jumlah, baris tambahan, nominal PPh ---

def _rows(doc_id, rows):
    return api(PIC).put(f"/documents/{doc_id}/voucher-rows", json={"rows": rows})


def test_extra_rows_change_the_total_everywhere(extractor):
    extractor.result = invoice(line_items=JASA)
    doc_id = upload_t(submit=False).json()["id"]
    set_tax_t(doc_id, code="PPH23")
    r = _rows(doc_id, [{"keys": ["f1:l0"]}, {"keys": ["f1:pph"], "text": "Potongan PPh 23 jasa konsultan"},
                       {"extra": "Biaya Admin", "amount": "5000"}, {"extra": "Potongan lain", "amount": "-2000"}])
    assert r.status_code == 200, r.text
    body = r.json()
    assert Decimal(body["tax_summary"]["extra_total"]) == 3000 and Decimal(body["tax_summary"]["net"]) == 885000
    extra = [x for x in body["voucher_rows"] if x["extra"]]
    assert [(x["text"], Decimal(x["amount"]), x["cut"]) for x in extra] == [("Biaya Admin", 5000, False),
                                                                          ("Potongan lain", 2000, True)]
    assert body["voucher_rows"][1]["text"] == "Potongan PPh 23 jasa konsultan"  # uraian PPh bisa diubah
    for bad in ({"extra": " ", "amount": "5000"}, {"extra": "Biaya Admin"}, {"extra": "Biaya Admin", "amount": "x"},
                {"extra": "Biaya Admin", "amount": "0"}):
        assert _rows(doc_id, [bad]).status_code == 422
    text = voucher_text(doc_id)
    assert "Potongan PPh 23 jasa konsultan" in text and "Biaya Admin" in text
    assert re.search(r"TOTAL DIBAYARKAN Rp ?885\.000", text)
    row = next(x for x in api(PIC).get("/vouchers").json() if x["document_id"] == doc_id)
    assert (Decimal(row["total"]), Decimal(row["extra_total"])) == (885000, 3000)


def test_amount_from_table_is_written_back_to_data_and_tax(extractor):
    extractor.result = invoice(line_items=JASA)
    doc_id = upload_t(submit=False).json()["id"]
    set_tax_t(doc_id, code="PPH23")
    # Jumlah baris bukti: subtotal, harga satuan, dan total bukti ikut berubah; PPh otomatis dihitung ulang
    r = _rows(doc_id, [{"keys": ["f1:l0"], "amount": "1000000"}, {"keys": ["f1:pph"]}])
    assert r.status_code == 200, r.text
    data = r.json()["files"][0]["data"]
    assert (Decimal(data["line_items"][0]["subtotal"]), Decimal(data["line_items"][0]["unit_price"])) == (1000000, 1000000)
    assert Decimal(data["total"]) == 1000000 and Decimal(data["tax"]["amount"]) == 20000
    # Nominal PPh diubah kasar dari tabel → pajak bukti jadi nominal manual
    r = _rows(doc_id, [{"keys": ["f1:l0"]}, {"keys": ["f1:pph"], "amount": "19000"}])
    tax = r.json()["files"][0]["data"]["tax"]
    assert (tax["calc"], Decimal(tax["amount"]), tax["from_table"]) == (False, 19000, True)
    assert Decimal(r.json()["tax_summary"]["net"]) == 981000
    history = api(PIC).get(f"/documents/{doc_id}/history").json()
    assert any("(dari tabel voucher)" in (h.get("field") or "") for h in history)
    # Gabungan dan minus ditolak
    assert _rows(doc_id, [{"keys": ["f1:l0"], "amount": "-1"}]).status_code == 422


def test_line_mode_pph_amount_override_survives_recalculation(extractor):
    doc_id = draft_id(extractor)
    per_line(doc_id, {1: "PPH23"})
    r = _rows(doc_id, [{"keys": ["f1:pph:PPH23"], "amount": "9000"}])
    assert r.status_code == 200, r.text
    tax = r.json()["files"][0]["data"]["tax"]
    assert Decimal(tax["amount"]) == 9000 and tax["groups"][0]["manual"] is True


# --- 8 & 9. Lampiran: tata letak global 1–10, halaman yang sama sekali saja ---

def test_ten_per_sheet_is_two_columns_by_five_rows(extractor):
    from app.services import voucher_attachments
    assert voucher_attachments._grid(10) == (2, 5)
    extractor.result = [bon_tol(i) for i in range(1, 13)]
    doc_id = upload_many([pdf_of(150, 450)] * 12, submit=False, request_type=REIMBURSE).json()["id"]
    r = api(PIC).put(f"/documents/{doc_id}/attachments/settings", json={"per_page": 10})
    assert r.status_code == 200, r.text
    assert (r.json()["per_page"], [len(s) for s in r.json()["sheets"]]) == (10, [10, 2])
    assert len(preview(doc_id).pages) == 1 + 2


def test_same_page_split_into_many_bukti_is_attached_once(extractor):
    # Satu halaman berisi 3 tagihan → 3 bukti dengan halaman yang sama (contoh: test_voucher bayar dss.pdf)
    doc_id = upload_t(submit=False, pdf=make_pdf()).json()["id"]
    for _ in range(2):
        assert api(PIC).post(f"/documents/{doc_id}/files",
                             json={"source_position": 1, "page_from": 1, "page_to": 1, "read_ai": False}).status_code == 201
    info = api(PIC).get(f"/documents/{doc_id}/attachments").json()
    assert info["dedupe"] is True and info["duplicates"] == [[1, 2, 3]]
    assert [c["positions"] for s in info["sheets"] for c in s] == [[1, 2, 3]]
    reader = preview(doc_id)
    assert len(reader.pages) == 1 + 1 and "Bukti 1-3: invoice.pdf" in text_of(reader)
    off = api(PIC).put(f"/documents/{doc_id}/attachments/settings", json={"dedupe": False}).json()
    assert [c["positions"] for s in off["sheets"] for c in s] == [[1], [2], [3]]
    assert len(preview(doc_id).pages) == 1 + 3


# --- 4. Unggah bukti tambahan di draf ---

def _more(doc_id, read_ai, n=1):
    files = [("files", (f"tambahan{i}.pdf", make_pdf(), "application/pdf")) for i in range(n)]
    return api(PIC).post(f"/documents/{doc_id}/uploads", data={"read_ai": str(read_ai).lower()}, files=files)


def test_pic_uploads_more_bukti_to_the_draft(extractor):
    extractor.result = invoice(line_items=JASA)
    doc_id = upload_t(submit=False).json()["id"]
    set_tax_t(doc_id, code="PPH23")
    before = detail(doc_id)["files"][0]["data"]
    r = _more(doc_id, read_ai=False)
    assert r.status_code == 201, r.text
    files = r.json()["files"]
    assert [f["original_filename"] for f in files] == ["invoice.pdf", "tambahan0.pdf"]
    assert files[0]["data"] == {**before, **{k: files[0]["data"][k] for k in ("line_suggestions",) if k in files[0]["data"]}}
    assert files[1]["data"].get("total") in (None, "")  # diisi PIC
    # Dibaca AI: hanya bukti baru
    extractor.result = invoice(invoice_no="INV-ADM", total=Decimal(5000), line_items=[])
    r = _more(doc_id, read_ai=True)
    assert r.status_code == 201, r.text
    doc = detail(doc_id)
    assert len(doc["files"]) == 3 and doc["files"][2]["data"]["invoice_no"] == "INV-ADM"
    assert doc["files"][0]["data"]["tax"]["code"] == "PPH23"
    history = api(PIC).get(f"/documents/{doc_id}/history").json()
    assert any("Ditambahkan: tambahan0.pdf" in (h.get("new_value") or "") for h in history)


def test_more_bukti_only_while_draft(extractor):
    doc_id = upload_t().json()["id"]  # langsung diajukan
    assert _more(doc_id, read_ai=False).status_code == 409
