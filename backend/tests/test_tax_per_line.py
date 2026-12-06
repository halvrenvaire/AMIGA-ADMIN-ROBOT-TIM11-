"""Pajak tahap 9 (feedback owner 20 Okt 2026): PPh per baris. Tahap 20: PPN tidak lagi diatur (baris PPN adalah
baris biasa) dan PPh bisa dikurangi dari atau ditambahkan ke jumlah bukti.

Contoh utama: AC Split 2 x 1.000.000 + jasa pemasangan 500.000 + PPN 11% 275.000 = 2.775.000.
PPh 23 hanya dipotong dari jasa: 2% x 500.000 = 10.000 (bukan 55.500 dari seluruh bukti).
"""
import re
from decimal import Decimal

import pytest

from app.main import app
from app.services import tax_service
from app.services.bedrock_client import BedrockError
from app.services.extraction_service import ExtractedLine
from tests.test_documents import api, detail, extractor, invoice, send, tx, upload  # noqa: F401
from tests.test_reference import approve
from tests.test_review import edit_file
from tests.test_tax import PIC, pdf_text, set_tax

D = r"\d\d-\d\d-\d{4} "  # Tahap 23: kolom Tanggal di tabel voucher

AC = ExtractedLine("AC Split 1 PK", Decimal(2), Decimal(1000000), Decimal(2000000))
PASANG = ExtractedLine("Jasa pemasangan AC", Decimal(1), Decimal(500000), Decimal(500000))
PPN = ExtractedLine("PPN 11%", None, None, Decimal(275000))


def ac_invoice(**kw):
    return invoice(vendor_name="PT Sejuk Selalu", invoice_no="INV-AC-01", line_items=[AC, PASANG, PPN],
                   total=Decimal(2775000), **kw)


def draft_id(extractor, result=None):
    extractor.result = result or ac_invoice()
    return upload(submit=False).json()["id"]


def per_line(doc_id, assign, npwp=True, method="deduct", extra=None):
    lines = [{"index": i, "pph": code} for i, code in assign.items()] + (extra or [])
    return set_tax(doc_id, mode="line", npwp=npwp, lines=lines, method=method)


def voucher_text(doc_id):
    send(doc_id)
    approve(detail(doc_id))
    return pdf_text(api(PIC).get(f"/documents/{doc_id}/voucher").content)


# --- Saran per baris ---

def test_rules_suggest_pph_per_line_without_ai(extractor):
    doc = detail(draft_id(extractor))
    sugg = doc["files"][0]["data"]["line_suggestions"]
    # Baris PPN tidak lagi dikenali: disarankan seperti baris lain (barang, tidak dipotong)
    assert [s and (s["code"], s["source"]) for s in sugg] == [("NONE", "aturan"), ("PPH23", "aturan"), ("NONE", "aturan")]


def test_ai_recommendation_is_saved_as_suggestion_only(extractor, monkeypatch):
    doc_id = draft_id(extractor)

    class FakeBedrock:
        def generate(self, *a, **kw):
            return '{"lines": [{"no": 1, "code": "NONE", "reason": "Pembelian barang"}, ' \
                   '{"no": 2, "code": "PPH21", "reason": "Jasa pemasangan"}]}'

    monkeypatch.setattr(app.state, "bedrock", FakeBedrock(), raising=False)
    r = api(PIC).post(f"/documents/{doc_id}/files/1/tax/ai-suggest")
    assert r.status_code == 200
    data = r.json()["files"][0]["data"]
    # PPh 21 untuk PT dikoreksi ke PPh 23; saran tidak langsung diterapkan
    assert [s and (s["code"], s["source"]) for s in data["line_suggestions"]] == [
        ("NONE", "ai"), ("PPH23", "ai"), ("NONE", "aturan")]
    assert "tax" not in data
    # Rincian berubah: saran AI lama tidak berlaku lagi, kembali ke aturan
    lines = data["line_items"]
    lines[1]["description"] = "Jasa servis AC"
    data = edit_file(doc_id, line_items=lines).json()["files"][0]["data"]
    assert data["line_suggestions"][1]["source"] == "aturan"


def test_ai_unavailable_returns_clear_message(extractor, monkeypatch):
    doc_id = draft_id(extractor)

    class Down:
        def generate(self, *a, **kw):
            raise BedrockError("kredensial ditolak")

    monkeypatch.setattr(app.state, "bedrock", Down(), raising=False)
    r = api(PIC).post(f"/documents/{doc_id}/files/1/tax/ai-suggest")
    assert r.status_code == 503 and "Saran berbasis aturan tetap dapat Anda gunakan" in r.json()["detail"]
    assert detail(doc_id)["files"][0]["data"]["line_suggestions"][1]["code"] == "PPH23"


