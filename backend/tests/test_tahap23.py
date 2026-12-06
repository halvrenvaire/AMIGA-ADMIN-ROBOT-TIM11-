"""Tahap 23 (feedback klien 6 Des 2026): ganti pajak di draf banyak bukti, kop voucher (Nomor, Nama, Peruntukan,
Tanggal, Nominal) dengan kolom Tanggal & Qty, biaya tanpa lampiran (dengan catatan) sebelum diajukan."""
from decimal import Decimal

from tests.test_documents import api, detail, extractor, invoice, make_pdf, tx  # noqa: F401
from tests.test_multi_invoice import second_invoice, upload_many
from tests.test_tax import JASA
from tests.test_tax_per_line import voucher_text
from tests.test_total_only import PIC

DRAFT = {"submit": False}


def _three_bukti(extractor, method="add"):
    """Draf 3 bukti (seperti kasus klien: banyak bukti, Pajak ditambahkan), semua PPh 23."""
    extractor.result = [invoice(line_items=JASA), second_invoice(), invoice(invoice_no="INV-003", line_items=JASA)]
    doc_id = upload_many([make_pdf(), make_pdf(), make_pdf()], pph_method=method, **DRAFT).json()["id"]
    for pos in (1, 2, 3):
        r = api(PIC).put(f"/documents/{doc_id}/files/{pos}/tax", json={"code": "PPH23"})
        assert r.status_code == 200, r.text
    return doc_id


def _rows(doc_id, rows):
    return api(PIC).put(f"/documents/{doc_id}/voucher-rows", json={"rows": rows})


def _tax(doc, pos):
    return next(f for f in doc["files"] if f["position"] == pos)["data"]["tax"]


# --- T23.1 Ganti pajak di draf banyak bukti (H1–H3) ---

def test_h1_change_code_after_manual_amount_recalculates(extractor):
    doc_id = _three_bukti(extractor)
    # Nominal pajak bukti 3 pernah diubah dari tabel voucher → pajak manual (calc=false)
    keys = [r["keys"] for r in detail(doc_id)["voucher_rows"]]
    rows = [{"keys": k, **({"amount": "19000"} if k == ["f3:pph"] else {})} for k in keys]
    assert _rows(doc_id, rows).status_code == 200
    assert _tax(detail(doc_id), 3)["calc"] is False
    net_before = Decimal(detail(doc_id)["tax_summary"]["net"])
    # Layar mengirim ulang nominal lama (hitung otomatis masih mati) saat jenisnya diganti
    r = api(PIC).put(f"/documents/{doc_id}/files/3/tax", json={"code": "PPH21", "calc": False, "amount": "19000"})
    assert r.status_code == 200, r.text
    tax = _tax(r.json(), 3)
    assert tax["code"] == "PPH21" and tax.get("calc") is not False
    assert Decimal(tax["amount"]) == round(Decimal(tax["base"]) * Decimal(tax["rate"]) / 100)
    assert Decimal(r.json()["tax_summary"]["net"]) != net_before


def test_h1_manual_amount_with_new_value_is_kept(extractor):
    doc_id = _three_bukti(extractor)
    r = api(PIC).put(f"/documents/{doc_id}/files/2/tax", json={"code": "PPH21", "calc": False, "amount": "12345"})
    assert r.status_code == 200, r.text
    tax = _tax(r.json(), 2)
    assert (tax["code"], tax["calc"], Decimal(tax["amount"])) == ("PPH21", False, 12345)


def test_h2_tax_text_override_dropped_when_tax_changes(extractor):
    doc_id = _three_bukti(extractor)
    keys = [r["keys"] for r in detail(doc_id)["voucher_rows"]]
    rows = [{"keys": k, **({"text": "PPh 23 jasa konsultan (diubah PIC)"} if k == ["f2:pph"] else {}),
             **({"text": "Uraian barang diubah"} if k == ["f2:l0"] else {})} for k in keys]
    assert _rows(doc_id, rows).status_code == 200
    r = api(PIC).put(f"/documents/{doc_id}/files/2/tax", json={"code": "PPH21"})
    assert r.status_code == 200, r.text
    texts = {tuple(x["keys"]): x["text"] for x in r.json()["voucher_rows"]}
    assert "diubah PIC" not in texts[("f2:pph",)] and "PPh 21" in texts[("f2:pph",)]
    assert texts[("f2:l0",)] == "Uraian barang diubah"  # uraian lain tetap
    history = api(PIC).get(f"/documents/{doc_id}/history").json()
    assert any("Uraian pajak bukti 2" in (h.get("field") or "") for h in history)


