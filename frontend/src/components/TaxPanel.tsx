import { Fragment, useEffect, useMemo, useState } from "react";
import { Sparkles, Undo2, Wand2 } from "lucide-react";
import { api } from "../api";
import { plainNumber, rupiah } from "../format";
import type { DocumentDetail, FileData, LineSuggestion, TaxRate, TaxSummary } from "../types";
import { Alert, useApi } from "./ui";
import { HelpTip } from "./Tour";

type Notice = { kind: "ok" | "info" | "error" | "warn"; text: string } | null;
type DocFile = DocumentDetail["files"][number];

/** Baris rincian seperti di editor draf; pph diatur di panel pajak. PPN tidak dihitung terpisah (Tahap 20): PPN yang
 *  tercetak di bukti sudah termasuk di jumlah bukti. */
export interface TaxLine {
  description: string; subtotal: string;
  pph?: string | null;
}

export type TaxMethod = "deduct" | "add";

const pct = (v: string | number) => `${Number(v).toLocaleString("id-ID", { maximumFractionDigits: 3 })}%`;

interface Row { pph: string }

/** Cara hitung PPh (Tahap 20): dipotong dari jumlah bukti, atau ditambahkan (PPh ditanggung perusahaan). */
export const METHODS: { value: TaxMethod; label: string; formula: string; hint: string }[] = [
  { value: "deduct", label: "Pajak dipotong", formula: "Dibayar = jumlah bukti − Pajak", hint: "Umum untuk invoice vendor: perusahaan memotong dan menyetor pajaknya (mis. PPh 23)." },
  { value: "add", label: "Pajak ditambahkan", formula: "Dibayar = jumlah bukti + Pajak", hint: "Pajak ditanggung perusahaan (gross-up), vendor menerima utuh (mis. PPh 21)." },
];

/** Pilihan cara hitung PPh untuk seluruh voucher (Tahap 21): dipakai di form pengajuan dan di tab Pajak draf. */
export function MethodPicker({ value, onChange, disabled, compact }: {
  value: TaxMethod; onChange: (m: TaxMethod) => void; disabled?: boolean; compact?: boolean;
}) {
  return (
    <div className={`method-cards${compact ? " compact" : ""}`} role="radiogroup" aria-label="Cara hitung Pajak (semua bukti)">
      {METHODS.map((m) => (
        <button key={m.value} type="button" role="radio" aria-checked={value === m.value} disabled={disabled}
          className={`method-card${value === m.value ? " active" : ""}`} onClick={() => value !== m.value && onChange(m.value)}>
          <span className="method-title">{m.value === "add" ? "+" : "−"} {m.label}</span>
          <span className="method-formula">{m.formula}</span>
          {!compact && <small>{m.hint}</small>}
        </button>
      ))}
    </div>
  );
}

function initialRows(data: FileData | null | undefined, lines: TaxLine[], lineMode: boolean): Row[] {
  const suggestions = data?.line_suggestions ?? [];
  return lines.map((l, i) => {
    // Belum ada pilihan per baris: saran sistem (tanpa AI) menjadi pilihan awal, tetap perlu diterapkan PIC
    const pph = l.pph ?? (lineMode ? "" : suggestions[i]?.code ?? "");
    return { pph: pph === "NONE" ? "" : pph };
  });
}

/** Pajak per bukti: cara hitung PPh (dipotong/ditambahkan) dan jenis PPh (satu jenis untuk seluruh bukti, atau per
 *  baris). PIC memilih; sistem dan AI hanya menyarankan; tarif PPh sesuai NPWP vendor. PPh = tarif × DPP. */
