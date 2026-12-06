import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, GripVertical, Merge, Plus, RotateCcw, Save, Split, Trash2, Undo2 } from "lucide-react";
import { api } from "../api";
import { rupiah } from "../format";
import type { DocumentDetail, VoucherTableRow } from "../types";
import { askConfirm } from "./ConfirmDialog";
import { Alert } from "./ui";
import { HelpTip } from "./Tour";

type Notice = { kind: "ok" | "info" | "error" | "warn"; text: string } | null;
interface Part { key: string; text: string; amount: string | null; source: string }
/** Satu baris di editor: gabungan dari satu atau beberapa baris bawaan, baris keterangan, atau baris tambahan PIC.
 *  `amount`: jumlah yang diketik PIC (baris tambahan: bertanda, minus = potongan; baris bukti/PPh: jumlah baru). */
interface Entry {
  id: string; parts: Part[]; text: string; note: boolean; extra: boolean; cut: boolean; tax: boolean; amount: string;
  /** Tahap 23: catatan alasan biaya tanpa lampiran (baris tambahan), tanggal dan qty baris (baca saja). */
  reason?: string; day?: string | null; qty?: string | null;
}

let seq = 0;
const nextId = () => `e${++seq}`;
/** Pilihan cepat baris tambahan (U21.3); uraian dan jumlahnya tetap bisa diubah. */
export const QUICK_EXTRAS = ["Biaya Admin Bank", "Biaya Transfer", "Biaya Admin"];

const plain = (v: string | null | undefined) => (v == null || v === "" ? "" : String(Number(v)));

export function fromDoc(rows: VoucherTableRow[]): Entry[] {
  return rows.map((r) => ({
    id: nextId(), note: r.note, extra: Boolean(r.extra), cut: r.cut, tax: r.tax, text: r.text,
    reason: r.reason ?? "", day: r.day ?? null, qty: r.qty ?? null,
    amount: r.extra ? plain(r.amount == null ? null : String((r.cut ? -1 : 1) * Number(r.amount))) : "",
    parts: (r.parts ?? []).length ? r.parts! : r.extra || r.note ? [] : r.keys.map((k) => ({ key: k, text: r.text, amount: r.amount, source: r.source })),
  }));
}

/** Tahap 23: tanggal (dd-mm-yyyy) dan qty baris, sama dengan kolom di voucher. */
const dayText = (d?: string | null) => (d ? d.split("-").reverse().join("-") : "-");
const qtyText = (q: string) => String(Number(q)).replace(".", ",");

const baseAmount = (e: Entry) => e.parts.reduce((s, p) => s + (Number(p.amount) || 0), 0);
/** Jumlah baris: baris tambahan bertanda; baris lain positif (potongan PPh dikurangkan saat menjumlah). */
function amountOf(e: Entry): number | null {
  if (e.note) return null;
  if (e.extra) return e.amount.trim() === "" ? 0 : Number(e.amount);
  return e.amount.trim() !== "" && e.parts.length === 1 ? Number(e.amount) : baseAmount(e);
}
const signed = (e: Entry) => (e.extra ? amountOf(e) ?? 0 : (e.cut ? -1 : 1) * (amountOf(e) ?? 0));
const defaultText = (e: Entry) => (e.parts.length === 1 ? e.parts[0].text : e.parts.map((p) => p.text).join(" + "));
const amountChanged = (e: Entry) => !e.extra && !e.note && e.parts.length === 1 && e.amount.trim() !== ""
  && Math.abs(Number(e.amount) - baseAmount(e)) >= 0.005;

/** Susunan yang dikirim ke backend. Jumlah baris bukti/PPh hanya dikirim bila diubah PIC; backend menuliskannya ke data
 *  bukti dan pajaknya (tab Data dan Pajak ikut berubah). */
export function layoutOf(entries: Entry[]) {
  return entries.map((e) => e.note ? { note: e.text.trim() }
    : e.extra ? { extra: e.text.trim(), amount: e.amount.trim(), ...(e.reason?.trim() && { reason: e.reason.trim() }) }
    : {
      keys: e.parts.map((p) => p.key), text: e.parts.length > 1 || e.text.trim() !== e.parts[0].text ? e.text.trim() : null,
      ...(amountChanged(e) && { amount: e.amount.trim() }),
    });
}