def test_h2_text_kept_when_tax_unchanged(extractor):
    doc_id = _three_bukti(extractor)
    keys = [r["keys"] for r in detail(doc_id)["voucher_rows"]]
    rows = [{"keys": k, **({"text": "PPh jasa (diubah PIC)"} if k == ["f1:pph"] else {})} for k in keys]
    assert _rows(doc_id, rows).status_code == 200
    api(PIC).put(f"/documents/{doc_id}/files/1/tax", json={"code": "PPH23"})  # sama, tidak berubah
    texts = {tuple(x["keys"]): x["text"] for x in detail(doc_id)["voucher_rows"]}
    assert texts[("f1:pph",)] == "PPh jasa (diubah PIC)"


def test_h3_apply_all_only_empty_keeps_pic_choice(extractor):
    extractor.result = [invoice(line_items=JASA), second_invoice(), invoice(invoice_no="INV-003", line_items=JASA)]
    doc_id = upload_many([make_pdf(), make_pdf(), make_pdf()], auto_tax="false", **DRAFT).json()["id"]
    assert api(PIC).put(f"/documents/{doc_id}/files/2/tax", json={"code": "PPH21"}).status_code == 200
    r = api(PIC).post(f"/documents/{doc_id}/tax/apply-all?only_empty=true")
    assert r.status_code == 200, r.text
    assert _tax(r.json(), 2)["code"] == "PPH21"
    assert all(_tax(r.json(), p) for p in (1, 3))
    # Tanpa only_empty: perilaku lama, semua bukti diisi ulang saran sistem
    r = api(PIC).post(f"/documents/{doc_id}/tax/apply-all")
    assert _tax(r.json(), 2)["source"] == "auto"


# --- T23.3 Kop voucher (Nomor, Nama, Peruntukan, Tanggal, Nominal) dan kolom Tanggal & Qty ---

def _text(pdf_bytes) -> str:
    import io
    import re
    from pypdf import PdfReader
    return re.sub(r"\s+", " ", " ".join(p.extract_text() for p in PdfReader(io.BytesIO(pdf_bytes)).pages))


def test_voucher_header_has_number_name_purpose_and_nominal(extractor):
    extractor.result = invoice(line_items=JASA)
    doc_id = upload_many([make_pdf()], purpose="Pembayaran jasa konsultan Desember 2026", **DRAFT).json()["id"]
    assert detail(doc_id)["purpose"] == "Pembayaran jasa konsultan Desember 2026"
    text = voucher_text(doc_id)
    no = next(x["voucher_no"] for x in api(PIC).get("/vouchers").json() if x["document_id"] == doc_id)
    assert f"Nomor {no}" in text and "Nama Rina (PIC Alpha)" in text
    assert "Peruntukan Pembayaran jasa konsultan Desember 2026" in text
    assert "Nominal Rp 900.000" in text and "TOTAL DIBAYARKAN Rp 900.000" in text
    # Kolom Tanggal (tanggal bukti) dan Qty seperti contoh voucher klien
    assert "No Tanggal Uraian Qty Jumlah" in text and "01-10-2026 Jasa konsultan pajak Oktober" in text


def test_simulation_header_number_and_date_pending(extractor):
    extractor.result = invoice(line_items=JASA)
    doc_id = upload_many([make_pdf()], **DRAFT).json()["id"]
    r = api(PIC).get(f"/documents/{doc_id}/voucher-preview", params={"attachments": False})
    text = _text(r.content)
    assert "Nomor (terbit setelah disetujui)" in text and "Tanggal (terbit setelah disetujui)" in text
    assert "Peruntukan" not in text  # kosong: baris tidak dicetak