# --- PPh per baris ---

def test_pph_only_on_selected_lines(extractor):
    doc_id = draft_id(extractor)
    r = per_line(doc_id, {0: None, 1: "PPH23"})
    assert r.status_code == 200
    tax = r.json()["files"][0]["data"]["tax"]
    assert (tax["mode"], tax["amount"]) == ("line", "10000")
    assert [(g["code"], g["base"], g["amount"], g["lines"]) for g in tax["groups"]] == [("PPH23", "500000", "10000", [1])]
    summary = r.json()["tax_summary"]
    assert Decimal(summary["net"]) == Decimal(2765000)
    assert summary["lines"][0]["detail"] == "Jasa pemasangan AC"
    # Satu jenis untuk seluruh bukti: 2% x 2.775.000 = 55.500 (pembanding; baris PPN ikut karena baris biasa)
    assert set_tax(doc_id, code="PPH23").json()["files"][0]["data"]["tax"]["amount"] == "55500"


def test_multi_select_lines_and_several_pph_types(extractor):
    lines = [AC, PASANG, ExtractedLine("Jasa servis berkala", Decimal(1), Decimal(300000), Decimal(300000)),
             ExtractedLine("Sewa ruang gudang", Decimal(1), Decimal(1000000), Decimal(1000000))]
    doc_id = draft_id(extractor, invoice(vendor_name="PT Sejuk Selalu", line_items=lines, total=Decimal(3800000)))
    tax = per_line(doc_id, {1: "PPH23", 2: "PPH23", 3: "PPH4_2"}).json()["files"][0]["data"]["tax"]
    assert [(g["code"], g["base"], g["amount"]) for g in tax["groups"]] == [
        ("PPH23", "800000", "16000"), ("PPH4_2", "1000000", "100000")]
    text = voucher_text(doc_id)
    # Potongan per jenis tepat di bawah barang terakhir yang dipotong jenis itu
    # Tahap 23: kolom Tanggal dan Qty (D = tanggal)
    assert re.search(rf"3 {D}Jasa servis berkala .*? 4 {D}Potongan PPh 23 \(Rp ?800\.000 x 2%\) "
                     r"Jasa pemasangan AC, Jasa servis 1 \(Rp ?16\.000\) berkala 5 \S+ Sewa ruang gudang", text)  # uraian dibungkus
    assert re.search(rf"6 {D}Potongan PPh 4 ayat 2 \(final\) \(Rp ?1\.000\.000 x 10%\) Sewa ruang gudang", text)
    assert re.search(r"TOTAL DIBAYARKAN Rp ?3\.684\.000", text)


def test_no_npwp_doubles_pph23_per_line(extractor):
    tax = per_line(draft_id(extractor), {1: "PPH23"}, npwp=False).json()["files"][0]["data"]["tax"]
    assert tax["groups"][0]["rate"] == "4" and tax["amount"] == "20000"


def test_line_choice_survives_data_edit_and_is_recomputed(extractor):
    doc_id = draft_id(extractor)
    data = per_line(doc_id, {1: "PPH23"}).json()["files"][0]["data"]
    lines = data["line_items"]
    assert lines[1]["pph"] == "PPH23"
    lines[1]["subtotal"] = "600000"
    lines[1]["unit_price"] = "600000"
    lines[2]["subtotal"] = "286000"
    tax = edit_file(doc_id, line_items=lines, total="2886000").json()["files"][0]["data"]["tax"]
    assert (tax["groups"][0]["base"], tax["amount"]) == ("600000", "12000")


def test_invalid_line_choice_is_rejected(extractor):
    doc_id = draft_id(extractor)
    assert per_line(doc_id, {1: "PPN99"}).status_code == 422
    assert per_line(doc_id, {9: "PPH23"}).status_code == 422


def test_line_mode_with_nothing_selected_means_no_deduction(extractor):
    doc_id = draft_id(extractor)
    r = per_line(doc_id, {})
    assert r.json()["files"][0]["data"]["tax"]["amount"] == "0"
    assert send(doc_id).json()["status"] == "READY_FOR_REVIEW"