export function TaxPanel({ doc, file, lines, total, disabled, onDirty, onChange, onNotice }: {
  doc: DocumentDetail; file: DocFile; lines: TaxLine[]; total: string; disabled: boolean;
  onDirty: (d: boolean) => void; onChange: (d: DocumentDetail, n?: Notice) => void; onNotice: (n: Notice) => void;
}) {
  const rates = useApi(() => api.get<TaxRate[]>("/tax-rates"), []);
  const current = file.data?.tax ?? null;
  const suggestion = file.data?.tax_suggestion ?? null;
  const suggestions = file.data?.line_suggestions ?? [];
  const known = file.data?.npwp_known;
  const currentMode = current?.mode ?? "invoice";
  // Belum dipilih: saran menjadi pilihan awal di formulir, tetapi baru berlaku setelah PIC menerapkannya
  const [mode, setMode] = useState<"invoice" | "line">(currentMode);
  // Tahap 21: cara hitung PPh berlaku untuk seluruh voucher (diatur di atas tab Pajak)
  const method: TaxMethod = doc.pph_method ?? current?.method ?? "deduct";
  const [code, setCode] = useState(current && currentMode === "invoice" ? current.code : suggestion?.code ?? "NONE");
  const [npwp, setNpwp] = useState(current?.npwp ?? known !== false);
  const [manual, setManual] = useState(current && currentMode === "invoice" ? !current.base_auto : false);
  const [base, setBase] = useState(current && currentMode === "invoice" && !current.base_auto ? plainNumber(current.base ?? null) : "");
  // Hitung pajak otomatis (bawaan). Dimatikan: DPP dan PPh diisi sendiri oleh PIC
  const [calc, setCalc] = useState(current?.calc !== false);
  const [cutAmount, setCutAmount] = useState(current?.calc === false ? plainNumber(current.amount ?? null) : "");
  // Pengaturan baris yang tersimpan di server (panel nonaktif selama data invoice belum disimpan, jadi barisnya sama)
  const saved = useMemo<TaxLine[]>(() => (file.data?.line_items ?? []).map((l) => ({
    description: l.description ?? "", subtotal: l.subtotal ?? "", pph: l.pph,
  })), [file.data]);
  const startRows = useMemo(() => initialRows(file.data, saved, currentMode === "line"), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [rows, setRows] = useState<Row[]>(startRows);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [bulkCode, setBulkCode] = useState("PPH23");
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [recalcNote, setRecalcNote] = useState(false);

  // Rincian di editor berubah jumlahnya (baris ditambah/dihapus): sesuaikan pengaturan baris
  useEffect(() => {
    if (rows.length !== lines.length) setRows(initialRows(file.data, lines.length === saved.length ? saved : lines, mode === "line"));
  }, [lines.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = (rates.data ?? []).filter((r) => r.is_active || r.code === code);
  const pphList = list.filter((r) => r.code !== "NONE");
  const rateOf = (c: string) => {
    const r = list.find((x) => x.code === c);
    return r ? Number(npwp ? r.rate_npwp : r.rate_no_npwp) : 0;
  };
  const dpp = (i: number) => Number(lines[i]?.subtotal) || 0;
  const idx = lines.map((_, i) => i);
  const dppTotal = idx.reduce((s, i) => s + dpp(i), 0);
  const gross = total === "" ? null : Number(total);
  // Satu jenis: DPP otomatis = jumlah rincian; tanpa rincian = total bukti
  const autoBase = dppTotal > 0 ? dppTotal : gross;
  const invoiceBase = manual || !calc ? (base === "" ? null : Number(base)) : autoBase;
  const invoiceCut = !calc ? (code === "NONE" ? 0 : Number(cutAmount) || 0)
    : invoiceBase && rateOf(code) ? Math.round((invoiceBase * rateOf(code)) / 100) : 0;
  // Per baris: PPh dikelompokkan per jenis
  const groups = useMemo(() => {
    const byCode = new Map<string, { code: string; lines: number[]; base: number }>();
    idx.forEach((i) => {
      const c = rows[i]?.pph;
      if (!c) return;
      const g = byCode.get(c) ?? { code: c, lines: [], base: 0 };
      g.lines.push(i); g.base += dpp(i);
      byCode.set(c, g);
    });
    return [...byCode.values()].map((g) => ({ ...g, rate: rateOf(g.code), amount: Math.round((g.base * rateOf(g.code)) / 100) }));
  }, [rows, lines, npwp, rates.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const cut = mode === "line" ? groups.reduce((s, g) => s + g.amount, 0) : invoiceCut;
  const paid = gross == null ? null : method === "add" ? gross + cut : gross - cut;
  const distinctSuggestions = new Set(idx.map((i) => suggestions[i]?.code ?? "NONE"));

  const body = () => ({
    mode, method, code: mode === "invoice" ? code : "NONE", npwp,
    base: mode === "invoice" && (manual || !calc) && base !== "" ? base : null,
    ...(!calc && { calc: false, amount: code !== "NONE" && cutAmount !== "" ? cutAmount : null }),
    lines: rows.map((r, i) => ({ index: i, pph: mode === "line" ? r.pph || null : undefined })),
  });
  const savedBody = useMemo(() => JSON.stringify(current ? bodyFrom(current, saved, startRows) : null), [current, saved, startRows]);
  const dirty = Boolean(current) && JSON.stringify(body()) !== savedBody;
  useEffect(() => { onDirty(dirty); }, [dirty]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onDirty(false), []); // eslint-disable-line react-hooks/exhaustive-deps

  function bodyFrom(t: NonNullable<typeof current>, ls: TaxLine[], rs: Row[]) {
    const m = t.mode ?? "invoice";
    return {
      mode: m, method: t.method ?? "deduct", code: m === "invoice" ? t.code : "NONE", npwp: t.npwp,
      base: m === "invoice" && !t.base_auto && t.base != null ? plainNumber(t.base) : null,
      ...(t.calc === false && { calc: false, amount: t.code !== "NONE" && t.amount != null ? plainNumber(t.amount) : null }),
      lines: rs.map((_, i) => ({ index: i, pph: m === "line" ? ls[i].pph || null : undefined })),
    };
  }

  function reset() {
    setMode(currentMode); setRows(startRows); setSelected(new Set());
    if (current) {
      setCode(currentMode === "invoice" ? current.code : "NONE"); setNpwp(current.npwp);
      setCalc(current.calc !== false);
      setCutAmount(current.calc === false ? plainNumber(current.amount ?? null) : "");
      setManual(currentMode === "invoice" ? !current.base_auto : false);
      setBase(currentMode === "invoice" && !current.base_auto ? plainNumber(current.base ?? null) : "");
    }
  }

  /** Tahap 23 (H1): nominal manual hanya berlaku untuk jenis dan NPWP yang sama. Bila salah satunya diganti, hitung
   *  otomatis dinyalakan lagi supaya pajaknya benar-benar berubah (dulu nominal lama terbawa). */
  function changeKind(nextCode: string, nextNpwp: boolean) {
    setCode(nextCode); setNpwp(nextNpwp);
    if (!calc && mode === "invoice" && (nextCode !== code || nextNpwp !== npwp)) {
      setCalc(true); setCutAmount(""); setManual(false); setBase(""); setRecalcNote(true);
    }
  }

  const toggle = (i: number) => setSelected((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  const allSelected = idx.length > 0 && idx.every((i) => selected.has(i));

  function applyBulk(c: string) {
    setRows((rs) => rs.map((r, i) => (selected.has(i) ? { ...r, pph: c } : r)));
    setSelected(new Set());
  }

  function fillFromSuggestions(list: (LineSuggestion | null)[]) {
    setRows((rs) => rs.map((r, i) => ({ ...r, pph: list[i]?.code && list[i]!.code !== "NONE" ? list[i]!.code : "" })));
  }

  async function askAi() {
    setAiBusy(true); setAiError(null);
    try {
      const next = await api.post<DocumentDetail>(`/documents/${doc.id}/files/${file.position}/tax/ai-suggest`);
      const fresh = next.files.find((f) => f.position === file.position)?.data?.line_suggestions ?? [];
      fillFromSuggestions(fresh);
      onChange(next, { kind: "info", text: "Rekomendasi AI sudah diisikan ke pilihan pajak per baris. Periksa, lalu klik \"Terapkan pajak\"." });
    } catch (e) {
      setAiError((e as Error).message);
    } finally {
      setAiBusy(false);
    }
  }

  async function apply() {
    setBusy(true);
    try {
      const next = await api.put<DocumentDetail>(`/documents/${doc.id}/files/${file.position}/tax`, body());
      onChange(next, { kind: "ok", text: `Pajak bukti ${file.position} diterapkan. Cek pratinjau voucher sebelum diajukan.` });
    } catch (e) {
      onNotice({ kind: "error", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  /** Tombol "Terapkan saran sistem" untuk bukti ini saja; cara hitung PPh mengikuti voucher. */
  async function applySuggestion() {
    setBusy(true);
    try {
      const taxOf = (d: DocumentDetail) => d.files.find((f) => f.position === file.position)?.data;
      const next = await api.post<DocumentDetail>(`/documents/${doc.id}/files/${file.position}/tax/apply-suggestion`);
      const data = taxOf(next);
      const t = data?.tax;
      if (t) {
        const ls: TaxLine[] = (data?.line_items ?? []).map((l) => ({ description: l.description ?? "", subtotal: l.subtotal ?? "", pph: l.pph }));
        setMode(t.mode ?? "invoice"); setCode(t.mode === "line" ? "NONE" : t.code); setNpwp(t.npwp);
        setCalc(t.calc !== false); setCutAmount("");
        setManual(!t.base_auto && t.mode !== "line"); setBase(!t.base_auto && t.base != null ? plainNumber(t.base) : "");
        setRows(initialRows(data, ls, t.mode === "line"));
      }
      const before = JSON.stringify(current ?? null), after = JSON.stringify(t ?? null);
      onChange(next, before === after
        ? { kind: "info", text: `Pajak bukti ${file.position} sudah sesuai saran sistem; tidak ada yang berubah.` }
        : { kind: "ok", text: `Saran sistem diterapkan ke bukti ${file.position}: ${t?.mode === "line" ? "Pajak per baris" : t?.name ?? "-"}`
            + `${t?.base_check ? ". DPP dari imbalan jasa yang dibaca AI, cocokkan dengan invoice" : ""}. Periksa sebelum diajukan.` });
    } catch (e) {
      onNotice({ kind: "error", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const off = disabled || busy;
  const codeName = (c: string) => list.find((r) => r.code === c)?.name ?? c;
  const sign = method === "add" ? "+" : "−";
  // Tahap 23: jenis pajak ikut ditampilkan di samping kata "Pajak" supaya PIC tidak lupa jenisnya
  const kindLabel = mode === "line" ? groups.map((g) => codeName(g.code)).join(", ") : code !== "NONE" ? codeName(code) : "";

  return (
    <div className="tax-panel">
      <div className="tax-head">
        <div className="section-title">Pajak bukti {file.position} <HelpTip guide="P3" step="jenis" label="pajak per bukti dan DPP" /></div>
        {(suggestion || suggestions.some(Boolean)) && (
          <button type="button" className="btn sm" disabled={off} onClick={applySuggestion}
            title="Pasang jenis pajak dan DPP sesuai saran sistem ke bukti ini. Cara hitung yang Anda pilih tetap.">
            <Wand2 /> Terapkan saran sistem
          </button>
        )}
      </div>
      {!current && (
        <Alert kind="warn">Pajak bukti {file.position} <b>belum dipilih</b>. Pilih jenis pajak (mis. PPh 23), lalu klik
          &quot;Terapkan pajak&quot; (termasuk bila tanpa pajak).</Alert>
      )}

      <p className="tax-hint method-line">
        Cara hitung Pajak (semua bukti): <b>{method === "add" ? "+ Pajak ditambahkan" : "− Pajak dipotong"}</b>
        <span className="muted"> · {METHODS.find((m) => m.value === method)?.formula}. Ubah di bagian atas tab Pajak.</span>
      </p>
      {current?.base_check && (
        <Alert kind="warn">DPP pajak {rupiah(Number(current.base))} diambil dari imbalan jasa yang dibaca AI dan belum pasti benar.
          Cocokkan dengan invoice (mis. Management Fee). Bila berbeda, ubah DPP lalu klik &quot;Terapkan pajak&quot;.</Alert>
      )}
      {current?.from_table && (
        <p className="tax-hint"><span className="chip warn">diubah dari tabel voucher</span> Nominal pajak diisi manual di tab Tabel voucher.</p>
      )}

      <div className="tax-sub">
        <b>Jenis pajak</b>
        <div className="seg" role="radiogroup" aria-label="Penerapan pajak">
          <button type="button" role="radio" aria-checked={mode === "invoice"} className={mode === "invoice" ? "active" : ""} disabled={off}
            onClick={() => setMode("invoice")}>Satu jenis untuk seluruh bukti</button>
          <button type="button" role="radio" aria-checked={mode === "line"} className={mode === "line" ? "active" : ""} disabled={off || !lines.length || !calc}
            title={!lines.length ? "Hanya untuk mode rincian barang/jasa" : !calc ? "Hanya saat pajak dihitung otomatis" : undefined}
            onClick={() => setMode("line")}>Berbeda per baris</button>
        </div>
        {mode === "invoice" && distinctSuggestions.size > 1 && (
          <p className="tax-hint tax-switch">
            Saran sistem berbeda antarbaris (mis. barang dan jasa). Pajak sebaiknya dipilih per baris.{" "}
            <button type="button" className="btn sm" disabled={off} onClick={() => setMode("line")}>Gunakan pajak per baris</button>
          </p>
        )}
        {mode === "invoice" && suggestion && (
          <p className="tax-hint">
            <span className="chip gray">{suggestion.source === "ai" ? "Saran AI" : "Saran sistem"}</span>{" "}
            <b>{suggestion.name}</b> · {suggestion.reason}. Keputusan tetap di Anda.
          </p>
        )}
        {mode === "invoice" && file.data?.service_fee_unverified && (
          <Alert kind="warn">Bukti ini memisahkan imbalan jasa dari penggantian biaya. AI membaca imbalan jasa{" "}
            {rupiah(Number(file.data.service_fee_unverified))}, tetapi angka itu belum pasti benar. &quot;Terapkan saran sistem&quot;
            memakainya sebagai DPP PPh 23 dengan tanda &quot;cek ke invoice&quot;; atau isi DPP manual dengan nilai imbalan jasa (mis. Management Fee).</Alert>
        )}
        {mode === "invoice" && file.data?.service_fee && (
          <p className="tax-hint">
            DPP PPh 23 = <b>imbalan jasa vendor</b> {rupiah(Number(file.data.service_fee))} (disalin AI, cocokkan dengan bukti),
            bukan total. Penggantian biaya yang diteruskan (gaji/Basic Fee, BPJS, lembur driver) tidak dikenai PPh 23.
          </p>
        )}

        <div className="grid-2">
          {mode === "invoice" && (
            <div className="field">
              <label htmlFor="tax-code">Jenis pajak</label>
              <select id="tax-code" className="input" value={code} disabled={off} onChange={(e) => changeKind(e.target.value, npwp)}>
                {list.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
              </select>
              {list.find((r) => r.code === code)?.description
                ? <small>{list.find((r) => r.code === code)!.description}</small>
                : <small className="muted">Contoh: PPh 23 (jasa badan), PPh 21 (orang pribadi), PPh 4(2) (sewa, konstruksi).</small>}
              {recalcNote && <small className="warn-text">Jenis pajak atau NPWP berubah: nominal manual dihapus, pajak dihitung ulang otomatis.</small>}
            </div>
          )}
          <div className="field">
            <label htmlFor="tax-npwp">NPWP vendor</label>
            <select id="tax-npwp" className="input" value={npwp ? "1" : "0"} disabled={off || (mode === "invoice" && code === "NONE")}
              onChange={(e) => changeKind(code, e.target.value === "1")}>
              <option value="1">Punya NPWP</option>
              <option value="0">Tidak punya NPWP</option>
            </select>
            <small>{known == null ? "Vendor belum terdaftar di data referensi; pastikan NPWP-nya."
              : known ? "Sesuai data referensi vendor (ada NPWP)." : "Data referensi vendor: tanpa NPWP."}</small>
          </div>
        </div>

        {mode === "invoice" && code !== "NONE" && (
          <>
            <label className="toggle">
              <input type="checkbox" checked={calc} disabled={off}
                onChange={(e) => {
                  setCalc(e.target.checked);
                  if (!e.target.checked) {
                    // Mulai dari hitungan sistem, lalu PIC menyesuaikan dengan angka di bukti
                    setBase(autoBase != null ? String(autoBase) : "");
                    setCutAmount(String(invoiceCut));
                  }
                }} />
              <span>Hitung pajak otomatis <span className="muted">· matikan bila ingin mengisi DPP dan nominal pajak sendiri sesuai bukti</span></span>
            </label>
            <div className="grid-2">
              <div className="field">
                <label htmlFor="tax-base">Dasar pengenaan pajak (DPP)</label>
                <input id="tax-base" className="input num" type="number" disabled={off || (calc && !manual)}
                  value={manual || !calc ? base : autoBase ?? ""} onChange={(e) => setBase(e.target.value)} />
                {calc && (
                  <label className="toggle" style={{ marginTop: 4 }}>
                    <input type="checkbox" checked={!manual} disabled={off}
                      onChange={(e) => { setManual(!e.target.checked); setBase(autoBase != null ? String(autoBase) : ""); }} />
                    <span>{idx.length ? "Otomatis dari jumlah rincian" : "Otomatis dari total bukti"}</span>
                  </label>
                )}
              </div>
              <div className="field">
                <label htmlFor="tax-cut">Nominal pajak</label>
                {calc ? (
                  <div className="tax-calc num">{pct(rateOf(code))} × {rupiah(invoiceBase)} = <b>{rupiah(invoiceCut)}</b></div>
                ) : (
                  <>
                    <input id="tax-cut" className="input num" type="number" min="0" disabled={off} value={cutAmount}
                      onChange={(e) => setCutAmount(e.target.value)} />
                    <small>Tarif acuan {pct(rateOf(code))}</small>
                  </>
                )}
                {list.find((r) => r.code === code)?.needs_confirmation && <small className="tax-warn">Tarif awal memakai aturan umum; perlu dikonfirmasi konsultan pajak.</small>}
              </div>
            </div>
          </>
        )}

        {mode === "line" && (
          <div className="tax-ai">
            <div>
              <b><Wand2 size={14} /> Saran sistem sudah diisikan</b>
              <small>Sistem menebak jenis pajak dari uraian tiap baris (tanpa AI). Butuh analisis lebih lanjut? Minta rekomendasi AI; hasilnya tetap perlu Anda periksa sebelum diterapkan.</small>
            </div>
            <div className="actions">
              <button type="button" className="btn sm" disabled={off} onClick={() => fillFromSuggestions(suggestions)}>Pakai saran sistem per baris</button>
              <button type="button" className="btn sm primary" disabled={off || aiBusy} onClick={askAi}>
                <Sparkles /> {aiBusy ? "AI sedang menganalisis…" : "Minta rekomendasi AI untuk pajak per baris"}
              </button>
            </div>
            {aiError && <Alert kind="warn">{aiError}</Alert>}
          </div>
        )}
      </div>

      {mode === "line" && lines.length > 0 && (
        <>
          <div className="tax-bulk">
            <label className="toggle">
              <input type="checkbox" checked={allSelected} disabled={off}
                onChange={() => setSelected(allSelected ? new Set() : new Set(idx))} />
              <span>Pilih semua</span>
            </label>
            <span className="muted">{selected.size} baris dipilih</span>
            <select className="input" style={{ width: "auto" }} aria-label="Jenis pajak untuk baris terpilih" value={bulkCode}
              disabled={off} onChange={(e) => setBulkCode(e.target.value)}>
              {pphList.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
            </select>
            <button type="button" className="btn sm" disabled={off || !selected.size} onClick={() => applyBulk(bulkCode)}>Terapkan ke baris terpilih</button>
            <button type="button" className="btn ghost sm" disabled={off || !selected.size} onClick={() => applyBulk("")}>Jadikan tanpa pajak</button>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table className="table compact tax-lines">
              <thead><tr><th aria-label="Pilih" /><th>#</th><th>Uraian</th><th className="right">DPP</th><th>Jenis pajak</th></tr></thead>
              <tbody>
                {lines.map((l, i) => {
                  const r = rows[i];
                  if (!r) return null;
                  const s = suggestions[i];
                  return (
                    <tr key={i} className={selected.has(i) ? "selected" : ""}>
                      <td><input type="checkbox" aria-label={`Pilih baris ${i + 1}`} checked={selected.has(i)} disabled={off} onChange={() => toggle(i)} /></td>
                      <td>{i + 1}</td>
                      <td>
                        <div className="tax-line-desc">{l.description || "-"}</div>
                        {s && (
                          <div className="tax-line-meta">
                            <span className={`chip ${s.source === "ai" ? "" : "gray"}`} title={s.reason}>
                              Saran {s.source === "ai" ? "AI" : "sistem"}: {s.code === "NONE" ? "tanpa pajak" : codeName(s.code)}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="right num nowrap">{rupiah(dpp(i))}</td>
                      <td>
                        <select className="input sm" aria-label={`Jenis pajak baris ${i + 1}`} value={r.pph} disabled={off}
                          onChange={(e) => setRows((rs) => rs.map((x, n) => (n === i ? { pph: e.target.value } : x)))}>
                          <option value="">Tanpa pajak</option>
                          {pphList.map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="tax-calc num">
            {groups.length === 0 ? <span className="muted">Belum ada baris yang dikenai pajak.</span> : groups.map((g) => (
              <div key={g.code}>{codeName(g.code)} {pct(g.rate)} × {rupiah(g.base)} ({g.lines.length} baris) = <b>{rupiah(g.amount)}</b></div>
            ))}
          </div>
        </>
      )}

      {gross != null && (
        <div className="tax-result num" aria-live="polite">
          <span>Jumlah bukti <b>{rupiah(gross)}</b></span>
          <span>{sign} Pajak{kindLabel ? ` (${kindLabel})` : ""} <b>{rupiah(cut)}</b></span>
          <span className="tax-result-paid">= Dibayar untuk bukti ini <b>{rupiah(paid)}</b></span>
        </div>
      )}

      {(dirty || !current) && (
        <div className="actions" style={{ justifyContent: "flex-end" }}>
          {dirty && current && <button className="btn" disabled={busy} onClick={reset}><Undo2 /> Batalkan</button>}
          <button className="btn primary" disabled={off || (mode === "invoice" && (manual || !calc) && base === "" && code !== "NONE")
            || (!calc && code !== "NONE" && cutAmount === "")}
            onClick={apply}>Terapkan pajak</button>
        </div>
      )}
    </div>
  );
}

/** Jumlah bukti, PPh per bukti (dipotong atau ditambahkan), dan nilai yang dibayarkan. */
export function TaxSummaryBox({ summary, multi }: { summary: TaxSummary; multi: boolean }) {
  if (!summary.lines.length) {
    return <p className="muted" style={{ margin: 0 }}>Tanpa pajak. Voucher membayar <b className="num">{rupiah(summary.net)}</b>.</p>;
  }
  return (
    <dl className="meta tax-summary">
      <dt>Jumlah bukti</dt><dd className="num">{rupiah(summary.gross)}</dd>
      {summary.lines.map((t, i) => (
        <Fragment key={i}>
          <dt>{t.method === "add" ? "Ditambah" : "Dipotong"} {t.name} {pct(t.rate)}{t.npwp ? "" : " (tanpa NPWP)"}{multi && t.invoice_no ? ` · ${t.invoice_no}` : ""}</dt>
          <dd className="num">{t.method === "add" ? "+" : "−"}{rupiah(t.amount)} <span className="muted">dari DPP {rupiah(t.base)}{t.detail ? ` · ${t.detail}` : ""}</span></dd>
        </Fragment>
      ))}
      <dt><b>Dibayarkan</b></dt><dd className="num"><b>{rupiah(summary.net)}</b></dd>
    </dl>
  );
}
