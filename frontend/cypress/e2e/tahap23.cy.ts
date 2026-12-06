export {};

/**
 * Tahap 23 (feedback klien 6 Des 2026): istilah "Pajak", ganti pajak di draf banyak bukti (nominal manual dihitung
 * ulang), dialog "Periksa sebelum diajukan" dengan Peruntukan dan biaya tanpa lampiran.
 * Draf dibuat lewat API (AI dimatikan di E2E, jadi data bukti diisi seperti PIC mengisi manual).
 */

const PIC = "pic.alpha@amiga.test";
let docId = "";

function api(method: string, path: string, body?: unknown) {
  return cy.token(PIC).then((token) => cy.request({
    method, url: `/api${path}`, body, headers: { Authorization: `Bearer ${token}` },
  }));
}

/** Draf 3 bukti, cara hitung Pajak ditambahkan, PPh 23 di semua bukti (seperti draf 14 bukti klien). */
function makeDraft() {
  cy.fixture("sys_normal_a.pdf", "binary").then((bin: string) => {
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    cy.token(PIC).then((token) => cy.window().then(async (win) => {
      const clients = await (await win.fetch("/api/clients", { headers: { Authorization: `Bearer ${token}` } })).json();
      const form = new win.FormData();
      form.set("client_id", clients.find((c: { name: string }) => c.name === "PT Klien Alpha").id);
      form.set("request_type", "Voucher Pengeluaran Vendor");
      form.set("submitted_date", new Date().toISOString().slice(0, 10));
      form.set("pph_method", "add");
      form.set("purpose", "Pembayaran vendor Desember");
      for (let i = 1; i <= 3; i++) form.append("files", new win.Blob([bytes], { type: "application/pdf" }), `bukti${i}.pdf`);
      const r = await win.fetch("/api/documents", { method: "POST", body: form, headers: { Authorization: `Bearer ${token}` } });
      docId = (await r.json()).id;
    }));
  });
  cy.then(() => {
    const ready = (n = 0): void => {
      api("GET", `/documents/${docId}`).then((r) => {
        if (r.body.status === "QUEUED" || r.body.status === "PROCESSING") { if (n < 30) { cy.wait(1000); ready(n + 1); } }
      });
    };
    ready();
  });
  cy.then(() => {
    [1, 2, 3].forEach((pos) => {
      api("PUT", `/documents/${docId}/files/${pos}/data`, {
        vendor_name: `PT Vendor ${pos}`, invoice_no: `INV-23-${pos}`, invoice_date: "2026-12-01", total: 1000000 * pos,
        description: `Jasa konsultan bukti ${pos}`, line_items: [],
      });
      api("PUT", `/documents/${docId}/files/${pos}/tax`, { code: "PPH23" });
    });
  });
}

describe("Tahap 23: Pajak, ganti pajak banyak bukti, periksa sebelum diajukan", () => {
  before(() => {
    cy.visitAs(PIC, "/unggah");
    makeDraft();
  });

  it("T23-01 Istilah Pajak di tab Pajak dan bar total, nama jenis tetap PPh 23", () => {
    cy.visitAs(PIC, `/dokumen/${docId}`);
    cy.contains("[role=tab]", "Pajak").click();
    cy.contains(".tax-methodbar", "Cara hitung Pajak");
    cy.contains(".method-card", "Pajak ditambahkan").should("contain.text", "Dibayar = jumlah bukti + Pajak");
    cy.contains(".method-card", "Pajak dipotong").should("contain.text", "Dibayar = jumlah bukti − Pajak");
    cy.get("body").should("not.contain.text", "Cara hitung PPh");
    cy.get("#tax-code option:selected").should("contain.text", "PPh 23");
    cy.contains(".ws-totals", "Pajak +").find(".tax-kinds").should("contain.text", "PPh 23");
  });

  it("T23-02 Nominal manual dihitung ulang saat jenis pajak diganti (H1)", () => {
    cy.visitAs(PIC, `/dokumen/${docId}`);
    cy.contains(".ws-files button, [role=tab]", "Bukti 2").click();
    cy.contains("[role=tab]", "Pajak").click();
    cy.contains("label.toggle", "Hitung pajak otomatis").find("input").uncheck();
    cy.get("#tax-cut").clear().type("12345");
    cy.contains("button", "Terapkan pajak").click();
    cy.contains(".alert", "diterapkan");
    cy.get("#tax-code").select("Tanpa potongan").select(1);
    cy.contains(".warn-text", "nominal manual dihapus");
    cy.contains("label.toggle", "Hitung pajak otomatis").find("input").should("be.checked");
    cy.contains("button", "Terapkan pajak").click();
    cy.contains(".alert", "diterapkan");
    api("GET", `/documents/${docId}`).then((r) => {
      const tax = r.body.files[1].data.tax;
      expect(tax.calc).not.to.eq(false);
      expect(Number(tax.amount)).not.to.eq(12345);
    });
    // Kembalikan ke PPh 23 untuk skenario berikutnya
    api("PUT", `/documents/${docId}/files/2/tax`, { code: "PPH23" });
  });

  it("T23-03 Kembali dari dialog tidak mengajukan", () => {
    cy.visitAs(PIC, `/dokumen/${docId}`);
    cy.get("[data-tour=submit]").should("not.be.disabled").click();
    cy.get(".submit-review").should("be.visible");
    cy.get("#sr-purpose").should("have.value", "Pembayaran vendor Desember");
    cy.contains(".submit-review button", "Kembali").click();
    cy.get(".submit-review").should("not.exist");
    api("GET", `/documents/${docId}`).its("body.status").should("eq", "DRAFT");
  });

  it("T23-04 Biaya tanpa lampiran ditambahkan di dialog lalu diajukan", () => {
    cy.visitAs(PIC, `/dokumen/${docId}`);
    api("GET", `/documents/${docId}`).then((r) => {
      const before = Number(r.body.tax_summary.net);
      cy.get("[data-tour=submit]").click();
      cy.contains(".submit-review .chip-btn", "Biaya Admin Bank").click();
      cy.get(".submit-review [data-extra-amount]").type("25000");
      cy.get(".submit-review .extra-reason").type("Potongan bank saat transfer");
      cy.contains(".submit-sum dt", "Biaya tanpa lampiran (1)");
      cy.contains(".submit-sum dd.submit-total", new Intl.NumberFormat("id-ID").format(before + 25000));
      cy.contains(".submit-review button", "Ajukan sekarang").click();
      cy.contains(".alert", "Diajukan ke Finance Reviewer");
      api("GET", `/documents/${docId}`).then((after) => {
        expect(after.body.status).to.eq("READY_FOR_REVIEW");
        expect(Number(after.body.tax_summary.net)).to.eq(before + 25000);
        const extra = after.body.voucher_rows.find((x: { extra: boolean }) => x.extra);
        expect(extra.text).to.eq("Biaya Admin Bank");
        expect(extra.reason).to.eq("Potongan bank saat transfer");
      });
    });
  });
});