def test_submitter_name_falls_back_to_account_name():
    from types import SimpleNamespace as N
    from app.services.voucher_service import submitter_name
    users = {1: N(full_name="Dina (PIC)"), 2: N(full_name="Intake")}
    db = N(get=lambda _model, key: users.get(key))
    assert submitter_name(N(signers=[{"kind": "PENGAJU", "name": " Yussie "}])) == "Yussie"
    assert submitter_name(N(signers=[], on_behalf_of=1, uploaded_by=2), db) == "Dina (PIC)"
    assert submitter_name(N(signers=[], on_behalf_of=None, uploaded_by=2), db) == "Intake"
    assert submitter_name(N(signers=[])) is None


def test_purpose_can_be_changed_until_submitted(extractor):
    extractor.result = invoice(line_items=JASA)
    doc_id = upload_many([make_pdf()], **DRAFT).json()["id"]
    r = api(PIC).put(f"/documents/{doc_id}/options", json={"purpose": "  Operasional Desember  "})
    assert r.status_code == 200 and r.json()["purpose"] == "Operasional Desember"
    history = api(PIC).get(f"/documents/{doc_id}/history").json()
    assert any(h.get("field") == "Peruntukan" for h in history)
    assert api(PIC).put(f"/documents/{doc_id}/options", json={"purpose": ""}).json()["purpose"] is None


# --- T23.4 Biaya tanpa lampiran (di Unggah dan sebelum diajukan), catatan untuk reviewer ---

ADMIN = {"extra": "Biaya Admin Bank", "amount": "25000", "reason": "Potongan bank saat transfer, tidak ada bukti"}


def test_upload_with_extra_costs_without_attachment(extractor):
    import json
    extractor.result = invoice(line_items=JASA)
    doc_id = upload_many([make_pdf()], extra_rows=json.dumps([ADMIN]), **DRAFT).json()["id"]
    doc = detail(doc_id)
    extra = [x for x in doc["voucher_rows"] if x["extra"]]
    assert [(x["text"], Decimal(x["amount"]), x["reason"]) for x in extra] == [
        ("Biaya Admin Bank", 25000, ADMIN["reason"])]
    assert doc["voucher_rows"][-1]["extra"] is True  # dicetak setelah baris bukti
    assert len(doc["files"]) == 1  # tidak ada file bukti tambahan
    # Diajukan tanpa lampiran untuk biaya itu; total dibayar ikut naik
    r = api(PIC).put(f"/documents/{doc_id}/files/1/tax", json={"code": "NONE"})
    assert Decimal(r.json()["tax_summary"]["net"]) == 925000
    assert api(PIC).post(f"/documents/{doc_id}/submit").status_code == 200
    reviewer = detail(doc_id)["assigned_reviewer"]
    from tests.test_reference import NAMES
    seen = api(NAMES[reviewer]).get(f"/documents/{doc_id}").json()
    assert any(x["extra"] and x["reason"] == ADMIN["reason"] for x in seen["voucher_rows"])  # Reviewer melihat catatannya


def test_bad_extra_costs_at_upload_are_rejected(extractor):
    extractor.result = invoice(line_items=JASA)
    for raw in ("bukan json", '{"extra": "x"}', '[{"keys": ["f1:t"]}]', '[{"extra": "Biaya Admin", "amount": "0"}]',
                '[{"extra": " ", "amount": "5000"}]'):
        r = upload_many([make_pdf()], extra_rows=raw, **DRAFT)
        assert r.status_code == 422, (raw, r.text)


def test_reason_is_kept_when_table_is_saved_and_not_printed(extractor):
    extractor.result = invoice(line_items=JASA)
    doc_id = upload_many([make_pdf()], **DRAFT).json()["id"]
    keys = [r["keys"] for r in detail(doc_id)["voucher_rows"]]
    r = _rows(doc_id, [{"keys": k} for k in keys] + [ADMIN])
    assert r.status_code == 200, r.text
    assert next(x for x in r.json()["voucher_rows"] if x["extra"])["reason"] == ADMIN["reason"]
    text = voucher_text(doc_id)
    assert "Biaya Admin Bank" in text and ADMIN["reason"] not in text  # catatan untuk reviewer, tidak dicetak
