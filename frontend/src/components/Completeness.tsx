import { AlertTriangle, ArrowRight, CheckCircle2, X } from "lucide-react";
import { FIELD_LABEL, rupiah } from "../format";
import type { DocFile, DocumentDetail } from "../types";

/** Tab bagian di layar pengisian (Tahap 20). */
export type FormTab = "data" | "pajak" | "tabel" | "lampiran" | "opsi" | "info";

/** Satu kekurangan. block = menahan pengajuan; warn = pengingat saja. `field`: id elemen kolom yang dituju. */
export interface Gap { pos: number | null; tab: FormTab; field?: string; text: string; level: "block" | "warn" }

const REIMBURSE = "Voucher Pengeluaran Reimburse";
const empty = (v: unknown) => v == null || String(v).trim() === "";

/** Kolom wajib (sama dengan backend verification.REQUIRED_FIELDS; reimburse hanya tanggal dan total). */
export const requiredFields = (doc: DocumentDetail): string[] =>
  doc.request_type === REIMBURSE ? ["invoice_date", "total"] : ["vendor_name", "invoice_no", "invoice_date", "total"];

/** Kekurangan satu bukti, dari data yang sudah disimpan. Dipakai tab bukti, titik merah tab bagian, garis merah
 *  kolom, tombol "N hal belum lengkap", dan daftar "Perbaiki". */
export function checkFile(doc: DocumentDetail, file: DocFile): Gap[] {
  const d = file.data;
  const pos = file.position;
  const gaps: Gap[] = [];
  for (const k of requiredFields(doc)) {
    if (empty(d?.[k as keyof typeof d])) gaps.push({ pos, tab: "data", field: `f-${k}`, text: `${FIELD_LABEL[k] ?? k} kosong`, level: "block" });
  }
  if (doc.extraction_mode === "TOTAL_ONLY") {
    if (empty(d?.description)) gaps.push({ pos, tab: "data", field: "f-description", text: "Uraian transaksi kosong", level: "block" });
  } else {
    const lines = d?.line_items ?? [];
    if (!lines.length) gaps.push({ pos, tab: "data", field: "grid-add", text: "Rincian barang/jasa belum ada", level: "block" });
    else if (lines.some((l) => empty(l.subtotal))) gaps.push({ pos, tab: "data", field: "grid-add", text: "Ada baris rincian tanpa subtotal", level: "block" });
    else if (!empty(d?.total)) {
      const sum = lines.reduce((s, l) => s + (Number(l.subtotal) || 0), 0);
      if (Math.abs(sum - Number(d!.total)) >= 0.005) {
        gaps.push({ pos, tab: "data", field: "grid-add", text: `Jumlah rincian ${rupiah(sum)} ≠ total ${rupiah(d!.total)}`, level: "block" });
      }
    }
  }
  if (!d?.tax) gaps.push({ pos, tab: "pajak", text: "Pajak belum dipilih", level: "block" });
  if (doc.include_account && d && !empty(d.account_no) && empty(d.account_name)) {
    gaps.push({ pos, tab: "data", field: "f-account_name", text: "Nama penerima rekening kosong", level: "warn" });
  }
  return gaps;
}

/** Kendala dokumen dari verifikasi sistem yang tidak terikat satu bukti (mis. bukan invoice, duplikat). */
const DOC_BLOCKING = new Set(["NOT_AN_INVOICE", "EXTRACTION_FAILED"]);
const DOC_WARN = new Set(["VENDOR_MISMATCH", "ACCOUNT_MISMATCH", "POSSIBLE_DUPLICATE", "RECEIPT_NOT_INVOICE", "NEEDS_MANUAL_REVIEW"]);

