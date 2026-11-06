import { useState, type ReactNode } from "react";
import { Copy, GripVertical, RotateCw, Sparkles } from "lucide-react";
import { api } from "../api";
import type { AttachmentInfo, DocumentDetail } from "../types";
import { Alert, Loading, useApi } from "./ui";
import { HelpTip } from "./Tour";

const LAYOUTS = [1, 2, 4, 6, 8, 10] as const;
// Kolom x baris tiap tata letak (sama dengan backend voucher_attachments.GRIDS)
const GRIDS: Record<number, [number, number]> = { 1: [1, 1], 2: [1, 2], 4: [2, 2], 6: [3, 2], 8: [4, 2], 10: [2, 5] };

/** Gambar kecil tata letak: kotak-kotak di kertas A4. */
function LayoutIcon({ n }: { n: number }) {
  const [c, r] = GRIDS[n] ?? [1, 1];
  return (
    <span className="layout-icon" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${c}, 1fr)`, gridTemplateRows: `repeat(${r}, 1fr)` }}>
      {Array.from({ length: c * r }, (_, i) => <i key={i} />)}
    </span>
  );
}

/** "1,3-4" → [1,3,4]; kosong = semua halaman. */
function parsePages(text: string, max: number): number[] | null | "bad" {
  const t = text.trim();
  if (!t) return null;
  const out = new Set<number>();
  for (const part of t.split(",")) {
    const m = part.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
    if (!m) return "bad";
    const a = Number(m[1]), b = Number(m[2] ?? m[1]);
    if (a < 1 || b > max || a > b) return "bad";
    for (let i = a; i <= b; i++) out.add(i);
  }
  return [...out].sort((x, y) => x - y);
}
const pagesText = (p: number[] | null) => (p ? p.join(", ") : "");
/** [1,2,3,5] → "1–3, 5". */
function rangeLabel(ps: number[]) {
  const runs: number[][] = [];
  for (const p of [...ps].sort((a, b) => a - b)) {
    const last = runs[runs.length - 1];
    if (last && p === last[last.length - 1] + 1) last.push(p); else runs.push([p]);
  }
  return runs.map((r) => (r.length > 2 ? `${r[0]}–${r[r.length - 1]}` : r.join(", "))).join(", ");
}

/** Tab "Lampiran" (Tahap 20; Tahap 21: tata letak satu untuk seluruh voucher 1–10, halaman yang sama dilampirkan sekali,
 *  sorotan bukti aktif). Per bukti: tampil/sembunyi, halaman, putar, urutan. Pratinjau lembar A4 dari server. */
export function AttachmentsEditor({ doc, editable, simulate, activePos }: {
  doc: DocumentDetail; editable: boolean; simulate?: ReactNode; activePos?: number;
}) {
  const info = useApi(() => api.get<AttachmentInfo>(`/documents/${doc.id}/attachments`), [doc.id, doc.files.length, doc.updated_at]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pageDraft, setPageDraft] = useState<Record<number, string>>({});
  const [dragFrom, setDragFrom] = useState<number | null>(null);

  if (info.error && !info.data) return <Alert>{info.error}</Alert>;
  if (!info.data) return <Loading />;
  const { items, sheets, duplicates } = info.data;
  const off = !editable || busy;
  const [cols, rows] = GRIDS[info.data.per_page] ?? [1, 1];

  async function run(work: () => Promise<AttachmentInfo>) {
    setBusy(true); setError(null);
    try { info.setData(await work()); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  const put = (pos: number, body: Record<string, unknown>) =>
    run(() => api.put<AttachmentInfo>(`/documents/${doc.id}/files/${pos}/attachment`, body));
  const setGlobal = (body: { per_page?: number; dedupe?: boolean }) =>
    run(() => api.put<AttachmentInfo>(`/documents/${doc.id}/attachments/settings`, body));

  /** Urutan baru: setiap bukti diberi nomor urut sesuai posisi barunya. */
  function reorder(from: number, to: number) {
    if (from === to || to < 0 || to >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    void run(async () => {
      let last = info.data!;
      for (const [i, a] of next.entries()) {
        if (a.order !== i) last = await api.put<AttachmentInfo>(`/documents/${doc.id}/files/${a.position}/attachment`, { order: i });
      }
      return last;
    });
  }

  const cellLabel = (c: AttachmentInfo["sheets"][number][number]) =>
    `B${rangeLabel(c.positions)}${c.page_count > 1 ? ` h${c.page}` : ""}`;

  return (
    <div className="attach">
      <div className="attach-head">
        <b>Lampiran voucher · {items.filter((a) => a.show).length} bukti, {sheets.length} lembar</b>
      </div>
      {error && <Alert>{error}</Alert>}

      <section className="attach-global" aria-label="Tata letak lampiran">
        <div className="attach-global-row">
          <b>Tata letak <span className="muted">· semua bukti</span> <HelpTip guide={editable ? "P4" : "R2"} step="lampiran" label="lampiran voucher" /></b>
          <div className="layout-pick" role="radiogroup" aria-label="Bukti per lembar">
            {LAYOUTS.map((n) => (
              <button key={n} type="button" role="radio" aria-checked={info.data!.per_page === n} disabled={off}
                      className={`layout-opt${info.data!.per_page === n ? " active" : ""}${info.data!.recommended === n ? " rec" : ""}`}
                      onClick={() => setGlobal({ per_page: n === info.data!.recommended ? 0 : n })}>
                <LayoutIcon n={n} />
                <span>{n} / lembar</span>
                {info.data!.recommended === n && <small>disarankan</small>}
              </button>
            ))}
          </div>
          {editable && info.data.choice != null && info.data.choice !== info.data.recommended && (
            <button type="button" className="btn sm" disabled={off}
                    onClick={() => run(() => api.post<AttachmentInfo>(`/documents/${doc.id}/attachments/recommend`))}>
              <Sparkles /> Pakai saran sistem
            </button>
          )}
        </div>
        <small className="muted">Saran sistem · {info.data.reason}.
          {info.data.choice != null && info.data.choice !== info.data.recommended && <> Anda memilih {info.data.choice} per lembar.</>}</small>
        {(duplicates.length > 0 || !info.data.dedupe) && (
          <label className="toggle dedupe">
            <input type="checkbox" checked={info.data.dedupe} disabled={off} onChange={(e) => setGlobal({ dedupe: e.target.checked })} />
            <span><Copy size={13} aria-hidden="true" /> Lampirkan halaman yang sama satu kali saja
              {duplicates.length > 0
                ? <small className="muted"> · {duplicates.map((g) => `bukti ${rangeLabel(g)}`).join("; ")} memakai halaman yang sama</small>
                : <small className="muted"> · tidak ada halaman yang sama saat ini</small>}</span>
          </label>
        )}
      </section>

      <div className="attach-body">
        <ol className="attach-list">
          {items.map((a, i) => {
            const draft = pageDraft[a.position] ?? pagesText(a.pages);
            const parsed = parsePages(draft, a.page_count);
            const active = a.position === activePos;
            return (
              <li key={a.position} className={`attach-item${a.show ? "" : " hidden"}${active ? " active" : ""}`}
                  draggable={editable && !busy} onDragStart={() => setDragFrom(i)}
                  onDragOver={(e) => { if (dragFrom !== null) e.preventDefault(); }}
                  onDrop={(e) => { e.preventDefault(); if (dragFrom !== null) reorder(dragFrom, i); setDragFrom(null); }}>
                <div className="attach-row">
                  {editable && <GripVertical size={15} className="grip" aria-hidden="true" />}
                  <div className="attach-name">
                    <b>Bukti {a.position} · {a.name}{active && <span className="chip teal">bukti aktif</span>}</b>
                    <small className="muted">{a.page_count} halaman{!a.show && " · tidak dicetak di lampiran (tetap tersimpan di sistem)"}</small>
                  </div>
                  <label className="toggle">
                    <input type="checkbox" checked={a.show} disabled={off} onChange={(e) => put(a.position, { show: e.target.checked })} />
                    <span>Tampilkan</span>
                  </label>
                  {editable && (
                    <span className="actions">
                      <button type="button" className="link-btn" disabled={off || i === 0} onClick={() => reorder(i, i - 1)} aria-label={`Naikkan bukti ${a.position}`}>↑</button>
                      <button type="button" className="link-btn" disabled={off || i === items.length - 1} onClick={() => reorder(i, i + 1)} aria-label={`Turunkan bukti ${a.position}`}>↓</button>
                    </span>
                  )}
                </div>
                {a.show && (
                  <div className="attach-more">
                    {a.page_count > 1 && (
                      <div className="field inline">
                        <label htmlFor={`pg-${a.position}`}>Halaman</label>
                        <input id={`pg-${a.position}`} className={`input${parsed === "bad" ? " flag" : ""}`} placeholder={`Semua (1–${a.page_count})`}
                               value={draft} disabled={off} style={{ width: 140 }}
                               onChange={(e) => setPageDraft({ ...pageDraft, [a.position]: e.target.value })}
                               onBlur={() => {
                                 if (parsed === "bad" || JSON.stringify(parsed) === JSON.stringify(a.pages)) return;
                                 void put(a.position, { pages: parsed ?? [] });
                               }} />
                        {parsed === "bad" && <small className="error-text">Contoh: 1, 3-4 (1 sampai {a.page_count})</small>}
                      </div>
                    )}
                    <button type="button" className="btn sm" disabled={off} onClick={() => put(a.position, { rotate: (a.rotate + 90) % 360 })}>
                      <RotateCw /> Putar{a.rotate ? ` (${a.rotate}°)` : ""}
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ol>

        <aside className="attach-preview" aria-label="Pratinjau lembar lampiran">
          <b>Pratinjau lembar lampiran</b>
          <div className="sheets">
            {sheets.map((s, n) => (
              <figure key={n} className="sheet">
                <div className="sheet-paper" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)` }}>
                  {Array.from({ length: cols * rows }, (_, k) => {
                    const c = s[k];
                    const hit = c && activePos != null && c.positions.includes(activePos);
                    return <span key={k} className={`${c ? "used" : ""}${hit ? " active" : ""}`}>{c ? cellLabel(c) : ""}</span>;
                  })}
                </div>
                <figcaption>Hal. {n + 2} · {info.data!.per_page}/lembar</figcaption>
              </figure>
            ))}
          </div>
          <small className="muted">Voucher: 1 halaman + lampiran {sheets.length} lembar. B = bukti, h = halaman.
            {activePos != null && <> Kotak berwarna = bukti {activePos}.</>}</small>
          {simulate}
        </aside>
      </div>
    </div>
  );
}
