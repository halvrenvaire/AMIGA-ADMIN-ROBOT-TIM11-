import { useMemo, useState } from "react";
import { Send } from "lucide-react";
import { api } from "../api";
import { rupiah } from "../format";
import type { DocumentDetail } from "../types";
import { ExtraCosts, extraInvalid, extraRowsOf, extraTotal, type ExtraCost } from "./ExtraCosts";
import { Alert, Modal } from "./ui";
import { fromDoc, layoutOf } from "./VoucherRowsEditor";

type Notice = { kind: "ok" | "info" | "error" | "warn"; text: string } | null;

/** Dialog "Periksa sebelum diajukan" (Tahap 23): Peruntukan (kop voucher), biaya tanpa lampiran (mis. Biaya Admin
 *  Bank, tidak butuh file bukti), dan ringkasan total. Biaya disimpan sebagai baris tambahan tabel voucher (Tahap 21),
 *  jadi tab Tabel voucher, pratinjau, dan Reviewer melihat angka yang sama. */
export function SubmitReview({ doc, onClose, onSubmitted }: {
  doc: DocumentDetail; onClose: () => void; onSubmitted: (d: DocumentDetail, n?: Notice) => void;
}) {
  const rows = useMemo(() => fromDoc(doc.voucher_rows ?? []), [doc.voucher_rows]);
  const initial = useMemo<ExtraCost[]>(() => rows.filter((e) => e.extra).map((e) => ({
    id: e.id, extra: e.text, amount: e.amount, reason: e.reason ?? "" })), [rows]);
  const [extras, setExtras] = useState<ExtraCost[]>(initial);
  const [purpose, setPurpose] = useState(doc.purpose ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const s = doc.tax_summary;
  const savedExtra = Number(s?.extra_total) || 0;
  const newExtra = extraTotal(extras);
  const net = s?.net != null ? Number(s.net) - savedExtra + newExtra : null;
  const pengaju = doc.signers.find((x) => x.kind === "PENGAJU");
  const extrasChanged = JSON.stringify(extraRowsOf(extras)) !== JSON.stringify(extraRowsOf(initial));
  const purposeChanged = purpose.trim() !== (doc.purpose ?? "");

  /** Susunan tabel: baris tambahan lama diganti isian dialog di tempatnya; yang dihapus dibuang; yang baru di akhir. */
  function layout() {
    // Tabel belum pernah diatur: cukup kirim baris tambahan; baris bawaan tetap bawaan (dicetak lebih dulu)
    if (!doc.voucher_rows_custom) return extraRowsOf(extras);
    const byId = new Map(extras.map((x) => [x.id, x]));
    const kept = rows.flatMap((e) => (!e.extra ? [e] : byId.has(e.id)
      ? [{ ...e, text: byId.get(e.id)!.extra, amount: byId.get(e.id)!.amount, reason: byId.get(e.id)!.reason }] : []));
    const known = new Set(rows.map((e) => e.id));
    return [...layoutOf(kept), ...extraRowsOf(extras.filter((x) => !known.has(x.id)))];
  }

  async function go() {
    setBusy(true); setError(null);
    try {
      if (purposeChanged) await api.put<DocumentDetail>(`/documents/${doc.id}/options`, { purpose: purpose.trim() });
      if (extrasChanged) await api.put<DocumentDetail>(`/documents/${doc.id}/voucher-rows`, { rows: layout() });
      const next = await api.post<DocumentDetail>(`/documents/${doc.id}/submit`);
      onSubmitted(next, { kind: "ok", text: `Diajukan ke Finance Reviewer${next.assigned_reviewer ? ` (${next.assigned_reviewer})` : ""}.` });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const plus = Number(s?.added_total) || 0, minus = Number(s?.tax_total) || 0;
  return (
    <Modal title="Periksa sebelum diajukan" onClose={() => !busy && onClose()} wide>
      <div className="submit-review">
        {error && <Alert>{error}</Alert>}
        <div className="field">
          <label htmlFor="sr-purpose">Peruntukan <span className="muted">· dicetak di kop voucher</span></label>
          <input id="sr-purpose" className="input" value={purpose} maxLength={300} disabled={busy}
                 placeholder="mis. Pembayaran gaji, reimburse, dan operasional Desember 2026" onChange={(e) => setPurpose(e.target.value)} />
        </div>
        <div className="section-title">Biaya tanpa lampiran <span className="muted" style={{ textTransform: "none", letterSpacing: 0 }}>· mis. biaya admin bank; tidak perlu bukti, ikut total voucher</span></div>
        <ExtraCosts value={extras} onChange={setExtras} disabled={busy} />
        <dl className="meta submit-sum num">
          <dt>Jumlah bukti ({doc.files.length})</dt><dd>{rupiah(Number(s?.gross) || 0)}</dd>
          {minus > 0 && <><dt>Pajak dipotong</dt><dd>− {rupiah(minus)}</dd></>}
          {plus > 0 && <><dt>Pajak ditambahkan</dt><dd>+ {rupiah(plus)}</dd></>}
          {newExtra !== 0 && <><dt>Biaya tanpa lampiran ({extras.length})</dt><dd>{newExtra > 0 ? "+" : "−"} {rupiah(Math.abs(newExtra))}</dd></>}
          <dt className="submit-total">Total dibayar</dt><dd className="submit-total">{net == null ? "—" : rupiah(net)}</dd>
          <dt>Diajukan oleh</dt><dd>{pengaju ? `${pengaju.name}${pengaju.position ? ` · ${pengaju.position}` : ""}` : "—"}</dd>
        </dl>
        <div className="actions" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="btn" disabled={busy} onClick={onClose}>Kembali</button>
          <button type="button" className="btn primary" disabled={busy || extraInvalid(extras)} onClick={go} data-tour="submit-now"
                  title={extraInvalid(extras) ? "Isi uraian dan jumlah (bukan nol) setiap biaya, atau hapus barisnya" : undefined}>
            <Send /> {busy ? "Mengajukan…" : "Ajukan sekarang"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