export function checkDoc(doc: DocumentDetail): Gap[] {
  const gaps = doc.files.flatMap((f) => checkFile(doc, f));
  for (const i of doc.issues) {
    if (DOC_BLOCKING.has(i.code)) gaps.push({ pos: null, tab: "info", text: i.message, level: "block" });
    else if (DOC_WARN.has(i.code)) gaps.push({ pos: null, tab: "info", text: i.message, level: "warn" });
  }
  return gaps;
}

/** Penanda tab bukti: ✓ lengkap, atau ● jumlah kekurangan wajib. */
export function FileMark({ gaps }: { gaps: Gap[] }) {
  const n = gaps.filter((g) => g.level === "block").length;
  return n
    ? <span className="file-mark todo" title={gaps.filter((g) => g.level === "block").map((g) => g.text).join(" · ")}>● {n} kurang</span>
    : <span className="file-mark done"><CheckCircle2 size={13} aria-hidden="true" /> lengkap</span>;
}

/** Daftar kekurangan: klik "Perbaiki" untuk lompat ke bukti, tab, dan kolomnya. Kendala wajib dipisah dari pengingat. */
export function GapList({ doc, gaps, onFix, onClose }: {
  doc: DocumentDetail; gaps: Gap[]; onFix: (g: Gap) => void; onClose: () => void;
}) {
  const blocking = gaps.filter((g) => g.level === "block");
  const warns = gaps.filter((g) => g.level === "warn");
  const ready = doc.files.filter((f) => !checkFile(doc, f).some((g) => g.level === "block")).length;
  const groups = [...new Set(blocking.map((g) => g.pos))];
  const title = (pos: number | null) => {
    if (pos == null) return "Pengajuan";
    const f = doc.files.find((x) => x.position === pos);
    return `Bukti ${pos}${f?.data?.vendor_name ? ` · ${f.data.vendor_name}` : ""}`;
  };
  return (
    <div className="gap-pop" role="dialog" aria-label="Belum lengkap">
      <div className="gap-head">
        <b>{blocking.length ? `Belum lengkap (${blocking.length})` : "Semua lengkap"}</b>
        <button type="button" className="btn ghost sm icon-btn" onClick={onClose} aria-label="Tutup"><X /></button>
      </div>
      <small className="muted">{blocking.length ? "Pengajuan bisa dikirim setelah semua bukti bertanda ✓." : "Siap diajukan untuk direview."}</small>
      {groups.map((pos) => (
        <div key={String(pos)} className="gap-group">
          <b>{title(pos)}</b>
          {blocking.filter((g) => g.pos === pos).map((g, i) => (
            <div key={i} className="gap-row">
              <span className="gap-dot" aria-hidden="true">●</span><span>{g.text}</span>
              <button type="button" className="link-btn" onClick={() => onFix(g)}>Perbaiki <ArrowRight size={12} /></button>
            </div>
          ))}
        </div>
      ))}
      {warns.length > 0 && (
        <div className="gap-group soft">
          <b>Pengingat (tidak menghalangi)</b>
          {warns.map((g, i) => (
            <div key={i} className="gap-row">
              <AlertTriangle size={13} aria-hidden="true" /><span>{g.pos ? `Bukti ${g.pos}: ` : ""}{g.text}</span>
              <button type="button" className="link-btn" onClick={() => onFix(g)}>Lihat <ArrowRight size={12} /></button>
            </div>
          ))}
        </div>
      )}
      <div className="gap-foot">
        <span className="muted">{ready} dari {doc.files.length} bukti siap</span>
        {blocking.length > 0 && <button type="button" className="btn sm" onClick={() => onFix(blocking[0])}>Ke kekurangan berikutnya</button>}
      </div>
    </div>
  );
}

/** Gulir dan fokus ke kolom yang kurang (setelah tab berganti), lalu sorot sebentar. */
export function focusField(id?: string) {
  if (!id) return;
  setTimeout(() => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.remove("sec-flash");
    void el.offsetWidth;
    el.classList.add("sec-flash");
    if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLButtonElement) el.focus({ preventScroll: true });
  }, 60);
}