# --- Tahap 20: tanpa PPN, PPh dikurangi atau ditambahkan ---

def test_ppn_line_is_printed_as_an_ordinary_row(extractor):
    doc_id = draft_id(extractor)
    per_line(doc_id, {1: "PPH23"})
    text = voucher_text(doc_id)
    assert re.search(rf"1 {D}AC Split 1 PK \(2 x Rp ?1\.000\.000\) 2 Rp ?2\.000\.000 "
                     rf"2 {D}Jasa pemasangan AC \(1 x Rp ?500\.000\) 1 Rp ?500\.000 "
                     rf"3 {D}Potongan PPh 23 \(Rp ?500\.000 x 2%\) Jasa pemasangan AC 1 \(Rp ?10\.000\) "
                     rf"4 {D}PPN 11% 1 Rp ?275\.000", text)
    assert "termasuk PPN" not in text
    assert re.search(r"TOTAL DIBAYARKAN Rp ?2\.765\.000", text)


def test_old_ppn_fields_from_the_client_are_ignored(extractor):
    doc_id = draft_id(extractor)
    r = set_tax(doc_id, code="PPH23", vat={"mode": "excluded", "rate": "12", "show": True}, vat_amount="1",
                lines=[{"index": 2, "kind": "vat", "vat": False}])
    assert r.status_code == 200
    data = r.json()["files"][0]["data"]
    assert "vat" not in data["tax"] and "vat" not in r.json()["tax_summary"]
    assert all("kind" not in li and "vat" not in li for li in data["line_items"])
    assert Decimal(r.json()["tax_summary"]["net"]) == Decimal(2775000) - Decimal(55500)


def test_pph_added_to_the_total_is_borne_by_the_company(extractor):
    doc_id = draft_id(extractor)
    r = per_line(doc_id, {1: "PPH23"}, method="add")
    tax = r.json()["files"][0]["data"]["tax"]
    assert (tax["method"], tax["amount"]) == ("add", "10000")
    summary = r.json()["tax_summary"]
    assert (Decimal(summary["tax_total"]), Decimal(summary["added_total"]), Decimal(summary["net"])) == (0, 10000, 2785000)
    assert summary["lines"][0]["method"] == "add"
    text = voucher_text(doc_id)
    assert re.search(rf"3 {D}PPh 23 ditanggung perusahaan \(Rp ?500\.000 x 2%\) Jasa pemasangan AC 1 Rp ?10\.000", text)
    assert "(Rp 10.000)" not in text
    assert re.search(r"TOTAL DIBAYARKAN Rp ?2\.785\.000", text)
    row = next(r for r in api(PIC).get("/vouchers").json() if r["document_id"] == doc_id)
    assert (Decimal(row["total"]), Decimal(row["added_total"])) == (2785000, 10000)


def test_method_is_kept_when_the_invoice_is_edited(extractor):
    doc_id = draft_id(extractor)
    set_tax(doc_id, code="PPH23", method="add")
    lines = detail(doc_id)["files"][0]["data"]["line_items"]
    lines[1]["unit_price"] = "600000"
    data = edit_file(doc_id, line_items=lines, total="2875000").json()["files"][0]["data"]
    assert (data["tax"]["method"], data["tax"]["amount"]) == ("add", "57500")


@pytest.mark.parametrize("method", ["deduct", "add"])
def test_voucher_rows_always_sum_to_net(method):
    from types import SimpleNamespace as N
    from app.services.voucher_service import voucher_rows
    data = {"invoice_no": "INV-9", "total": "1110000", "line_items": [
        {"description": "Kursi", "qty": "3", "unit_price": "222000", "subtotal": "666000", "pph": "PPH23"},
        {"description": "Meja", "qty": "1", "unit_price": "333000", "subtotal": "333000"},
        {"description": "PPN 11%", "subtotal": "111000"}]}
    data["tax"] = tax_service.build(None, True, None, True, data, mode="line", method=method,
                                    table={"PPH23": N(name="PPh 23", rate_npwp=Decimal(2), rate_no_npwp=Decimal(4))})
    rows, paid = voucher_rows(N(files=[N(data=data)], extraction=None))
    items = [a for t, a, cut in rows if not t.startswith(("Potongan", "PPh"))]
    assert sum(items, Decimal(0)) == Decimal(1110000)
    sign = 1 if method == "add" else -1
    assert paid == Decimal(1110000) + sign * Decimal(data["tax"]["amount"]) == tax_service.file_payable(data)