/** Tab "Tabel voucher" (Tahap 20; Tahap 21): PIC mengubah semua uraian (termasuk PPh), jumlah baris bukti dan nominal PPh,
 *  urutan (geser atau ↑↓), menggabung/memisah baris, menambah baris keterangan dan baris tambahan bernilai plus/minus
 *  (mis. Biaya Admin). Baris dari bukti aktif disorot supaya mudah diperiksa per bukti. */
export function VoucherRowsEditor({ doc, editable, onChange, onDirty, activePos }: {
  doc: DocumentDetail; editable: boolean; onChange: (d: DocumentDetail, n?: Notice) => void; onDirty?: (d: boolean) => void;
  activePos?: number;
}) {
  const source = doc.voucher_rows ?? [];
  const sourceKey = JSON.stringify(source);
  const [entries, setEntries] = useState<Entry[]>(() => fromDoc(source));
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dragFrom = useRef<number | null>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  useEffect(() => { setEntries(fromDoc(source)); setSelected(new Set()); }, [sourceKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const savedLayout = useMemo(() => JSON.stringify(layoutOf(fromDoc(source))), [sourceKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const dirty = JSON.stringify(layoutOf(entries)) !== savedLayout;
  useEffect(() => { onDirty?.(dirty); }, [dirty]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onDirty?.(false), []); // eslint-disable-line react-hooks/exhaustive-deps

  // Sorotan bukti aktif (Tahap 21): baris pertama bukti itu digulir ke tampilan saat bukti berganti
  const isActive = (e: Entry) => activePos != null && e.parts.some((p) => p.key.startsWith(`f${activePos}:`));
  useEffect(() => {
    tableRef.current?.querySelector<HTMLElement>("tr.vrow-active")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [activePos]);

  const total = entries.reduce((s, e) => s + signed(e), 0);
  const paid = doc.tax_summary?.net != null ? Number(doc.tax_summary.net) : null;
  const picked = entries.filter((e) => selected.has(e.id));
  const canMerge = picked.length >= 2 && picked.every((e) => !e.note && !e.extra && !amountChanged(e) && e.cut === picked[0].cut);
  const emptyText = entries.some((e) => !e.text.trim());
  const badAmount = entries.some((e) => (e.extra && (e.amount.trim() === "" || !Number(e.amount)))
    || (!e.extra && e.amount.trim() !== "" && (Number.isNaN(Number(e.amount)) || Number(e.amount) < 0)));
  const fromTable = new Set(doc.files.filter((f) => f.data?.tax?.from_table || f.data?.tax?.groups?.some((g) => g.manual))
    .map((f) => f.position));

  const set = (id: string, patch: Partial<Entry>) => setEntries((es) => es.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  const move = (from: number, to: number) => setEntries((es) => {
    if (to < 0 || to >= es.length || from === to) return es;
    const next = [...es];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    return next;
  });
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  function addExtra(text = "") {
    const id = nextId();
    setEntries((es) => [...es, { id, parts: [], note: false, extra: true, cut: false, tax: false, text, amount: "" }]);
    setTimeout(() => document.querySelector<HTMLInputElement>(text ? `[data-amount="${id}"]` : `[data-text="${id}"]`)?.focus(), 30);
  }

  function merge() {
    if (!canMerge) return;
    const first = entries.findIndex((e) => selected.has(e.id));
    const parts = picked.flatMap((e) => e.parts);
    const merged: Entry = { id: nextId(), parts, note: false, extra: false, cut: picked[0].cut, tax: picked.some((e) => e.tax),
                            text: `${picked[0].text} (${picked.length} baris)`, amount: "" };
    setEntries((es) => {
      const rest = es.filter((e) => !selected.has(e.id));
      rest.splice(Math.min(first, rest.length), 0, merged);
      return rest;
    });
    setSelected(new Set());
  }

  function split(e: Entry) {
    setEntries((es) => {
      const i = es.findIndex((x) => x.id === e.id);
      const parts = e.parts.map((p) => ({ id: nextId(), parts: [p], note: false, extra: false, cut: e.cut,
                                          tax: e.tax && p.key.includes(":pph"), text: p.text, amount: "" }));
      return [...es.slice(0, i), ...parts, ...es.slice(i + 1)];
    });
  }

  async function save() {
    setBusy(true); setError(null);
    const changed = entries.filter(amountChanged).length;
    try {
      onChange(await api.put<DocumentDetail>(`/documents/${doc.id}/voucher-rows`, { rows: layoutOf(entries) }),
        { kind: "ok", text: `Tabel voucher disimpan.${changed ? ` ${changed} jumlah diperbarui juga di data/pajak buktinya.` : ""} Pratinjau voucher sudah memakai susunan baru.` });
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  async function reset() {
    if (!(await askConfirm({
      title: "Kembalikan tabel voucher ke bawaan?", danger: true, okLabel: "Kembalikan ke bawaan",
      body: <>Ubahan uraian, urutan, gabungan, baris keterangan, dan baris tambahan dibuang. Jumlah yang sudah tersimpan ke
        data/pajak bukti tetap; ubah di tab Data atau Pajak.</>,
    }))) return;
    setBusy(true); setError(null);
    try {
      onChange(await api.del<DocumentDetail>(`/documents/${doc.id}/voucher-rows`), { kind: "ok", text: "Tabel voucher kembali ke susunan bawaan." });
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  if (!source.length) {
    return <p className="muted">Tabel voucher muncul setelah data bukti terbaca atau diisi.</p>;
  }
  let no = 0;
  const off = !editable || busy;
  const posOf = (e: Entry) => [...new Set(e.parts.map((p) => Number(p.key.slice(1, p.key.indexOf(":")))))];

  return (
    <div className="vrows">
      <section className="vrows-main" aria-label="Baris voucher">
        <div className="vrows-head">
          <b>Baris yang dicetak di voucher <HelpTip guide={editable ? "P4" : "R2"} step="tabel" label="tabel voucher" /></b>
          {doc.voucher_rows_custom && <span className="chip">diatur PIC</span>}
          {activePos != null && <span className="chip teal">disorot: bukti {activePos}</span>}
          {editable && (
            <span className="actions">
              <button type="button" className="btn sm" disabled={off || !canMerge} onClick={merge}
                      title={picked.length < 2 ? "Centang dua baris atau lebih" : !canMerge ? "Potongan pajak, baris tambahan, dan baris yang jumlahnya diubah tidak bisa digabung" : undefined}>
                <Merge /> Gabungkan baris terpilih{picked.length ? ` (${picked.length})` : ""}
              </button>
              <button type="button" className="btn sm" disabled={off}
                      onClick={() => setEntries((es) => [...es, { id: nextId(), parts: [], note: true, extra: false, cut: false, tax: false, text: "", amount: "" }])}>
                <Plus /> Baris keterangan
              </button>
              <button type="button" className="btn sm" disabled={off || !doc.voucher_rows_custom} onClick={reset}><RotateCcw /> Kembalikan ke bawaan</button>
            </span>
          )}
        </div>
        {editable && (
          <div className="vrows-extra-bar">
            <button type="button" className="btn sm primary-soft" disabled={off} onClick={() => addExtra()}><Plus /> Baris biaya tambahan</button>
            <span className="muted">Pilihan cepat:</span>
            {QUICK_EXTRAS.map((t) => (
              <button key={t} type="button" className="chip-btn" disabled={off} onClick={() => addExtra(t)}>+ {t}</button>
            ))}
            <small className="muted">Jumlah minus = potongan lain.</small>
          </div>
        )}
        {error && <Alert>{error}</Alert>}
        <div className="vrows-table" ref={tableRef}>
          <table className="table compact">
            <thead>
              <tr>
                {editable && <th style={{ width: 30 }}><span className="sr-only">Pilih</span></th>}
                {editable && <th style={{ width: 54 }}><span className="sr-only">Urutan</span></th>}
                <th style={{ width: 34 }}>No</th><th style={{ width: 92 }}>Tanggal</th><th>Uraian{editable && " (bisa diubah)"}</th>
                <th className="right" style={{ width: 48 }}>Qty</th>
                <th className="right" style={{ width: 170 }}>Jumlah{editable && " (bisa diubah)"}</th><th style={{ width: 120 }}>Sumber</th>
                {editable && <th style={{ width: 40 }} />}
              </tr>
            </thead>
            <tbody>
              {entries.map((e, i) => {
                const amount = amountOf(e);
                const number = e.note ? null : ++no;
                const active = isActive(e);
                const lockedAmount = e.note || (!e.extra && e.parts.length !== 1);
                const tableEdit = e.tax && posOf(e).some((p) => fromTable.has(p));
                return (
                  <tr key={e.id} className={`${e.note ? "vrow-note" : ""}${e.tax ? " vrow-tax" : ""}${e.extra ? " vrow-extra" : ""}${active ? " vrow-active" : ""}${selected.has(e.id) ? " selected" : ""}`}
                      draggable={editable && !busy}
                      onDragStart={() => { dragFrom.current = i; }}
                      onDragOver={(ev) => { if (dragFrom.current !== null) ev.preventDefault(); }}
                      onDrop={(ev) => { ev.preventDefault(); if (dragFrom.current !== null) move(dragFrom.current, i); dragFrom.current = null; }}>
                    {editable && (
                      <td>{!e.note && !e.extra && <input type="checkbox" aria-label={`Pilih baris ${number}`} checked={selected.has(e.id)} disabled={off} onChange={() => toggle(e.id)} />}</td>
                    )}
                    {editable && (
                      <td className="nowrap vrow-move">
                        <GripVertical size={14} aria-hidden="true" className="grip" />
                        <button type="button" className="link-btn" disabled={off || i === 0} onClick={() => move(i, i - 1)} aria-label="Naikkan"><ArrowUp size={13} /></button>
                        <button type="button" className="link-btn" disabled={off || i === entries.length - 1} onClick={() => move(i, i + 1)} aria-label="Turunkan"><ArrowDown size={13} /></button>
                      </td>
                    )}
                    <td>{number ?? "—"}</td>
                    <td className="muted nowrap">{e.note ? "" : dayText(e.day)}</td>
                    <td>
                      {editable ? (
                        <input className={`input${e.note ? " note" : ""}${!e.text.trim() ? " flag" : ""}`} value={e.text} disabled={off} maxLength={300}
                               data-text={e.id}
                               placeholder={e.note ? "mis. Perjalanan dinas survei lokasi 3–4 Nov" : e.extra ? "mis. Biaya Admin" : defaultText(e)}
                               aria-label={e.note ? "Baris keterangan" : `Uraian baris ${number}`}
                               onChange={(ev) => set(e.id, { text: ev.target.value })} />
                      ) : (
                        <span className={e.tax ? "vrow-tax-text" : e.note ? "vrow-note-text" : ""}>{e.tax && "↳ "}{e.text}</span>
                      )}
                      {e.parts.length > 1 && (
                        <small className="muted vrow-parts">
                          Gabungan {e.parts.length} baris: {e.parts.map((p) => p.source).join(", ")}
                          {editable && <> · <button type="button" className="link-btn" disabled={off} onClick={() => split(e)}><Split size={12} /> Pisahkan</button></>}
                        </small>
                      )}
                      {e.extra && (
                        <small className="vrow-parts vrow-reason">
                          <span className="chip">tanpa lampiran</span>{" "}
                          {editable ? <input className="input sm" value={e.reason ?? ""} disabled={off} maxLength={300}
                                             aria-label={`Catatan untuk reviewer baris ${number}`} placeholder="Catatan untuk reviewer (opsional)"
                                             onChange={(ev) => set(e.id, { reason: ev.target.value })} />
                            : e.reason ? <span>Catatan: {e.reason}</span> : <span className="muted">tanpa catatan</span>}
                        </small>
                      )}
                      {editable && !e.note && !e.extra && e.parts.length === 1 && e.text.trim() !== e.parts[0].text && (
                        <small className="muted vrow-parts">Uraian diubah · <button type="button" className="link-btn" disabled={off}
                          onClick={() => set(e.id, { text: e.parts[0].text })}><Undo2 size={12} /> Kembalikan uraian bawaan</button></small>
                      )}
                    </td>
                    <td className="right num muted">{e.note ? "" : e.qty != null ? qtyText(e.qty) : "1"}</td>
                    <td className="right num nowrap">
                      {amount == null ? <span className="muted">tanpa jumlah</span>
                        : editable && !lockedAmount ? (
                          <span className="vrow-amount">
                            {e.cut && !e.extra && <span aria-hidden="true">(</span>}
                            <input className={`input num${amountChanged(e) ? " changed" : ""}${e.extra && !Number(e.amount) ? " flag" : ""}`} type="number" step="any"
                                   data-amount={e.id} disabled={off} aria-label={`Jumlah baris ${number}`}
                                   placeholder={e.extra ? "mis. 5000" : plain(String(baseAmount(e)))}
                                   value={e.extra || e.amount.trim() !== "" ? e.amount : plain(String(baseAmount(e)))}
                                   onChange={(ev) => set(e.id, { amount: ev.target.value })} />
                            {e.cut && !e.extra && <span aria-hidden="true">)</span>}
                          </span>
                        )
                        : <>{e.cut || (e.extra && (amount ?? 0) < 0) ? "(" : ""}{rupiah(Math.abs(amount))}{e.cut || (e.extra && (amount ?? 0) < 0) ? ")" : ""}</>}
                      {amountChanged(e) && (
                        <small className="muted vrow-parts">semula {rupiah(baseAmount(e))} · <button type="button" className="link-btn" disabled={off}
                          onClick={() => set(e.id, { amount: "" })}><Undo2 size={12} /> kembalikan</button></small>
                      )}
                      {editable && e.parts.length > 1 && <small className="muted vrow-parts">pisahkan untuk mengubah jumlah</small>}
                    </td>
                    <td className="muted">
                      {e.note ? "Keterangan" : e.extra ? <span className="chip warn">ditambahkan PIC</span>
                        : [...new Set(e.parts.map((p) => p.source))].join(", ")}
                      {tableEdit && <> <span className="chip warn">nominal diubah PIC</span></>}
                    </td>
                    {editable && (
                      <td>{(e.note || e.extra) && <button type="button" className="btn ghost sm icon-btn" disabled={off} aria-label={e.note ? "Hapus baris keterangan" : "Hapus baris tambahan"}
                                              onClick={() => setEntries((es) => es.filter((x) => x.id !== e.id))}><Trash2 /></button>}</td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="vrows-foot">
          {dirty ? <span className="warn-text">Total tabel {rupiah(total)}{paid != null && Math.abs(total - paid) >= 0.5 ? ` (tersimpan ${rupiah(paid)})` : ""} · belum disimpan</span>
            : paid == null ? <span className="muted">Total dibayar dihitung setelah pajak semua bukti dipilih.</span>
            : Math.abs(total - paid) < 0.5
              ? <span className="ok-text">✓ Total tabel {rupiah(total)} = total dibayar</span>
              : <span className="warn-text">Total tabel {rupiah(total)} ≠ total dibayar {rupiah(paid)}; simpan pajak dulu.</span>}
          <span className="muted">Jumlah baris bukti dan nominal pajak yang diubah di sini ikut tersimpan di tab Data dan Pajak bukti itu.</span>
        </div>
        {editable && dirty && (
          <div className="actions" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="btn" disabled={busy} onClick={() => { setEntries(fromDoc(source)); setSelected(new Set()); }}><Undo2 /> Batalkan</button>
            <button type="button" className="btn primary" disabled={busy || emptyText || badAmount} onClick={save}
                    title={emptyText ? "Isi semua uraian dan keterangan" : badAmount ? "Isi jumlah baris tambahan (bukan nol); jumlah baris bukti/pajak tidak boleh minus" : undefined}><Save /> Simpan tabel voucher</button>
          </div>
        )}
      </section>

      <aside className="vrows-preview" aria-label="Pratinjau tabel voucher">
        <b>Pratinjau langsung</b>
        <div className="paper">
          <b className="paper-title">VOUCHER PENGELUARAN</b>
          <table>
            <thead><tr><th>No</th><th>Uraian</th><th className="right">Jumlah</th></tr></thead>
            <tbody>
              {(() => {
                let n = 0;
                return entries.map((e) => {
                  const amount = amountOf(e);
                  const minus = e.cut || (e.extra && (amount ?? 0) < 0);
                  return (
                    <tr key={e.id} className={`${e.note ? "note" : ""}${isActive(e) ? " active" : ""}`}>
                      <td>{e.note ? "" : ++n}</td>
                      <td>{e.text || defaultText(e)}</td>
                      <td className="right num">{amount == null ? "" : `${minus ? "(" : ""}${rupiah(Math.abs(amount)).replace("Rp ", "")}${minus ? ")" : ""}`}</td>
                    </tr>
                  );
                });
              })()}
              <tr className="sum"><td /><td>Total dibayarkan</td><td className="right num">{rupiah(total).replace("Rp ", "")}</td></tr>
            </tbody>
          </table>
        </div>
        <small className="muted">Berubah saat mengetik. Simpan untuk memakai susunan ini di simulasi dan voucher resmi.</small>
      </aside>
    </div>
  );
}
