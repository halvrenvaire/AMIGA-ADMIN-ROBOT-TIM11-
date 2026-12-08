import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Ban, CheckCircle2, CloudOff, Download, Equal, ExternalLink, Eye, FileClock, FileText, ListOrdered, Maximize2, Minimize2, PenLine, Plus,
  Receipt, RotateCcw, Save, Scissors, Send, ShieldCheck, Trash2, Undo2, UploadCloud, UserPlus, Wand2, X,
} from "lucide-react";
import { api, ApiError } from "../api";
import { useAuth } from "../auth";
import { AiProcessingCard, AiResultCard, AiScanOverlay } from "../components/AiProcessing";
import { AccountCheckBox, ClassificationPanel } from "../components/DocumentPreview";
import { ReassignModal } from "../components/ReassignModal";
import { SignatureImage, SignatureModal } from "../components/Signature";
import { SignerPicker } from "../components/SignerPicker";
import { LockedProfileView, SourceToggle, type SubmitterSource } from "../components/SubmitterProfile";
import { Anchor, SectionNav, jumpTo, type NavSection } from "../components/SectionNav";
import { MethodPicker, TaxPanel, TaxSummaryBox } from "../components/TaxPanel";
import { AttachmentsEditor } from "../components/AttachmentsEditor";
import { askConfirm } from "../components/ConfirmDialog";
import { checkDoc, FileMark, focusField, GapList, requiredFields, type FormTab, type Gap } from "../components/Completeness";
import {
  FloatingPreview, PreviewModeSwitch, ProofViewer, proofChannel, proofPath, readPref, writePref, type PreviewMode, type ProofMessage,
} from "../components/FloatingPreview";
import { VoucherRowsEditor } from "../components/VoucherRowsEditor";
import { SubmitReview } from "../components/SubmitReview";
import { VendorModal, VerifyVendorModal } from "../components/VendorForm";
import { Alert, Loading, Modal, PdfFrame, StatusBadge, useApi } from "../components/ui";
import { FIELD_LABEL, ISSUE_LABEL, lineSubtotal, plainNumber, rupiah, tanggal, waktu } from "../format";
import type { DocFile, DocumentDetail, ExtractionMode, Extraction, FileData, Issue, Payee, Signatory, TaxMethod, Vendor } from "../types";
import { ACCEPT, MODE_INFO } from "./Upload";
import { HelpTip } from "../components/Tour";

type DocumentFile = DocumentDetail["files"][number];

const HEADER_FIELDS = ["vendor_name", "invoice_no", "invoice_date", "total"] as const;
const PAYMENT_FIELDS = ["bank_name", "account_no", "account_name"] as const;
const ALL_FIELDS = [...HEADER_FIELDS, ...PAYMENT_FIELDS];
type Field = (typeof ALL_FIELDS)[number];
type Fields = Record<Field, string>;
interface Line {
  description: string; qty: string; unit_price: string; subtotal: string;
  // Pengaturan pajak baris dari panel pajak; ikut dikirim ulang saat data disimpan
  pph?: string | null;
}

const PREVIEW_KEY = "amiga_preview_mode";
const FOCUS_KEY = "amiga_focus_mode";

const toLines = (ex: Extraction | null): Line[] =>
  (ex?.line_items ?? []).map((l) => ({
    description: l.description ?? "", qty: plainNumber(l.qty), unit_price: plainNumber(l.unit_price), subtotal: plainNumber(l.subtotal),
  }));

/** Kendala yang harus dibereskan PIC sebelum draf boleh diajukan (sama dengan BLOCKING di backend). */
const BLOCKING = new Set(["MISSING_EVIDENCE", "CALCULATION_DISCREPANCY", "NOT_AN_INVOICE", "EXTRACTION_FAILED"]);
/** Peringatan lunak (WARNINGS di backend): pengingat untuk dicek, tidak menahan pengajuan maupun persetujuan. */
const SOFT = new Set(["VENDOR_MISMATCH", "ACCOUNT_MISMATCH"]);
const isTotalOnly = (d: DocumentDetail) => d.extraction_mode === "TOTAL_ONLY";
/** Uraian bawaan satu invoice: "Invoice {nomor} - {vendor} - {uraian spesifik}" (sama dengan backend). */
const defaultDescription = (d: FileData | null | undefined) => {
  const inv = `Invoice ${d?.invoice_no?.trim() || "-"}`;
  const vendor = d?.vendor_name?.trim() || "vendor";
  const extra = d?.service_description?.trim();
  return extra ? `${inv} - ${vendor} - ${extra}` : `${inv} - ${vendor}`;
};

/** Subtotal yang berlaku: qty × harga bila keduanya terisi (dihitung sistem), selain itu isian manual. */
const effectiveSubtotal = (l: Line) => lineSubtotal(l.qty, l.unit_price) ?? l.subtotal;

const flagged = (issues: Issue[]) => new Set(issues.map((i) => i.field).filter(Boolean) as string[]);
const inputType = (k: Field) => (k === "invoice_date" ? "date" : k === "total" ? "number" : "text");

/** Layar 03 — Peninjauan & Verifikasi, sekaligus status dan perbaikan untuk PIC (Layar 02).
 *  Tahap 20: pengisian ala Accurate (tab bukti + tab bagian, footer total lengket, layar penuh, pratinjau bukti
 *  berdampingan/pop up/jendela terpisah, pintasan keyboard). Reviewer memakai kerangka yang sama, baca saja. */
export function DocumentPage() {
  const { id = "" } = useParams();
  const { has } = useAuth();
  const doc = useApi(() => api.get<DocumentDetail>(`/documents/${id}`), [id]);
  const [notice, setNotice] = useState<{ kind: "ok" | "info" | "error" | "warn"; text: string } | null>(null);
  const [reassign, setReassign] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  // Invoice yang sedang diedit PIC (posisi file, mulai 1)
  const [pos, setPos] = useState(1);
  const d = doc.data;
  // Ringkasan hasil AI dianimasikan bila prosesnya selesai saat halaman ini terbuka
  const sawProcessing = useRef(false);
  // Jumlah bukti sebelum PIC menekan "Pisahkan otomatis (AI)"; dipakai untuk memberi tahu hasilnya setelah AI selesai
  const splitBefore = useRef<number | null>(null);
  const [fresh, setFresh] = useState(false);
  const [resultClosed, setResultClosed] = useState(false);

  // --- Kerangka pengisian (Tahap 20) ---
  const [tab, setTab] = useState<FormTab>("data");
  const [preview, setPreviewState] = useState<PreviewMode>(() => readPref<PreviewMode>(PREVIEW_KEY, "dock"));
  const [minimized, setMinimized] = useState(false);
  const [focus, setFocus] = useState(() => readPref<boolean>(FOCUS_KEY, false));
  const lastShown = useRef<PreviewMode>(preview === "hidden" ? "dock" : preview);
  const dirtyRef = useRef(false);
  const saveRef = useRef<(() => void) | null>(null);
  const channel = useRef<BroadcastChannel | null>(null);
  const live = useRef({ pos: 1, files: 1, preview, minimized, focus });
  live.current = { pos: Math.min(pos, Math.max(d?.files.length ?? 1, 1)), files: Math.max(d?.files.length ?? 1, 1), preview, minimized, focus };

  const choosePos = async (p: number) => {
    const next = Math.min(Math.max(p, 1), live.current.files);
    if (next === live.current.pos) return;
    if (dirtyRef.current && !(await askConfirm({
      title: "Perubahan belum disimpan", danger: true, okLabel: `Pindah ke bukti ${next}`, cancelLabel: "Tetap di sini",
      body: <>Perubahan pada bukti {live.current.pos} belum disimpan dan akan hilang bila Anda pindah. Simpan dulu dengan
        <b> Ctrl+S</b>, atau pindah tanpa menyimpan.</>,
    }))) return;
    setPos(next);
  };
  const setPreview = (m: PreviewMode) => {
    if (m === "window") {
      const win = window.open(`/dokumen/${id}/bukti?pos=${live.current.pos}`, `amiga-bukti-${id}`, "popup,width=900,height=1000");
      if (!win) { setNotice({ kind: "warn", text: "Browser memblokir jendela baru. Izinkan pop up untuk situs ini, lalu coba lagi." }); return; }
    }
    if (m !== "hidden") lastShown.current = m;
    setMinimized(false);
    setPreviewState(m);
    writePref(PREVIEW_KEY, m === "window" ? "float" : m);  // jendela terpisah tidak dibuka otomatis saat halaman dimuat ulang
  };
  const togglePreview = () => {
    const { preview: p, minimized: min } = live.current;
    if (p === "float" && min) setMinimized(false);
    else if (p === "hidden") setPreview(lastShown.current === "window" ? "float" : lastShown.current);
    else setPreview("hidden");
  };

  useEffect(() => {
    document.body.classList.toggle("focus-mode", focus);
    writePref(FOCUS_KEY, focus);
    return () => document.body.classList.remove("focus-mode");
  }, [focus]);

  // Jendela bukti terpisah: bukti aktif disinkronkan dua arah
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel(proofChannel(id));
    channel.current = ch;
    ch.onmessage = (e: MessageEvent<ProofMessage>) => {
      const m = e.data;
      if (m.type === "hello") ch.postMessage({ type: "pos", pos: live.current.pos } satisfies ProofMessage);
      if (m.type === "pos") choosePos(m.pos);
      if (m.type === "closed" && live.current.preview === "window") setPreview(m.back ? "float" : "hidden");
    };
    const bye = () => ch.postMessage({ type: "bye" } satisfies ProofMessage);
    window.addEventListener("beforeunload", bye);
    return () => { bye(); window.removeEventListener("beforeunload", bye); ch.close(); channel.current = null; };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { channel.current?.postMessage({ type: "pos", pos: live.current.pos } satisfies ProofMessage); }, [pos, d?.files.length]);

  // Pintasan (U3): Ctrl+S simpan, Alt+←/→ pindah bukti, F2 pratinjau, Esc keluar layar penuh
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        if (saveRef.current) { e.preventDefault(); saveRef.current(); }
        return;
      }
      if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        e.preventDefault();
        choosePos(live.current.pos + (e.key === "ArrowLeft" ? -1 : 1));
        return;
      }
      if (e.key === "F2") { e.preventDefault(); togglePreview(); return; }
      if (e.key === "Escape" && live.current.focus && !document.querySelector(".modal")) setFocus(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!d) return;
    const busy = d.status === "QUEUED" || d.status === "PROCESSING";
    if (busy) { sawProcessing.current = true; setResultClosed(false); }
    else if (sawProcessing.current) {
      sawProcessing.current = false;
      setFresh(true);
      const before = splitBefore.current;
      splitBefore.current = null;
      if (before !== null) {
        setNotice(d.files.length > before
          ? { kind: "ok", text: `Bukti dipisah menjadi ${d.files.length - before + 1} invoice. Periksa data dan pilih pajak tiap invoice.` }
          : { kind: "info", text: "AI tidak menemukan lebih dari satu invoice pada bukti ini, jadi bukti tetap utuh." });
      }
    }
  }, [d?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ekstraksi dan verifikasi berjalan di background: muat ulang sampai selesai
  useEffect(() => {
    if (!d || (d.status !== "QUEUED" && d.status !== "PROCESSING")) return;
    const timer = setTimeout(doc.reload, 1500);
    return () => clearTimeout(timer);
  }, [d]); // eslint-disable-line react-hooks/exhaustive-deps

  if (doc.error && !d) return <Alert>{doc.error}</Alert>;
  if (!d) return <Loading />;

  const processing = d.status === "QUEUED" || d.status === "PROCESSING";
  const codes = new Set(d.issues.map((i) => i.code));
  const isReviewer = has("FINANCE_REVIEWER");
  const isPic = has("PIC_KLIEN", "INTAKE_SUPPORT");
  const canReview = isReviewer && d.status === "READY_FOR_REVIEW" && Boolean(d.extraction);
  // Draf dan dokumen berkendala diedit PIC per invoice; Finance Reviewer tidak mengedit (feedback owner)
  const canEdit = isPic && (d.status === "DRAFT" || d.status === "EXCEPTION") && d.files.length > 0;
  const canReprocess = (isReviewer || isPic) && d.status === "EXCEPTION" && codes.has("EXTRACTION_FAILED");
  // AI tidak membaca sebagian/semua bukti (dimatikan atau bermasalah): PIC mengisi manual, atau mencoba AI lagi
  const manual = d.ai_manual ?? null;
  const allManual = Boolean(manual) && manual!.files.length >= Math.max(d.files.length, 1);
  const canRetryAi = isPic && Boolean(manual) && d.ai_enabled !== false && (d.status === "DRAFT" || d.status === "EXCEPTION");
  const canDismissDup = isReviewer && d.status === "READY_FOR_REVIEW" && codes.has("POSSIBLE_DUPLICATE");
  const filePos = Math.min(pos, Math.max(d.files.length, 1));
  const hasVoucher = d.status === "AMIGA_REVIEWED" || d.status === "SENT_TO_CLIENT";
  // Pengaju boleh membatalkan selama voucher belum terbit (setelah AI selesai membaca)
  const canCancel = isPic && (d.status === "DRAFT" || d.status === "EXCEPTION" || d.status === "READY_FOR_REVIEW");
  // Kerangka pengisian bertab dipakai bila ada data untuk diisi atau dibaca; selama AI membaca tetap tampilan lama
  const workspace = !processing && d.files.length > 0 && (canEdit || Boolean(d.extraction));

  const shownIssues = displayIssues(d);
  const showAiResult = !processing && !resultClosed && Boolean(d.extraction) && !allManual
    && (fresh || d.status === "DRAFT" || d.status === "READY_FOR_REVIEW" || d.status === "EXCEPTION");
  const showClassification = Boolean(d.classification) && !(d.classification!.doc_class === "INVOICE" && !d.classification!.decision);
  const sections = navSections(d, { filePos, canEdit, canReview, showAiResult, showClassification, manual: Boolean(manual) && !processing });
  // Kendala di kartu hasil AI bisa diklik: langsung ke bagian yang perlu diperbaiki
  const jumpToIssue = (code: string) => {
    const target = issueSection(d, code, canEdit);
    if (workspace) {
      const toData = target === "data" || target === "rincian" || target === "pembayaran";
      setTab(toData ? "data" : "info");
      setTimeout(() => jumpTo(target), 60);
      return;
    }
    if (sections.some((x) => x.id === target)) jumpTo(target);
  };

  const update = (next: DocumentDetail, message?: typeof notice) => {
    doc.setData(next);
    setNotice(message ?? null);
  };

  async function reprocess() {
    if (manual && !(await askConfirm({
      title: "Baca ulang dengan AI?", okLabel: "Baca ulang",
      body: <>AI akan membaca ulang {manual.files.length > 1 ? `${manual.files.length} bukti` : "bukti"} yang belum terbaca.
        Isian manual Anda pada bukti itu akan diganti hasil baca AI.</>,
    }))) return;
    try {
      update(await api.post<DocumentDetail>(`/documents/${id}/reprocess`), { kind: "info", text: "Dokumen diproses ulang oleh AI." });
    } catch (e) { setNotice({ kind: "error", text: (e as Error).message }); }
  }

  const infoCard = (
    <Anchor id="info">
    <section className="card panel">
      <dl className="meta">
        <dt>Pengunggah</dt><dd>{d.uploaded_by}{d.on_behalf_of && <> · atas nama {d.on_behalf_of}</>}</dd>
        {d.files.length > 1 && (
          <><dt>File invoice</dt>
            <dd><ol className="plain-list">{d.files.map((f) => (
              <li key={f.position}>{f.original_filename} <span className="muted">· {f.page_count} hal.</span>
                {f.source_format && <> <span className="muted">· dari foto</span> <OriginalLink docId={d.id} position={f.position} /></>}</li>
            ))}</ol></dd></>
        )}
        <dt>Tanggal pengajuan</dt><dd>{tanggal(d.submitted_date)}</dd>
        {d.due_date && <><dt>Tenggat</dt><dd>{tanggal(d.due_date)}</dd></>}
        <dt>Mode AI</dt><dd>{MODE_INFO[d.extraction_mode ?? "ITEMIZED"].title}
          {d.include_account && <> <span className="chip gray">rekening dicantumkan</span></>}</dd>
        <dt>Finance Reviewer</dt><dd>{d.assigned_reviewer ?? "-"}</dd>
        <dt>Vendor</dt>
        <dd>{d.vendor_name ?? "-"} {d.vendor
          ? <span className="chip ok">terdaftar di data referensi</span>
          : d.vendor_name && <span className="chip gray">belum terdaftar</span>}</dd>
        {allManual
          ? <><dt>Data invoice</dt><dd>Diisi manual oleh PIC <span className="chip warn">AI tidak membaca</span></dd></>
          : d.extraction?.duration_ms != null && <><dt>Dibaca AI</dt><dd>{(d.extraction.duration_ms / 1000).toFixed(1)} detik · {waktu(d.extraction.extracted_at)}</dd></>}
        {d.voucher && <><dt>Voucher</dt><dd className="mono">{d.voucher.voucher_no}</dd></>}
      </dl>
    </section>
    </Anchor>
  );

  const statusCards = (
    <>
      {manual && !processing && (
        <Anchor id="manual">
          <ManualEntryCard doc={d} canEdit={canEdit} canRetry={canRetryAi} onRetry={reprocess}
                           onStart={workspace ? () => { setTab("data"); setTimeout(() => jumpTo("data"), 60); } : undefined} />
        </Anchor>
      )}
      {processing && <AiProcessingCard doc={d} />}
      {showAiResult && (
        <Anchor id="ai"><AiResultCard doc={d} onClose={() => setResultClosed(true)} onJump={jumpToIssue} /></Anchor>
      )}
      {showClassification && (
        <Anchor id="klasifikasi">
          <ClassificationPanel doc={d} canDecide={isReviewer && d.status === "READY_FOR_REVIEW"}
                               onDecided={(n, text) => update(n, { kind: "ok", text })} />
        </Anchor>
      )}
      {d.issues.length > 0 && (
        <Anchor id="kendala">
        <section className="card panel">
          <div className="section-title">Kendala ({shownIssues.length})</div>
          <div className="issues">
            {shownIssues.map((i, n) => (
              <div className={`issue${SOFT.has(i.code) ? " soft" : ""}`} key={n}>
                <b>{SOFT.has(i.code) && "Pengingat · "}{ISSUE_LABEL[i.code]} {i.field && <>· {FIELD_LABEL[i.field] ?? i.field}</>}</b>
                <span>{i.message}</span>
                <code>{i.code}</code>
              </div>
            ))}
          </div>
          {(canReprocess || canDismissDup) && (
            <div className="actions">
              {canReprocess && <button className="btn primary" onClick={reprocess}><RotateCcw /> Proses ulang</button>}
              {canDismissDup && <DismissDuplicate id={id} onDone={(n) => update(n, { kind: "ok", text: "Ditandai bukan duplikat." })} />}
            </div>
          )}
        </section>
        </Anchor>
      )}
    </>
  );

  const signers = (
    <Anchor id="penanda">
      <SignersPanel doc={d} onChange={(n) => update(n, { kind: "ok", text: "Penanda tangan voucher diperbarui." })} />
    </Anchor>
  );

  const alerts = (
    <>
      {notice && <Alert kind={notice.kind}>{notice.text}</Alert>}
      {d.invoice_limit && (
        <Alert kind="warn">
          Satu voucher paling banyak <b>{d.invoice_limit.limit} invoice</b>. AI menemukan lebih banyak di{" "}
          {d.invoice_limit.files.map((f) => `${f.file} (${f.skipped} invoice tidak dipisah)`).join(", ")}; halamannya ikut bukti
          terakhir dari file itu. Ajukan sisanya di pengajuan terpisah.
        </Alert>
      )}
      {d.cancellation && (
        <Alert kind="warn">
          Pengajuan ini <b>dibatalkan</b> oleh {d.cancellation.by} pada {waktu(d.cancellation.at)}. Alasan: {d.cancellation.reason}
        </Alert>
      )}
    </>
  );

  const modals = (
    <>
      {cancelling && (
        <ReasonModal title="Batalkan pengajuan" label="Alasan pembatalan (wajib, tercatat di jejak audit)"
                     placeholder="mis. Salah unggah: file ini struk belanja, bukan invoice vendor." submitLabel="Batalkan pengajuan"
                     onClose={() => setCancelling(false)}
                     onSubmit={async (reason) => {
                       const next = await api.post<DocumentDetail>(`/documents/${id}/cancel`, { reason });
                       setCancelling(false);
                       update(next, { kind: "ok", text: "Pengajuan dibatalkan. Data dan riwayatnya tetap tersimpan; invoice yang benar bisa diajukan ulang." });
                     }} />
      )}
      <VendorOptions clientId={d.client.id} />
      {reassign && (
        <ReassignModal doc={d} onClose={() => setReassign(false)}
                       onDone={() => { setReassign(false); doc.reload(); setNotice({ kind: "ok", text: "Reviewer dialihkan." }); }} />
      )}
    </>
  );

  const headActions = (
    <div className="actions">
      {workspace && (
        <button className="btn" data-tour="fullscreen" onClick={() => setFocus(!focus)} title={focus ? "Keluar layar penuh (Esc)" : "Form memenuhi layar; sidebar dan topbar disembunyikan"}>
          {focus ? <><Minimize2 /> Keluar layar penuh</> : <><Maximize2 /> Layar penuh</>}
        </button>
      )}
      {has("SERVICE_LEAD") && d.status === "READY_FOR_REVIEW" && <button className="btn" onClick={() => setReassign(true)}>Alihkan reviewer</button>}
      {canCancel && <button className="btn danger" onClick={() => setCancelling(true)}><Ban /> Batalkan pengajuan</button>}
      <Link className="btn" to={`/dokumen/${id}/riwayat`}><FileClock /> Riwayat</Link>
      {hasVoucher && !has("SERVICE_LEAD") && <Link className="btn primary" to={`/dokumen/${id}/voucher`}><Receipt /> Voucher</Link>}
    </div>
  );

  if (workspace) {
    const proofTitle = d.files.length > 1 ? `Bukti ${filePos} · ${d.files[filePos - 1]?.original_filename ?? ""}` : d.original_filename;
    const path = proofPath(d.id, d.files.length, filePos);
    const ws = {
      doc: d, pos: filePos, onPos: choosePos, tab, onTab: setTab, onChange: update, onNotice: setNotice,
      panels: {
        info: <>{infoCard}{statusCards}</>,
        opsi: <>{signers}{canEdit && <Anchor id="opsi"><OptionsPanel doc={d} onChange={update} onNotice={setNotice} /></Anchor>}</>,
      },
      previewSwitch: preview !== "dock" && (
        <span className="ws-preview-ctl">
          {preview === "hidden"
            ? <button type="button" className="btn sm" onClick={togglePreview}><Eye /> Tampilkan bukti (F2)</button>
            : <PreviewModeSwitch mode={preview} onMode={setPreview} />}
        </span>
      ),
    };
    return (
      <>
        {focus ? (
          <div className="focus-bar">
            <b className="mono">{d.request_id}</b> <StatusBadge status={d.status} />
            <span className="muted focus-keys">{canEdit && "Ctrl+S simpan · "}Alt+←/→ pindah bukti · F2 pratinjau</span>
            <button className="btn sm" onClick={() => setFocus(false)}><Minimize2 /> Keluar layar penuh (Esc)</button>
          </div>
        ) : (
          <div className="page-head">
            <div>
              <h1 style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                <span className="mono" style={{ fontSize: 19 }}>{d.request_id}</span> <StatusBadge status={d.status} />
              </h1>
              <p>{d.client.name} · {d.request_type ?? "-"}{d.channel && <> · via {d.channel}</>} · {d.files.length} bukti
                {!canEdit && <> · <span className="chip gray">baca saja</span></>}</p>
            </div>
            {headActions}
          </div>
        )}
        {alerts}
        <div className={`ws ws-${preview === "dock" ? "dock" : "solo"}`}>
          {preview === "dock" && (
            <section className="card pdf-pane ws-pdf" aria-label="Bukti">
              <div className="pdf-head">
                <b>{proofTitle}</b>
                <PreviewModeSwitch mode={preview} onMode={setPreview} />
              </div>
              <div className="pdf-body">
                <ProofViewer path={path} title={proofTitle}
                             extra={d.files.length === 1 && d.files[0].source_format ? <OriginalLink docId={d.id} position={1} /> : undefined} />
              </div>
            </section>
          )}
          <div className="ws-form">
            {canEdit
              ? <DraftEditor {...ws} onDirtyChange={(v) => { dirtyRef.current = v; }} registerSave={(fn) => { saveRef.current = fn; }}
                             onSplit={(before) => { splitBefore.current = before; }} />
              : <ReadOnlyForm {...ws} canReview={canReview} />}
          </div>
        </div>
        {preview === "float" && (
          <FloatingPreview path={path} title={proofTitle} onMode={setPreview} minimized={minimized} onMinimize={setMinimized} />
        )}
        {modals}
      </>
    );
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1 style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <span className="mono" style={{ fontSize: 19 }}>{d.request_id}</span> <StatusBadge status={d.status} />
          </h1>
          <p>{d.client.name} · {d.request_type ?? "-"}{d.channel && <> · via {d.channel}</>}</p>
        </div>
        {headActions}
      </div>
      {alerts}

      <div className="split">
        <section className="card pdf-pane" aria-label="PDF asli">
          <div className="pdf-head">
            <b>PDF asli</b>
            <span className="muted">{d.files.length > 1 ? `${d.files.length} invoice` : d.original_filename} · {d.page_count} hal.
              {d.files.length === 1 && d.files[0].source_format && <> · dari foto <OriginalLink docId={d.id} position={1} /></>}</span>
          </div>
          <div className="pdf-body">
            <PdfFrame path={`/documents/${id}/file`} title={`Invoice ${d.request_id}`} />
            {processing && <AiScanOverlay label={d.status === "QUEUED" ? "Menunggu giliran AI" : "AI membaca invoice"} />}
          </div>
        </section>

        <div className="review-col">
          <SectionNav sections={sections} />
          <div className="review-body">
            {infoCard}
            {statusCards}
            {signers}
            {!canEdit && d.extraction && d.status !== "CANCELLED" && !hasVoucher && <SimulationButton docId={d.id} />}
          </div>
        </div>
      </div>
      {modals}
    </>
  );
}

/** Kendala untuk ditampilkan. Saat isi manual, data kosong diringkas jadi satu baris: semuanya memang belum diisi,
 *  bukan "tidak ditemukan di invoice". */
function displayIssues(d: DocumentDetail): Issue[] {
  const missing = d.issues.filter((i) => i.code === "MISSING_EVIDENCE");
  if (!d.ai_manual || missing.length < 2) return d.issues;
  const names = missing.map((i) => (i.field ? FIELD_LABEL[i.field] ?? i.field : "-").toLowerCase());
  return [{ ...missing[0], field: null, message: `${missing.length} data belum diisi: ${names.join(", ")}. Isi dari file bukti, lalu simpan.` },
          ...d.issues.filter((i) => i.code !== "MISSING_EVIDENCE")];
}

const isEmpty = (v: string | null | undefined) => v == null || String(v).trim() === "";

/** Daftar bagian panel kanan untuk navigasi cepat, beserta statusnya. Dihitung dari data yang sudah disimpan
 *  dan kendala hasil verifikasi sistem, jadi selalu sejalan dengan pemeriksaan di backend. */
function navSections(d: DocumentDetail, o: { filePos: number; canEdit: boolean; canReview: boolean;
  showAiResult: boolean; showClassification: boolean; manual: boolean }): NavSection[] {
  const blocking = d.issues.filter((i) => BLOCKING.has(i.code));
  const soft = d.issues.filter((i) => SOFT.has(i.code));
  const has = (code: string) => d.issues.some((i) => i.code === code);
  const flaggedIn = (fields: readonly string[]) => blocking.some((i) => i.field && fields.includes(i.field));
  const list: NavSection[] = [{ id: "info", label: "Info dokumen", state: "info" }];
  if (o.manual) {
    const missing = d.issues.some((i) => i.code === "MISSING_EVIDENCE");
    list.push({ id: "manual", label: "Isi manual (AI tidak membaca)", state: o.canEdit && missing ? "fix" : "info",
                note: o.canEdit && missing ? "lengkapi data dari file bukti" : undefined });
  }
  if (o.showAiResult) list.push({ id: "ai", label: "Hasil AI", state: d.issues.length ? "fix" : "ok" });
  if (o.showClassification) {
    list.push({ id: "klasifikasi", label: "Klasifikasi dokumen",
                state: has("NOT_AN_INVOICE") ? "block" : has("RECEIPT_NOT_INVOICE") || has("NEEDS_MANUAL_REVIEW") ? "fix" : "ok" });
  }
  if (d.issues.length) {
    const onlySoft = soft.length === d.issues.length;
    list.push({ id: "kendala", label: `Kendala (${displayIssues(d).length})`, state: blocking.length ? "block" : onlySoft ? "info" : "fix",
                note: blocking.length ? `${blocking.length} wajib dibereskan` : onlySoft ? "pengingat, tidak menahan" : "diputuskan reviewer" });
  }
  list.push({ id: "penanda", label: "Penanda tangan", state: "info", note: d.signers.length ? undefined : "belum dipilih" });
  if (o.canEdit) list.push({ id: "opsi", label: "Mode AI & fitur", state: "info", note: MODE_INFO[d.extraction_mode ?? "ITEMIZED"].title });
  if (o.canEdit) {
    const file = d.files.find((f) => f.position === o.filePos) ?? d.files[0];
    const data = file?.data;
    const tag = d.files.length > 1 ? ` (bukti ${file.position})` : "";
    const fieldState = (fields: readonly Field[], label: string, id: string) => {
      const empty = fields.filter((k) => isEmpty(data?.[k] ?? null)).length;
      list.push({ id, label: label + tag, state: flaggedIn(fields) ? "block" : empty ? "fix" : "ok",
                  note: empty ? `${empty} kolom kosong` : flaggedIn(fields) ? "perlu diperbaiki" : undefined });
    };
    fieldState(HEADER_FIELDS, "Informasi utama", "data");
    const noDesc = isTotalOnly(d) ? d.files.filter((f) => isEmpty(f.data?.description)).map((f) => f.position) : [];
    if (isTotalOnly(d)) {
      list.push({ id: "uraian", label: "Uraian transaksi" + tag, state: noDesc.length ? "fix" : "ok",
                  note: noDesc.length ? `belum diisi: bukti ${noDesc.join(", ")}` : undefined });
    } else {
      const lines = data?.line_items ?? [];
      list.push({ id: "rincian", label: "Rincian barang/jasa" + tag,
                  state: has("CALCULATION_DISCREPANCY") ? "block" : !lines.length ? "fix" : "ok",
                  note: has("CALCULATION_DISCREPANCY") ? "total tidak cocok" : !lines.length ? "belum ada baris" : `${lines.length} baris` });
    }
    if (d.include_account) {
      const empty = PAYMENT_FIELDS.filter((k) => isEmpty(data?.[k] ?? null)).length;
      const mismatch = has("ACCOUNT_MISMATCH");
      // Rekening tetap opsional: kolom kosong boleh, rekening berbeda hanya pengingat
      list.push({ id: "pembayaran", label: "Rekening tujuan" + tag, state: mismatch ? "fix" : "ok",
                  note: mismatch ? "berbeda dengan data vendor" : empty ? "opsional"
                    : d.account_check?.state === "UNVERIFIED" ? "rekening belum terverifikasi" : undefined });
    }
    const noTax = d.files.filter((f) => !f.data?.tax).map((f) => f.position);
    list.push({ id: "pajak", label: "Pajak", state: noTax.length ? "fix" : "ok",
                note: noTax.length ? `belum dipilih: bukti ${noTax.join(", ")}` : undefined });
    list.push({ id: "pratinjau", label: "Pratinjau voucher", state: "info" });
    const waiting = blocking.length || noTax.length || noDesc.length;
    list.push({ id: "kirim", label: "Ajukan untuk direview", state: waiting ? "info" : "ok",
                note: waiting ? "setelah semua lengkap" : "siap diajukan" });
  } else if (d.extraction) {
    list.push({ id: "data", label: "Data invoice & pajak", state: "info" });
    if (o.canReview) {
      list.push({ id: "keputusan", label: "Keputusan reviewer", state: d.account_check?.state === "UNVERIFIED" ? "fix" : "info",
                  note: d.account_check?.state === "UNVERIFIED" ? "cek rekening dulu" : undefined });
    }
  }
  return list;
}

/** Bagian tujuan untuk satu pemeriksaan di kartu hasil AI. */
function issueSection(d: DocumentDetail, code: string, canEdit: boolean): string {
  if (!canEdit) return code === "ACCOUNT" ? "keputusan" : d.issues.length ? "kendala" : "data";
  const missing = d.issues.find((i) => i.code === "MISSING_EVIDENCE" && i.field && (PAYMENT_FIELDS as readonly string[]).includes(i.field));
  return {
    MISSING_EVIDENCE: missing && !d.issues.some((i) => i.code === "MISSING_EVIDENCE" && i.field && (HEADER_FIELDS as readonly string[]).includes(i.field))
      ? "pembayaran" : "data",
    CALCULATION_DISCREPANCY: isTotalOnly(d) ? "data" : "rincian",
    VENDOR_MISMATCH: "kendala",
    ACCOUNT: "pembayaran",
    NOT_AN_INVOICE: "klasifikasi",
  }[code] ?? "kendala";
}

function FieldView({ label, value, flag, pic }: { label: string; value: string; flag: boolean; pic: boolean }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>
        <span style={flag ? { color: "var(--amber)", fontWeight: 600 } : undefined}>{value || "-"}</span>
        {pic && <> <span className="chip gray">diisi PIC</span></>}
      </dd>
    </>
  );
}

/** Nama jenis PPh yang dipakai per baris (dari salinan tarif saat diterapkan). */
const pphNames = (doc: DocumentDetail): Record<string, string> =>
  Object.fromEntries(doc.files.flatMap((f) => (f.data?.tax?.groups ?? []).map((g) => [g.code, g.name])));

function LinesTable({ lines, total, pphNames = {} }: { lines: Line[]; total: string | null; pphNames?: Record<string, string> }) {
  const sum = lines.reduce((s, l) => s + (Number(l.subtotal) || 0), 0);
  const match = total !== null && Math.abs(sum - Number(total)) < 0.005;
  return (
    <div style={{ overflowX: "auto" }}>
      <table className="table compact">
        <thead><tr><th>#</th><th>Uraian</th><th className="right">Qty</th><th className="right">Harga</th><th className="right">Subtotal</th></tr></thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={i}>
              <td>{i + 1}</td>
              <td>{l.description || "-"}
                {l.pph && pphNames[l.pph] && <> <span className="chip">{pphNames[l.pph]}</span></>}</td>
              <td className="right num">{l.qty || "-"}</td>
              <td className="right num">{rupiah(l.unit_price)}</td><td className="right num">{rupiah(l.subtotal)}</td>
            </tr>
          ))}
          <tr>
            <td colSpan={4} className="right"><b>Jumlah rincian</b></td>
            <td className="right num"><b>{rupiah(sum)}</b> {total !== null && <span className={`chip ${match ? "ok" : "warn"}`}>{match ? "= total" : "≠ total"}</span>}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

type Notice = { kind: "ok" | "info" | "error" | "warn"; text: string } | null;

function dataFields(d: FileData | null | undefined): Fields {
  const f = {} as Fields;
  ALL_FIELDS.forEach((k) => { const v = d?.[k] ?? null; f[k] = k === "total" ? plainNumber(v) : v ?? ""; });
  return f;
}

const dataLines = (d: FileData | null | undefined): Line[] =>
  (d?.line_items ?? []).map((l) => ({
    description: l.description ?? "", qty: plainNumber(l.qty), unit_price: plainNumber(l.unit_price), subtotal: plainNumber(l.subtotal),
    ...(l.pph != null && { pph: l.pph }),
  }));

// --- Kerangka pengisian ala Accurate (Tahap 20) ---

const TABS: { id: FormTab; label: string }[] = [
  { id: "data", label: "Data & rincian" }, { id: "pajak", label: "Pajak" }, { id: "tabel", label: "Tabel voucher" },
  { id: "lampiran", label: "Lampiran" }, { id: "opsi", label: "Penanda tangan & opsi" }, { id: "info", label: "Info & kendala" },
];

interface WorkspaceProps {
  doc: DocumentDetail; pos: number; onPos: (p: number) => void; tab: FormTab; onTab: (t: FormTab) => void;
  onChange: (d: DocumentDetail, n?: Notice) => void; onNotice: (n: Notice) => void;
  /** Isi tab yang tidak bergantung pada bukti aktif. */
  panels: { info: ReactNode; opsi: ReactNode };
  previewSwitch: ReactNode;
}

/** Tab bukti yang selalu terlihat, dengan penanda per bukti. */
function FileTabs({ doc, pos, onPos, mark, summary, onAdd }: {
  doc: DocumentDetail; pos: number; onPos: (p: number) => void; mark: (f: DocFile) => ReactNode; summary: ReactNode;
  /** Tahap 21: tombol "+ Bukti" untuk menambah bukti di draf. */
  onAdd?: () => void;
}) {
  return (
    <div className="ws-files">
      <div className="tabs" role="tablist" aria-label="Bukti">
        {doc.files.map((f) => (
          <button key={f.position} role="tab" aria-selected={f.position === pos} className={f.position === pos ? "active" : ""}
                  title={`${f.original_filename} (Alt+←/→ untuk pindah bukti)`} onClick={() => onPos(f.position)}>
            Bukti {f.position}{f.data?.manual && <PenLine size={12} aria-label="diisi manual" />} {mark(f)}
          </button>
        ))}
        {onAdd && <button type="button" className="tab-add" onClick={onAdd} title="Unggah file bukti baru atau ambil dari halaman PDF"><Plus size={14} /> Bukti</button>}
      </div>
      <span className="ws-files-sum">{summary}</span>
    </div>
  );
}

/** Kerangka form: tab bukti, tab bagian (titik merah = ada kekurangan), isi tab, dan footer lengket. Tab yang pernah
 *  dibuka tetap terpasang (disembunyikan), supaya isian yang belum disimpan tidak hilang saat pindah tab. */
function FormFrame({ tab, onTab, dots, fileTabs, previewSwitch, content, footer }: {
  tab: FormTab; onTab: (t: FormTab) => void; dots: Partial<Record<FormTab, boolean>>; fileTabs: ReactNode; previewSwitch: ReactNode;
  content: Record<FormTab, ReactNode>; footer: ReactNode;
}) {
  const [visited, setVisited] = useState<Set<FormTab>>(() => new Set([tab]));
  useEffect(() => { setVisited((v) => (v.has(tab) ? v : new Set(v).add(tab))); }, [tab]);
  return (
    <section className="card ws-card">
      {fileTabs}
      <div className="ws-tabs-row">
        <div className="tabs ws-tabs" role="tablist" aria-label="Bagian form">
          {TABS.map((t) => (
            <button key={t.id} role="tab" id={`tab-${t.id}`} aria-selected={tab === t.id} className={tab === t.id ? "active" : ""} onClick={() => onTab(t.id)}>
              {t.label}{dots[t.id] && <span className="tab-dot red" role="img" aria-label="ada yang belum lengkap" />}
            </button>
          ))}
        </div>
        {previewSwitch}
      </div>
      {TABS.map((t) => (visited.has(t.id) || tab === t.id) && (
        <div key={t.id} className="ws-content" role="tabpanel" aria-labelledby={`tab-${t.id}`} hidden={tab !== t.id}>
          {content[t.id]}
        </div>
      ))}
      {footer}
    </section>
  );
}

/** Total semua bukti, dihitung ulang saat mengetik (U1). Bukti aktif memakai isian yang belum disimpan; PPh bukti itu
 *  dihitung ulang bila DPP-nya otomatis. */
function liveTotals(doc: DocumentDetail, pos: number, liveTotal: string | null, liveBase: number | null) {
  let gross = 0, minus = 0, plus = 0;
  const pending: number[] = [];
  const kinds = new Set<string>();  // Tahap 23: jenis pajak yang dipakai, supaya PIC tidak lupa jenisnya
  for (const f of doc.files) {
    const current = f.position === pos;
    const total = current && liveTotal !== null ? Number(liveTotal) || 0 : Number(f.data?.total) || 0;
    gross += total;
    const t = f.data?.tax;
    if (!t) { pending.push(f.position); continue; }
    let amount = Number(t.amount) || 0;
    if (current && liveBase !== null && t.mode !== "line" && t.calc !== false && t.base_auto && t.code !== "NONE") {
      amount = Math.round((liveBase * (Number(t.rate) || 0)) / 100);
    }
    if (t.method === "add") plus += amount; else minus += amount;
    if (amount > 0) (t.mode === "line" ? (t.groups ?? []).map((g) => g.name) : [t.name]).forEach((n) => n && kinds.add(n));
  }
  const extra = Number(doc.tax_summary?.extra_total) || 0;  // baris tambahan PIC di tabel voucher (Tahap 21)
  return { gross, minus, plus, extra, paid: gross - minus + plus + extra, pending, kinds: [...kinds] };
}

function TotalsBar({ doc, totals, dirty }: { doc: DocumentDetail; totals: ReturnType<typeof liveTotals>; dirty: boolean }) {
  return (
    <div className="ws-totals num" aria-live="polite">
      <span>Jumlah bukti ({doc.files.length}) <b>{rupiah(totals.gross)}</b></span>
      {totals.minus > 0 && <span>Pajak − <b>{rupiah(totals.minus)}</b></span>}
      {totals.plus > 0 && <span>Pajak + <b>{rupiah(totals.plus)}</b></span>}
      {totals.kinds.length > 0 && <small className="muted tax-kinds" title="Jenis pajak yang dipakai">{totals.kinds.join(", ")}</small>}
      {totals.extra !== 0 && <span>Biaya tanpa lampiran {totals.extra > 0 ? "+" : "−"} <b>{rupiah(Math.abs(totals.extra))}</b></span>}
      <span className="ws-paid">Total dibayar <b>{totals.pending.length ? "—" : rupiah(totals.paid)}</b></span>
      {totals.pending.length > 0 ? <small className="warn-text">pajak bukti {totals.pending.join(", ")} belum dipilih</small>
        : dirty && <small className="muted">dihitung ulang, belum disimpan</small>}
    </div>
  );
}

/** Ringkasan pajak semua bukti: cara hitung dan nilai dibayar per bukti. */
function TaxPerFile({ doc }: { doc: DocumentDetail }) {
  return (
    <div className="tax-files">
      <b>Semua bukti</b>
      {doc.files.map((f) => {
        const t = f.data?.tax;
        const total = Number(f.data?.total) || 0;
        const amount = Number(t?.amount) || 0;
        const paid = t ? (t.method === "add" ? total + amount : total - amount) : null;
        return (
          <div key={f.position} className="tax-file-row">
            <span>Bukti {f.position}{f.data?.vendor_name ? ` · ${f.data.vendor_name}` : ""}</span>
            <span className="muted">{!t ? "pajak belum dipilih" : t.code === "NONE" && t.mode !== "line" ? "tanpa pajak"
              : `${t.mode === "line" ? "Pajak per baris" : t.name} ${t.method === "add" ? "ditambahkan" : "dipotong"}`}</span>
            <b className="num">{paid == null ? "—" : rupiah(paid)}</b>
          </div>
        );
      })}
    </div>
  );
}

/** Rincian di grid: Enter pindah ke sel berikutnya, Enter di sel terakhir menambah baris. */
function gridKey(e: ReactKeyboardEvent<HTMLInputElement>, row: number, col: number, rows: number, addRow: () => void) {
  if (e.key !== "Enter") return;
  e.preventDefault();
  const find = (r: number, c: number) => document.querySelector<HTMLInputElement>(`[data-cell="${r}-${c}"]`);
  for (let c = col + 1; c <= 3; c++) { const el = find(row, c); if (el && !el.readOnly) { el.focus(); el.select?.(); return; } }
  if (row + 1 < rows) { find(row + 1, 0)?.focus(); return; }
  addRow();
  setTimeout(() => find(row + 1, 0)?.focus(), 30);
}

/** Draf oleh PIC Klien / Intake Support: edit per bukti di form bertab, footer total lengket, lalu ajukan ke reviewer. */
function DraftEditor({ doc, pos, onPos, tab, onTab, onChange, onNotice, panels, previewSwitch, onSplit, onDirtyChange, registerSave }: WorkspaceProps & {
  onSplit: (before: number | null) => void; onDirtyChange: (d: boolean) => void; registerSave: (fn: (() => void) | null) => void;
}) {
  const file = doc.files.find((f) => f.position === pos) ?? doc.files[0];
  const totalOnly = isTotalOnly(doc);
  const initial = useMemo(() => ({
    fields: dataFields(file.data), lines: dataLines(file.data),
    description: file.data?.description ?? (totalOnly ? defaultDescription(file.data) : ""),
  }), [file, totalOnly]);
  const initialKey = JSON.stringify(initial);
  const [fields, setFields] = useState(initial.fields);
  const [lines, setLines] = useState(initial.lines);
  const [description, setDescription] = useState(initial.description);
  const [busy, setBusy] = useState(false);
  const [taxDirty, setTaxDirty] = useState(false);
  const [rowsDirty, setRowsDirty] = useState(false);
  const [showGaps, setShowGaps] = useState(false);
  const [adding, setAdding] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const resetData = () => { setFields(initial.fields); setLines(initial.lines); setDescription(initial.description); };
  useEffect(resetData, [initialKey, pos]); // eslint-disable-line react-hooks/exhaustive-deps

  const dataDirty = JSON.stringify({ fields, lines, description }) !== initialKey;
  const dirty = dataDirty || taxDirty;
  useEffect(() => { onDirtyChange(dirty || rowsDirty); }, [dirty, rowsDirty]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { onDirtyChange(false); registerSave(null); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const blocking = doc.issues.filter((i) => BLOCKING.has(i.code));
  // PIC wajib memilih pajak sendiri untuk setiap bukti sebelum diajukan (AI hanya menyarankan)
  const noTax = doc.files.filter((f) => !f.data?.tax).map((f) => f.position);
  // Mode total saja: setiap bukti butuh uraian transaksi (dicetak sebagai satu baris voucher)
  const noDesc = totalOnly ? doc.files.filter((f) => isEmpty(f.data?.description)).map((f) => f.position) : [];
  const shownFields = doc.include_account ? ALL_FIELDS : HEADER_FIELDS;
  // Kendala verifikasi dihitung dari gabungan semua bukti, jadi hanya menandai kolom bila bukti cuma satu
  const flags = doc.files.length === 1 ? flagged(blocking) : new Set<string>();
  const required = requiredFields(doc);
  // Penanda kelengkapan (U2): dari data tersimpan semua bukti + kendala verifikasi sistem
  const gaps = checkDoc(doc);
  const blockingGaps = gaps.filter((g) => g.level === "block");
  const fileGaps = (p: number) => gaps.filter((g) => g.pos === p);
  const here = fileGaps(file.position).filter((g) => g.level === "block");
  const ready = doc.files.filter((f) => !fileGaps(f.position).some((g) => g.level === "block")).length;
  // Qty atau harga diubah: subtotal ikut dihitung ulang (qty × harga) bila keduanya terisi
  const setLine = (i: number, k: keyof Line, v: string) => setLines((ls) => ls.map((l, n) => {
    if (n !== i) return l;
    const next = { ...l, [k]: v };
    return k === "qty" || k === "unit_price" ? { ...next, subtotal: lineSubtotal(next.qty, next.unit_price) ?? next.subtotal } : next;
  }));
  const addLine = () => setLines((ls) => [...ls, { description: "", qty: "", unit_price: "", subtotal: "" }]);
  const sum = lines.reduce((t, l) => t + (Number(effectiveSubtotal(l)) || 0), 0);
  const totals = liveTotals(doc, file.position, fields.total, totalOnly || !lines.length ? Number(fields.total) || 0 : sum);

  /** Token AI hanya terpakai di sini: ~2.000 token input per halaman untuk memeriksa, lalu tiap bagian dibaca (~4.100 per halaman
   *  keseluruhan). Biaya per halaman bergantung pada model AI di backend (bawaan gpt-6-luna); konfirmasi dulu supaya biaya tidak mengejutkan. */
  async function split() {
    const tokens = file.page_count * 4100;
    // Harga mengikuti model AI di server (bisa diganti); tanpa harga, hanya jumlah token yang ditampilkan
    const perK = await api.get<{ ai_input_idr_per_1k: number | null }>("/health").then((h) => h.ai_input_idr_per_1k).catch(() => null);
    const rupiah = perK ? Math.ceil(tokens / 1000 * perK) : null;
    if (!(await askConfirm({
      title: `Pisahkan invoice di bukti ${file.position}?`, okLabel: "Periksa dengan AI",
      body: <>
        <p style={{ marginTop: 0 }}>AI akan memeriksa {file.page_count} halaman bukti {file.position} untuk mencari invoice yang tergabung.
          Perkiraan pemakaian {tokens.toLocaleString("id-ID")} token AI{rupiah != null && <> (sekitar Rp {rupiah.toLocaleString("id-ID")})</>}.</p>
        <p style={{ marginBottom: 0 }}>Bila ditemukan lebih dari satu invoice, bukti ini dipecah dan tiap bagian dibaca ulang. Isian dan
          pajak bukti ini akan diganti; bukti lain tidak berubah.</p>
      </>,
    }))) return;
    setBusy(true);
    onSplit(doc.files.length);
    try {
      onChange(await api.post<DocumentDetail>(`/documents/${doc.id}/files/${file.position}/split`),
        { kind: "info", text: "AI sedang memeriksa bukti ini. Hasilnya muncul beberapa saat lagi." });
    } catch (e) {
      onSplit(null);
      onNotice({ kind: "error", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    // Data lengkap satu invoice (backend mengganti data bukti ini dan mencatat field yang berubah)
    const data = {
      ...Object.fromEntries(shownFields.map((k) => [k, fields[k].trim() || null])),
      ...(totalOnly && { description: description.trim() || null }),
      line_items: totalOnly ? [] : lines.map((l) => ({
        description: l.description || null, qty: l.qty || null, unit_price: l.unit_price || null, subtotal: effectiveSubtotal(l) || null,
        pph: l.pph ?? null,
      })),
    };
    setBusy(true);
    try {
      const next = await api.put<DocumentDetail>(`/documents/${doc.id}/files/${file.position}/data`, data);
      const left = next.issues.filter((i) => BLOCKING.has(i.code)).length;
      onChange(next, left
        ? { kind: "warn", text: `Tersimpan. Masih ada ${left} kendala yang harus dibereskan sebelum diajukan.` }
        : { kind: "ok", text: "Tersimpan dan lolos verifikasi ulang. Cek pratinjau voucher, lalu ajukan untuk direview." });
    } catch (e) {
      onNotice({ kind: "error", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }
  // Ctrl+S menyimpan data bukti aktif
  useEffect(() => { registerSave(dataDirty && !busy ? () => { void save(); } : null); });

  /** Tahap 23: Ajukan membuka dialog "Periksa sebelum diajukan" (Peruntukan, biaya tanpa lampiran, ringkasan). */
  function submit() { setReviewing(true); }

  /** Tahap 23 (H3): bila masih ada bukti yang belum diatur, hanya bukti itu yang diisi saran sistem, jadi pajak yang
   *  sudah dipilih PIC tidak tertimpa. Mengganti semua bukti hanya bila semuanya sudah diatur, dengan konfirmasi. */
  async function applyAllTaxes() {
    const set = doc.files.filter((f) => f.data?.tax).map((f) => f.position);
    const onlyEmpty = set.length < doc.files.length;
    if (!onlyEmpty && !(await askConfirm({
      title: "Ganti pajak semua bukti dengan saran sistem?", okLabel: "Ganti semuanya", danger: true,
      body: <>Pajak bukti {set.join(", ")} yang sudah Anda pilih akan diganti saran sistem. Cara hitung Pajak voucher tetap.
        Untuk mengganti satu bukti saja, pakai &quot;Terapkan saran sistem&quot; di bukti itu.</>,
    }))) return;
    setBusy(true);
    try {
      const next = await api.post<DocumentDetail>(`/documents/${doc.id}/tax/apply-all${onlyEmpty ? "?only_empty=true" : ""}`);
      const check = next.files.filter((f) => f.data?.tax?.base_check).map((f) => f.position);
      const none = next.files.filter((f) => !f.data?.tax).map((f) => f.position);
      onChange(next, { kind: none.length ? "warn" : "ok", text: onlyEmpty ? `Saran sistem diisikan ke bukti yang belum diatur${set.length ? `; pajak bukti ${set.join(", ")} tetap pilihan Anda` : ""}.`
        : "Saran sistem diterapkan ke seluruh bukti."
        + (check.length ? ` DPP PPh 23 bukti ${check.join(", ")} diambil dari imbalan jasa yang dibaca AI: cocokkan dengan invoice.` : "")
        + (none.length ? ` Bukti ${none.join(", ")} belum bisa diisi saran; pilih pajaknya sendiri.` : " Periksa pajak tiap bukti sebelum diajukan.") });
    } catch (e) {
      onNotice({ kind: "error", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function openAdd() {
    if (dirty && !(await askConfirm({
      title: "Perubahan belum disimpan", danger: true, okLabel: "Lanjutkan tanpa menyimpan",
      body: "Perubahan pada bukti ini belum disimpan dan akan hilang. Simpan dulu dengan Ctrl+S bila perlu.",
    }))) return;
    setAdding(true);
  }

  /** Cara hitung PPh untuk seluruh voucher (Tahap 21). */
  async function changeMethod(m: TaxMethod) {
    const withTax = doc.files.filter((f) => f.data?.tax).length;
    if (withTax && !(await askConfirm({
      title: m === "add" ? "Pajak ditambahkan ke semua bukti?" : "Pajak dipotong dari semua bukti?", okLabel: "Ubah cara hitung",
      body: <>Cara hitung berlaku untuk <b>semua {doc.files.length} bukti</b>. Nilai pajak tetap; yang berubah total dibayar:
        {m === "add" ? " jumlah bukti + Pajak." : " jumlah bukti − Pajak."}</>,
    }))) return;
    setBusy(true);
    try {
      onChange(await api.put<DocumentDetail>(`/documents/${doc.id}/pph-method`, { method: m }),
        { kind: "ok", text: `Cara hitung Pajak semua bukti: ${m === "add" ? "ditambahkan ke" : "dipotong dari"} jumlah bukti.` });
    } catch (e) { onNotice({ kind: "error", text: (e as Error).message }); } finally { setBusy(false); }
  }

  const fix = (g: Gap) => {
    setShowGaps(false);
    if (g.pos && g.pos !== file.position) onPos(g.pos);
    onTab(g.tab);
    focusField(g.field);
  };

  const fieldInput = (k: Field) => {
    const missing = required.includes(k) && isEmpty(fields[k]);
    return (
      <div className="field" key={k}>
        <label htmlFor={`f-${k}`}>{FIELD_LABEL[k]}{required.includes(k) && <span className="req" aria-hidden="true"> *</span>}</label>
        <input id={`f-${k}`} className={`input ${flags.has(k) || missing ? "flag" : ""} ${k === "account_no" ? "mono" : ""}`}
               type={inputType(k)} step={k === "total" ? "0.01" : undefined} list={k === "vendor_name" ? "vendor-options" : undefined}
               aria-invalid={missing || undefined} value={fields[k]} onChange={(e) => setFields({ ...fields, [k]: e.target.value })} />
        {missing && <small className="error-text">Wajib diisi sebelum mengajukan.</small>}
      </div>
    );
  };

  const dataTab = (
    <>
      <div className="ws-file-meta">
        <small className="muted">{file.original_filename} · {file.page_count} hal.
          {file.data?.manual && <> <span className="chip warn"><PenLine size={11} /> diisi manual: AI tidak membaca bukti ini</span></>}</small>
        <BuktiPages doc={doc} file={file} busy={busy} dirty={dirty} onPos={onPos} onChange={onChange} onNotice={onNotice} onAdd={openAdd} />
        {doc.ai_enabled !== false && !file.source_format && file.page_count >= 2 && (
          <div className="actions" style={{ alignItems: "center" }}>
            <button type="button" className="btn sm" disabled={busy || dirty} onClick={split}
                    title={dirty ? "Simpan atau batalkan perubahan bukti ini dulu" : "AI memeriksa halaman dan memecah bukti yang berisi beberapa invoice"}>
              <Scissors /> Pisahkan otomatis (AI)
            </button>
            <small className="muted">Bila file ini berisi beberapa invoice sekaligus. Memakai token AI, jadi hanya dijalankan saat Anda menekan tombol ini.</small>
          </div>
        )}
      </div>

      <Anchor id="data">
        <div className="section-title">Informasi utama</div>
        <div className="grid-4">{HEADER_FIELDS.map(fieldInput)}</div>
      </Anchor>

      {totalOnly ? (
        <Anchor id="uraian">
          <div className="field">
            <label htmlFor="f-description">Uraian transaksi<span className="req" aria-hidden="true"> *</span></label>
            <input id="f-description" className={`input ${isEmpty(description) ? "flag" : ""}`} maxLength={300} value={description}
                   aria-invalid={isEmpty(description) || undefined}
                   placeholder={defaultDescription({ ...file.data, invoice_no: fields.invoice_no, vendor_name: fields.vendor_name } as FileData)}
                   onChange={(e) => setDescription(e.target.value)} />
            <small className={isEmpty(description) ? "error-text" : undefined}>
              {isEmpty(description) ? "Uraian ini dicetak di baris voucher. Isi dulu sebelum mengajukan."
                : "Dicetak sebagai satu baris di voucher. Bawaan: \"Invoice nomor - vendor\", boleh diubah."}</small>
          </div>
          {!isEmpty(fields.total) && <small className="muted">Total yang dibayarkan dari bukti ini: <b className="num">{rupiah(fields.total)}</b>.
            Butuh rincian per barang/jasa? Ganti mode AI di tab &quot;Penanda tangan &amp; opsi&quot;.</small>}
        </Anchor>
      ) : (
        <Anchor id="rincian">
          <div className="section-title">Rincian barang/jasa <span className="muted grid-hint">· Enter = sel berikutnya, Enter di baris terakhir = baris baru</span></div>
          <div className="grid-wrap">
            <table className="table compact grid-table">
              <thead><tr><th style={{ width: 34 }}>#</th><th>Uraian</th><th style={{ width: 80 }}>Qty</th><th style={{ width: 130 }}>Harga satuan</th><th style={{ width: 150 }}>Subtotal</th><th style={{ width: 40 }} /></tr></thead>
              <tbody>
                {lines.map((l, i) => {
                  const auto = lineSubtotal(l.qty, l.unit_price);
                  // Subtotal di invoice (hasil baca AI/isian lama) berbeda dengan qty × harga: tampilkan sebagai catatan
                  const differs = auto !== null && l.subtotal !== "" && Math.abs(Number(l.subtotal) - Number(auto)) >= 0.005;
                  const key = (col: number) => (e: ReactKeyboardEvent<HTMLInputElement>) => gridKey(e, i, col, lines.length, addLine);
                  return (
                    <tr key={i}>
                      <td>{i + 1}</td>
                      <td><input className="input" data-cell={`${i}-0`} value={l.description} onKeyDown={key(0)} onChange={(e) => setLine(i, "description", e.target.value)} aria-label={`Uraian ${i + 1}`} /></td>
                      <td><input className="input num" data-cell={`${i}-1`} type="number" value={l.qty} onKeyDown={key(1)} onChange={(e) => setLine(i, "qty", e.target.value)} aria-label={`Qty ${i + 1}`} /></td>
                      <td><input className="input num" data-cell={`${i}-2`} type="number" value={l.unit_price} onKeyDown={key(2)} onChange={(e) => setLine(i, "unit_price", e.target.value)} aria-label={`Harga ${i + 1}`} /></td>
                      <td>
                        {auto !== null ? (
                          <div className="auto-sub" title="Dihitung otomatis: qty × harga satuan. Kosongkan qty atau harga untuk mengisi subtotal manual.">
                            <input className="input num" readOnly tabIndex={-1} value={auto} aria-label={`Subtotal ${i + 1} (otomatis)`} />
                            {differs && <small className="warn-text">di invoice {rupiah(l.subtotal)}</small>}
                          </div>
                        ) : (
                          <input className={`input num${isEmpty(l.subtotal) ? " flag" : ""}`} data-cell={`${i}-3`} type="number" value={l.subtotal}
                                 onKeyDown={key(3)} onChange={(e) => setLine(i, "subtotal", e.target.value)} aria-label={`Subtotal ${i + 1}`} />
                        )}
                      </td>
                      <td><button className="btn ghost sm icon-btn" tabIndex={-1} onClick={() => setLines(lines.filter((_, n) => n !== i))} aria-label={`Hapus baris ${i + 1}`}><Trash2 /></button></td>
                    </tr>
                  );
                })}
                <tr className="grid-add-row">
                  <td colSpan={6}><button type="button" id="grid-add" className="link-btn" onClick={() => { addLine(); setTimeout(() => document.querySelector<HTMLInputElement>(`[data-cell="${lines.length}-0"]`)?.focus(), 30); }}>
                    <Plus size={13} /> Tambah baris…</button></td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="actions" style={{ justifyContent: "flex-end" }}>
            <SumCheck sum={sum} total={fields.total} onMatch={lines.length ? () => setFields({ ...fields, total: String(Math.round(sum * 100) / 100) }) : undefined} />
          </div>
          <small className="muted">Subtotal dihitung otomatis dari qty × harga satuan. Untuk harga borongan, kosongkan qty atau harga, lalu isi subtotalnya.
            PPN yang tercetak di bukti dicatat sebagai baris biasa dan ikut total bukti.</small>
        </Anchor>
      )}

      {doc.include_account && (
        <Anchor id="pembayaran">
          <div className="section-title">Rekening tujuan <span className="muted" style={{ textTransform: "none", letterSpacing: 0 }}>· dicetak di voucher</span></div>
          <div className="grid-2">{PAYMENT_FIELDS.map(fieldInput)}</div>
          <small className="muted">Boleh dikosongkan. Bila diisi, sistem mencocokkannya dengan rekening vendor terverifikasi; bila berbeda, muncul pengingat untuk dicek.</small>
          <PaymentChecks doc={doc} file={file} editing onChange={onChange} disabled={busy || dataDirty} />
        </Anchor>
      )}
    </>
  );

  const taxTab = (
    <Anchor id="pajak">
      <div className="tax-methodbar">
        <b>Cara hitung Pajak <span className="muted">· semua bukti</span> <HelpTip guide="P3" step="metode" label="cara hitung Pajak" /></b>
        <MethodPicker value={doc.pph_method ?? "deduct"} onChange={changeMethod} disabled={busy || dirty} compact />
      </div>
      <div className="tax-allbar">
        <button type="button" className="btn sm" disabled={busy || dirty} onClick={applyAllTaxes}
                title={dirty ? "Simpan perubahan dulu" : "Saran sistem (jenis PPh dan DPP) diterapkan ke setiap bukti"}>
          <Wand2 size={15} /> {noTax.length > 0 ? `Isi ${noTax.length} bukti yang belum diatur dengan saran sistem` : "Ganti semua dengan saran sistem"}
        </button>
        <small className="muted">{noTax.length > 0 ? `Bukti ${noTax.join(", ")} belum diatur pajaknya.` : "Semua bukti sudah diatur. Pilihan Anda tidak ditimpa kecuali Anda menekan tombol ini."}</small>
      </div>
      <div className="tax-layout">
        <TaxPanel key={`${file.position}-${JSON.stringify(file.data?.tax ?? null)}`} doc={doc} file={file} lines={totalOnly ? [] : lines}
                  total={fields.total} disabled={busy || dataDirty} onDirty={setTaxDirty} onChange={onChange} onNotice={onNotice} />
        <aside className="tax-side">
          {dataDirty && <Alert kind="warn">Simpan data bukti ini dulu (Ctrl+S); pajak dihitung dari data yang tersimpan.</Alert>}
          <TaxPerFile doc={doc} />
          {noTax.length === 0 && doc.tax_summary && <TaxSummaryBox summary={doc.tax_summary} multi={doc.files.length > 1} />}
        </aside>
      </div>
    </Anchor>
  );

  const content: Record<FormTab, ReactNode> = {
    data: dataTab,
    pajak: taxTab,
    tabel: (
      <>
        <VoucherRowsEditor doc={doc} editable={!busy} onChange={onChange} onDirty={setRowsDirty} activePos={file.position} />
        <Anchor id="pratinjau"><VoucherPreview doc={doc} stale={dirty || rowsDirty} /></Anchor>
      </>
    ),
    lampiran: <AttachmentsEditor doc={doc} editable={!busy} activePos={file.position} simulate={<SimulationButton docId={doc.id} disabled={busy || dirty} editable />} />,
    opsi: panels.opsi,
    info: panels.info,
  };
  const dots: Partial<Record<FormTab, boolean>> = {
    data: here.some((g) => g.tab === "data"),
    pajak: here.some((g) => g.tab === "pajak"),
    info: blocking.length > 0 || blockingGaps.some((g) => g.pos == null),
  };
  const submitBlock = dirty ? "Simpan perubahan (data atau pajak) dulu" : blocking.length ? "Bereskan kendala dulu"
    : noDesc.length ? `Isi uraian transaksi untuk bukti ${noDesc.join(", ")}`
    : noTax.length ? `Pilih pajak untuk bukti ${noTax.join(", ")}` : blockingGaps.length ? `${blockingGaps.length} hal belum lengkap` : undefined;

  const footer = (
    <div className="ws-footer sec-anchor" id="sec-kirim">
      <TotalsBar doc={doc} totals={totals} dirty={dataDirty} />
      <div className="ws-actions">
        <span className="gap-anchor">
          <button type="button" className={`btn sm gap-btn ${blockingGaps.length ? "todo" : "done"}`} onClick={() => setShowGaps(!showGaps)} aria-expanded={showGaps}>
            {blockingGaps.length ? <>● {blockingGaps.length} hal belum lengkap · Lihat</> : <><CheckCircle2 /> Semua lengkap</>}
          </button>
          {showGaps && <GapList doc={doc} gaps={gaps} onFix={fix} onClose={() => setShowGaps(false)} />}
        </span>
        {dataDirty && <button className="btn" disabled={busy} onClick={resetData}><Undo2 /> Batalkan</button>}
        <button className={`btn${dataDirty ? " primary" : ""}`} disabled={busy || !dataDirty} onClick={save} title="Ctrl+S" data-tour="save">
          <Save /> Simpan bukti {file.position} <kbd>Ctrl+S</kbd>
        </button>
        <SimulationButton docId={doc.id} disabled={busy || dirty} editable />
        <button className={`btn${dataDirty ? "" : " primary"}`} onClick={submit} data-tour="submit"
                disabled={busy || dirty || blocking.length > 0 || noTax.length > 0 || noDesc.length > 0 || blockingGaps.length > 0}
                title={submitBlock}>
          <Send /> Ajukan untuk direview{blockingGaps.length ? ` · ${blockingGaps.length} hal belum lengkap` : ""}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <FormFrame tab={tab} onTab={onTab} dots={dots} previewSwitch={previewSwitch} content={content} footer={footer}
                 fileTabs={<FileTabs doc={doc} pos={file.position} onPos={onPos} mark={(f) => <FileMark gaps={fileGaps(f.position)} />}
                                     summary={<>{ready} dari {doc.files.length} bukti siap diajukan</>} onAdd={busy ? undefined : openAdd} />} />
      {reviewing && <SubmitReview doc={doc} onClose={() => setReviewing(false)}
                                  onSubmitted={(next, n) => { setReviewing(false); onChange(next, n ?? undefined); }} />}
      {adding && (
        <AddProofModal doc={doc} file={file} onClose={() => setAdding(false)}
                       onSaved={(next, position, notice) => {
                         setAdding(false); onChange(next, notice);
                         if (position) setTimeout(() => onPos(position), 0);  // tab bukti baru muncul setelah render
                       }} />
      )}
    </>
  );
}

/** Kerangka yang sama untuk Finance Reviewer dan pengguna lain: data hanya dibaca; tab bukti menandai sudah/belum
 *  dilihat supaya tidak ada bukti yang terlewat; footer berisi keputusan Setujui/Kembalikan. */
function ReadOnlyForm({ doc, pos, onPos, tab, onTab, onChange, onNotice, panels, previewSwitch, canReview }: WorkspaceProps & { canReview: boolean }) {
  const file = doc.files.find((f) => f.position === pos) ?? doc.files[0];
  const [seen, setSeen] = useState<Set<number>>(() => new Set([file.position]));
  useEffect(() => { setSeen((s) => (s.has(file.position) ? s : new Set(s).add(file.position))); }, [file.position]);
  const hasVoucher = doc.status === "AMIGA_REVIEWED" || doc.status === "SENT_TO_CLIENT";
  const totals = liveTotals(doc, file.position, null, null);
  const content: Record<FormTab, ReactNode> = {
    data: <Anchor id="data"><FileReadOnly doc={doc} file={file} onChange={onChange} /></Anchor>,
    pajak: (
      <div className="tax-layout">
        <div className="tax-panel">
          <div className="section-title">Pajak</div>
          {doc.tax_summary ? <TaxSummaryBox summary={doc.tax_summary} multi={doc.files.length > 1} /> : <p className="muted">Belum ada pajak.</p>}
        </div>
        <aside className="tax-side"><TaxPerFile doc={doc} /></aside>
      </div>
    ),
    tabel: (
      <>
        <VoucherRowsEditor doc={doc} editable={false} onChange={onChange} activePos={file.position} />
        {!hasVoucher && doc.status !== "CANCELLED" && <VoucherPreview doc={doc} stale={false} />}
      </>
    ),
    lampiran: <AttachmentsEditor doc={doc} editable={false} activePos={file.position} />,
    opsi: panels.opsi,
    info: panels.info,
  };
  const unseen = doc.files.filter((f) => !seen.has(f.position)).length;
  const footer = (
    <div className="ws-footer">
      <TotalsBar doc={doc} totals={totals} dirty={false} />
      <div className="ws-actions">
        {doc.extraction && doc.status !== "CANCELLED" && !hasVoucher && <SimulationButton docId={doc.id} />}
        {canReview && <Anchor id="keputusan"><ReviewDecision doc={doc} onChange={onChange} onNotice={onNotice} unseen={unseen} /></Anchor>}
      </div>
    </div>
  );
  return (
    <FormFrame tab={tab} onTab={onTab} dots={{ info: doc.issues.some((i) => !SOFT.has(i.code)) }} previewSwitch={previewSwitch}
               content={content} footer={footer}
               fileTabs={<FileTabs doc={doc} pos={file.position} onPos={onPos}
                                   mark={(f) => seen.has(f.position)
                                     ? <span className="file-mark done"><CheckCircle2 size={13} aria-hidden="true" /> dilihat</span>
                                     : <span className="file-mark idle">○ belum dilihat</span>}
                                   summary={unseen ? <>{unseen} bukti belum dilihat</> : <>Semua bukti sudah dilihat</>} />} />
  );
}

/** Data satu bukti, baca saja: kolom utama, rincian beserta PPh per baris, dan cara hitung PPh. */
function FileReadOnly({ doc, file, onChange }: { doc: DocumentDetail; file: DocFile; onChange: (d: DocumentDetail, n?: Notice) => void }) {
  const data = file.data;
  const ex = doc.extraction;
  const flags = flagged(doc.issues);
  // Data lama tanpa data per bukti: pakai hasil ekstraksi gabungan
  const value = (k: Field) => (data ? data[k] : ex?.[k]) ?? null;
  const showAccount = doc.include_account || (!isTotalOnly(doc) && PAYMENT_FIELDS.some((k) => !isEmpty(value(k))));
  const fields = showAccount ? ALL_FIELDS : HEADER_FIELDS;
  const t = data?.tax;
  const total = Number(value("total")) || 0;
  const amount = Number(t?.amount) || 0;
  return (
    <section className="ro-data">
      <div className="section-title">Bukti {file.position} · {file.original_filename}</div>
      <dl className="meta">
        {isTotalOnly(doc) && data?.description && <><dt>Uraian</dt><dd>{data.description}</dd></>}
        {fields.map((k) => (
          <FieldView key={k} label={FIELD_LABEL[k]} flag={flags.has(k)} pic={k in doc.pic_overrides}
                     value={k === "total" ? rupiah(value(k)) : k === "invoice_date" ? tanggal(value(k)) : value(k) ?? "-"} />
        ))}
      </dl>
      {!isTotalOnly(doc) && (
        <LinesTable lines={data ? dataLines(data) : toLines(ex)} total={value("total")} pphNames={pphNames(doc)} />
      )}
      {t && (
        <p className="tax-hint">
          {t.code === "NONE" && t.mode !== "line" ? <>Pajak: <b>tanpa pajak</b></> : <>
            Cara hitung Pajak: <b>{t.method === "add" ? "ditambahkan ke jumlah bukti" : "dipotong dari jumlah bukti"}</b>
            {amount > 0 && <> · <span className="num">{rupiah(total)} {t.method === "add" ? "+" : "−"} {rupiah(amount)} = <b>{rupiah(t.method === "add" ? total + amount : total - amount)}</b></span></>}
          </>}
          {t.base_check && <> <span className="chip warn">DPP dari imbalan jasa yang dibaca AI, cocokkan dengan invoice</span></>}
          {(t.from_table || t.groups?.some((g) => g.manual)) && <> <span className="chip warn">nominal pajak diubah PIC</span></>}
        </p>
      )}
      <PaymentChecks doc={doc} onChange={onChange} />
    </section>
  );
}

/** Tata letak voucher dari server (Tahap 26). */
interface VoucherLayout {
  font_pt: number; auto: boolean; pages: number; signature_with_total: boolean; carried: number; saved_font_pt: number | null;
}
const FONT_MIN = 7.5;
const FONT_MAX = 11;
const pt = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 1 });

/** Simulasi Voucher Pengeluaran (bertanda SIMULASI, lengkap dengan lampiran) sebelum disetujui.
 *  Bisa dibesarkan ke layar penuh, dibuka di tab baru, atau diunduh. Tahap 26: ukuran huruf tabel (Otomatis atau
 *  7,5–11 pt) dengan penanda apakah kotak tanda tangan satu halaman dengan TOTAL; PIC menyimpannya untuk voucher ini. */
function SimulationButton({ docId, disabled, editable = false }: { docId: string; disabled?: boolean; editable?: boolean }) {
  const [open, setOpen] = useState<number | null>(null);
  const [full, setFull] = useState(false);
  const [busy, setBusy] = useState(false);
  // null = belum dimuat; "auto" = Otomatis; angka = ukuran manual
  const [font, setFont] = useState<"auto" | number | null>(null);
  const [layout, setLayout] = useState<VoucherLayout | null>(null);
  const [adjusted, setAdjusted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const param = font === null ? undefined : font === "auto" ? "auto" : String(font);
  // Saat mengatur huruf, pratinjau hanya halaman voucher supaya cepat (U26.3); lampiran tetap ada saat diunduh
  const query = `${param ? `font=${param}&` : ""}${adjusted ? "attachments=false&" : ""}t=${open}`;
  const path = `/documents/${docId}/voucher-preview?${query}`;
  const downloadPath = `/documents/${docId}/voucher-preview?${param ? `font=${param}&` : ""}t=${open}`;
  const saved = layout?.saved_font_pt ?? null;
  const dirty = font !== null && (font === "auto" ? saved !== null : font !== saved);

  // Muat pilihan tersimpan saat dialog dibuka
  useEffect(() => {
    if (!open) return;
    setFont(null); setLayout(null); setAdjusted(false); setError(null);
    api.get<VoucherLayout>(`/documents/${docId}/voucher-layout`)
      .then((l) => { setLayout(l); setFont(l.saved_font_pt ?? "auto"); })
      .catch(() => setFont("auto"));  // pesan kesalahan tampil dari pratinjau PDF
  }, [open, docId]);

  // Penanda dihitung ulang 400 ms setelah angka berhenti berubah
  useEffect(() => {
    if (!open || !adjusted || !param) return;
    const timer = setTimeout(() => {
      api.get<VoucherLayout>(`/documents/${docId}/voucher-layout`, { font: param })
        .then((l) => { setLayout(l); setError(null); })
        .catch((e: Error) => setError(e.message));
    }, 400);
    return () => clearTimeout(timer);
  }, [param, adjusted, open, docId]);

  function choose(next: "auto" | number) {
    setFont(next === "auto" ? "auto" : Math.min(FONT_MAX, Math.max(FONT_MIN, Math.round(next * 2) / 2)));
    setAdjusted(true);
  }

  async function save() {
    setSaving(true);
    try {
      const l = await api.put<VoucherLayout>(`/documents/${docId}/voucher-font`, { font_pt: font === "auto" ? null : font });
      setLayout(l); setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function openInTab(download: boolean) {
    const win = download ? null : window.open("", "_blank");  // dibuka saat diklik supaya tidak diblokir browser
    setBusy(true);
    try {
      const url = URL.createObjectURL(await api.blob(downloadPath));
      if (download) {
        Object.assign(document.createElement("a"), { href: url, download: "simulasi-voucher.pdf" }).click();
      } else if (win) win.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      win?.close();
    } finally {
      setBusy(false);
    }
  }

  const current = font === "auto" ? layout?.font_pt ?? 9 : font ?? 9;
  return (
    <>
      <button className="btn" disabled={disabled} data-tour="simulate" onClick={() => { setFull(false); setOpen(Date.now()); }}><Eye /> Lihat simulasi voucher</button>
      {open && (
        <Modal title="Simulasi voucher" onClose={() => setOpen(null)} wide full={full}>
          <div className="sim-toolbar">
            <span className="muted">Bertanda SIMULASI · nomor voucher dan tanda tangan elektronik muncul setelah disetujui</span>
            <div className="actions">
              <button className="btn sm" onClick={() => setFull(!full)}>
                {full ? <><Minimize2 /> Perkecil</> : <><Maximize2 /> Layar penuh</>}
              </button>
              <button className="btn sm" disabled={busy} onClick={() => openInTab(false)}><ExternalLink /> Buka di tab baru</button>
              <button className="btn sm" disabled={busy} onClick={() => openInTab(true)}><Download /> Unduh PDF</button>
            </div>
          </div>
          <div className="sim-font" data-tour="voucher-font">
            <span className="sim-font-label">Ukuran huruf tabel</span>
            {editable ? (
              <>
                <button className={`btn sm ${font === "auto" ? "primary" : ""}`} aria-pressed={font === "auto"}
                  disabled={font === null} onClick={() => choose("auto")}>Otomatis</button>
                <span className="sim-font-step">
                  <button className="btn sm" aria-label="Perkecil huruf" disabled={font === null || current <= FONT_MIN}
                    onClick={() => choose(current - 0.5)}>−</button>
                  <input className="input" aria-label="Ukuran huruf tabel (pt)" type="number" min={FONT_MIN} max={FONT_MAX} step={0.5}
                    value={font === null ? "" : current} disabled={font === null}
                    onChange={(e) => { const v = Number(e.target.value); if (v >= FONT_MIN && v <= FONT_MAX) choose(v); }} />
                  <button className="btn sm" aria-label="Perbesar huruf" disabled={font === null || current >= FONT_MAX}
                    onClick={() => choose(current + 0.5)}>+</button>
                  <span className="muted">pt</span>
                </span>
              </>
            ) : (
              <b>{saved == null ? "Otomatis" : `${pt(saved)} pt`}</b>
            )}
            {layout && (
              <span className={`sim-font-badge ${layout.signature_with_total ? "ok" : "warn"}`}>
                {layout.signature_with_total ? <CheckCircle2 /> : <Ban />}
                {layout.signature_with_total ? "Tanda tangan satu halaman dengan total" : "Tanda tangan terpisah dari total"}
                {layout.auto && ` · ${pt(layout.font_pt)} pt`}
                {layout.carried > 0 && ` · ${layout.carried} baris terakhir ikut pindah`}
              </span>
            )}
            {layout && <span className="muted">Voucher {layout.pages} halaman{adjusted ? " · pratinjau tanpa lampiran" : ""}</span>}
            {editable && (
              <button className="btn sm primary sim-font-save" disabled={!dirty || saving} onClick={save}>
                <Save /> {dirty ? "Simpan untuk voucher ini" : "Tersimpan"}
              </button>
            )}
          </div>
          {error && <Alert>{error}</Alert>}
          <div className="sim-body">
            {font !== null && <PdfFrame path={path} title="Simulasi voucher" />}
          </div>
        </Modal>
      )}
    </>
  );
}

/** Keputusan Finance Reviewer di footer: Setujui atau Kembalikan ke PIC; reviewer tidak mengedit data (feedback owner). */
function ReviewDecision({ doc, onChange, onNotice, unseen = 0 }: {
  doc: DocumentDetail; onChange: (d: DocumentDetail, n?: Notice) => void; onNotice: (n: Notice) => void; unseen?: number;
}) {
  const [busy, setBusy] = useState(false);
  const [returning, setReturning] = useState(false);
  // Rekening yang belum terverifikasi atau berbeda dengan data vendor wajib dicek manual dan dikonfirmasi sebelum menyetujui
  const [accountConfirmed, setAccountConfirmed] = useState(false);
  const [accountNote, setAccountNote] = useState("");
  const account = doc.account_check;
  const needsConfirm = account?.state === "UNVERIFIED" || account?.state === "MISMATCH";
  // Peringatan lunak (vendor/rekening berbeda) tidak menahan persetujuan
  const open = doc.issues.filter((i) => !SOFT.has(i.code));
  // Konfirmasi mencakup semua rekening tujuan yang perlu dicek (voucher bisa berisi beberapa vendor)
  const unverified = (doc.payees ?? []).filter((p) => p.state === "UNVERIFIED" || p.state === "MISMATCH").map((p) => p.account_no ?? "-");
  if (!unverified.length) unverified.push(doc.extraction?.account_no || "-");
  const accountKey = JSON.stringify(account ?? null);
  useEffect(() => { setAccountConfirmed(false); }, [accountKey]);

  async function approve() {
    setBusy(true);
    try {
      const next = await api.post<DocumentDetail>(`/documents/${doc.id}/approve`,
                                                  { account_confirmed: accountConfirmed, account_note: accountNote.trim() || null });
      onChange(next, { kind: "ok", text: `Disetujui. Voucher ${next.voucher?.voucher_no} sudah dibuat.` });
    } catch (e) {
      // Penolakan SoD: dokumen sudah dialihkan otomatis oleh sistem
      const err = e as ApiError;
      onNotice({ kind: err.status === 403 ? "warn" : "error", text: err.message });
      if (err.status === 403) onChange(await api.get<DocumentDetail>(`/documents/${doc.id}`), { kind: "warn", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="review-decision">
      {needsConfirm && (
        <div className="account-confirm">
          <HelpTip guide="R3" step="rekening" label="cek rekening" />
          <label className="toggle" style={{ alignItems: "flex-start" }}>
            <input type="checkbox" checked={accountConfirmed} onChange={(e) => setAccountConfirmed(e.target.checked)} style={{ marginTop: 3 }} />
            <span>{account?.state === "MISMATCH" && <b>Rekening berbeda dengan data vendor. </b>}Saya sudah mencocokkan rekening {unverified.length > 1 ? "berikut" : ""}{" "}
              {unverified.map((a, n) => <Fragment key={a}>{n > 0 && ", "}<b className="mono">{a}</b></Fragment>)} dengan sumber tepercaya
              (mis. konfirmasi langsung ke vendor), bukan hanya dari dokumen atau isian PIC.</span>
          </label>
          <input className="input" placeholder="Cara pengecekan (opsional), mis. telepon bagian keuangan vendor" value={accountNote}
                 onChange={(e) => setAccountNote(e.target.value)} maxLength={500} aria-label="Catatan pengecekan rekening" />
        </div>
      )}
      <div className="actions">
        <button className="btn danger" disabled={busy} onClick={() => setReturning(true)} data-tour="return"
                title="Ada yang salah, termasuk salah ketik kecil? Kembalikan ke PIC dengan alasan yang jelas.">Kembalikan ke PIC</button>
        <button className="btn success" onClick={approve} data-tour="approve"
                disabled={busy || open.length > 0 || (needsConfirm && !accountConfirmed)}
                title={open.length ? "Masih ada kendala" : needsConfirm && !accountConfirmed ? "Konfirmasi pengecekan rekening dulu"
                  : unseen ? `${unseen} bukti belum dilihat` : undefined}>
          <CheckCircle2 /> Setujui voucher
        </button>
      </div>

      {returning && (
        <ReasonModal title="Kembalikan ke PIC" label="Alasan (wajib, akan dibaca PIC)"
                     placeholder="mis. Total bukti 2 seharusnya 1.250.000, mohon diperbaiki."
                     submitLabel="Kembalikan" onClose={() => setReturning(false)}
                     onSubmit={async (reason) => {
                       const next = await api.post<DocumentDetail>(`/documents/${doc.id}/return`, { reason });
                       setReturning(false);
                       onChange(next, { kind: "info", text: "Dokumen dikembalikan ke PIC (EXCEPTION · RETURNED_BY_REVIEWER)." });
                     }} />
      )}
    </div>
  );
}

/** Jumlah rincian dibanding total invoice. `onMatch`: isi total dengan jumlah rincian (mis. invoice tanpa total
 *  tertulis atau data diisi manual); tetap harus disimpan PIC. */
function SumCheck({ sum, total, onMatch }: { sum: number; total: string; onMatch?: () => void }) {
  const match = total !== "" && Math.abs(sum - Number(total)) < 0.005;
  return (
    <span className="sum-check num">
      <span>Jumlah rincian <b>{rupiah(sum)}</b> · total {rupiah(total || null)}{" "}
        <span className={`chip ${match ? "ok" : "warn"}`}>{match ? "cocok" : "tidak cocok"}</span></span>
      {!match && onMatch && (
        <button type="button" className="btn sm" onClick={onMatch}
                title="Total invoice diisi sama dengan jumlah rincian. Pastikan sesuai dengan total di invoice, lalu simpan.">
          <Equal /> Samakan total dengan jumlah rincian
        </button>
      )}
    </span>
  );
}

function DismissDuplicate({ id, onDone }: { id: string; onDone: (d: DocumentDetail) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn" onClick={() => setOpen(true)}>Tandai bukan duplikat</button>
      {open && (
        <ReasonModal title="Tandai bukan duplikat" label="Alasan (wajib, tercatat di jejak audit)"
                     placeholder="mis. Tagihan bulan berbeda, sudah dikonfirmasi ke vendor." submitLabel="Tandai"
                     onClose={() => setOpen(false)}
                     onSubmit={async (reason) => {
                       const next = await api.post<DocumentDetail>(`/documents/${id}/dismiss-duplicate`, { reason });
                       setOpen(false);
                       onDone(next);
                     }} />
      )}
    </>
  );
}

/** Kartu mode isi manual: AI dimatikan atau bermasalah, jadi data invoice diisi PIC dari file bukti.
 *  Dokumen tetap draf yang bisa diproses seperti biasa, bukan dokumen rusak. */
function ManualEntryCard({ doc, canEdit, canRetry, onRetry, onStart }: {
  doc: DocumentDetail; canEdit: boolean; canRetry: boolean; onRetry: () => void; onStart?: () => void;
}) {
  const m = doc.ai_manual!;
  const missing = doc.issues.some((i) => i.code === "MISSING_EVIDENCE");
  const off = m.status === "off";
  const Icon = off ? PenLine : CloudOff;
  if (!canEdit) {
    return (
      <Alert kind="info">
        Data {m.files.length > 1 || doc.files.length > 1 ? `bukti ${m.files.join(", ")}` : "invoice ini"} diisi manual oleh PIC
        karena AI {off ? "sedang dimatikan" : "tidak berhasil membacanya"}. Cocokkan datanya dengan file bukti di panel kiri.
      </Alert>
    );
  }
  return (
    <section className={`card manual-card ${missing ? "" : "done"}`} aria-live="polite">
      <div className="manual-head">
        <span className="manual-ic" aria-hidden="true"><Icon /></span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <span className="ai-eyebrow">{off ? "Mode isi manual" : "AI sedang bermasalah"}</span>
          <h2>{missing ? "Isi data invoice secara manual" : "Data sudah diisi manual"}</h2>
        </div>
      </div>
      <p>{missing ? m.message : "Data bukti yang tidak terbaca AI sudah Anda lengkapi. Lanjutkan seperti biasa: pilih pajak, cek simulasi voucher, lalu kirim ke reviewer."}</p>
      {missing && (
        <ol className="manual-steps">
          <li>Buka file bukti di pratinjau{doc.files.length > 1 ? " (pilih tab bukti yang ditandai pensil)" : ""}.</li>
          <li>Isi informasi utama, rincian barang/jasa, dan data pembayaran, lalu simpan.</li>
          <li>Pilih pajak dan kirim ke reviewer seperti biasa.</li>
        </ol>
      )}
      {(missing || canRetry) && (
        <div className="actions">
          {missing && <button className="btn primary" onClick={onStart ?? (() => jumpTo("data"))}><PenLine /> Mulai isi data</button>}
          {canRetry && !off && <button className="btn" onClick={onRetry}><RotateCcw /> Coba baca ulang dengan AI</button>}
        </div>
      )}
    </section>
  );
}

const PAYEE_STATE: Record<string, { label: string; tone: string }> = {
  VERIFIED: { label: "terverifikasi", tone: "ok" },
  MISMATCH: { label: "tidak cocok", tone: "bad" },
  UNVERIFIED: { label: "belum terverifikasi", tone: "warn" },
  MISSING: { label: "rekening kosong", tone: "gray" },
};

/** Pemeriksaan rekening tujuan: satu rekening = kotak status; beberapa rekening = tabel pembayaran per rekening.
 *  Pintasan: PIC mendaftarkan/memperbarui rekening vendor (hanya pencatatan, pengajuan tetap berjalan), Finance
 *  Reviewer memverifikasi rekening vendor (SoD tetap berlaku). */
function PaymentChecks({ doc, file, editing = false, disabled = false, onChange }: {
  doc: DocumentDetail; file?: DocumentFile; editing?: boolean; disabled?: boolean;
  onChange: (d: DocumentDetail, n?: Notice) => void;
}) {
  const { has } = useAuth();
  const [registering, setRegistering] = useState<{ payee: Payee; vendor: Vendor | null } | null>(null);
  const [verifying, setVerifying] = useState<Vendor | null>(null);
  const [error, setError] = useState<string | null>(null);
  const payees = doc.payees ?? [];
  // Konfirmasi PIC dari pengajuan lama (sebelum perbedaan vendor menjadi pengingat saja)
  const ack = doc.acknowledgements?.VENDOR_MISMATCH;
  const canRegister = editing && has("PIC_KLIEN", "INTAKE_SUPPORT");
  const canVerify = !editing && has("FINANCE_REVIEWER") && doc.status === "READY_FOR_REVIEW";
  const refresh = async (text: string) => onChange(await api.get<DocumentDetail>(`/documents/${doc.id}`), { kind: "ok", text });
  const loadVendor = async (vendorId: string) => {
    setError(null);
    try { return await api.get<Vendor>(`/vendors/${vendorId}`); } catch (e) { setError((e as Error).message); return null; }
  };

  const actions = (p: Payee) => {
    if (canRegister && !p.vendor_id && p.vendor_name) {
      return <button className="btn sm" disabled={disabled} title={disabled ? "Simpan perubahan data dulu" : undefined}
                     onClick={() => setRegistering({ payee: p, vendor: null })}><UserPlus /> Daftarkan rekening vendor</button>;
    }
    if (canRegister && p.vendor_id && p.state === "UNVERIFIED" && p.reference_matches) {
      return <small className="muted">Rekening sudah tercatat di Data Referensi · menunggu verifikasi Finance Reviewer</small>;
    }
    if (canRegister && p.vendor_id && (p.state === "UNVERIFIED" || p.state === "MISMATCH")) {
      return <button className="btn sm" disabled={disabled} title={disabled ? "Simpan perubahan data dulu" : undefined}
                     onClick={async () => { const v = await loadVendor(p.vendor_id!); if (v) setRegistering({ payee: p, vendor: v }); }}>
        <PenLine /> Perbarui rekening vendor</button>;
    }
    if (canVerify && p.vendor_id && !p.vendor_verified) {
      return <button className="btn sm" onClick={async () => { const v = await loadVendor(p.vendor_id!); if (v) setVerifying(v); }}>
        <ShieldCheck /> Verifikasi rekening vendor ini</button>;
    }
    return null;
  };

  if (!doc.account_check || doc.account_check.state === "NOT_APPLICABLE" || doc.account_check.state === "OFF") return null;
  const single = payees.length <= 1;
  const mine = file ? payees.find((p) => p.invoices.includes(file.position)) : undefined;
  return (
    <>
      {error && <Alert>{error}</Alert>}
      {single
        ? <AccountCheckBox check={doc.account_check} actions={payees[0] && actions(payees[0])} />
        : (
          <div className="payees">
            <div className="section-title" style={{ marginTop: 4 }}>Pembayaran per rekening ({payees.length})</div>
            <ul className="payee-list">
              {payees.map((p, n) => {
                const st = PAYEE_STATE[p.state] ?? { label: p.state, tone: "gray" };
                const act = actions(p);
                return (
                  <li key={n} className={mine === p ? "current" : undefined}>
                    <div className="payee-main">
                      <b>{p.vendor_name ?? "Vendor tanpa nama"}</b>
                      <span className="mono">{p.account_no ?? "-"}</span>
                      <small className="muted">{p.bank_name ?? "-"}{p.account_name && ` · a.n. ${p.account_name}`} · bukti {p.invoices.join(", ")}
                        {p.source === "PIC" && " · rekening diisi PIC"}</small>
                    </div>
                    <div className="payee-side">
                      <b className="num">{rupiah(p.net)}</b>
                      <span className={`chip ${st.tone}`} title={p.message}>{st.label}</span>
                    </div>
                    {act && <div className="payee-act">{act}</div>}
                  </li>
                );
              })}
            </ul>
            {doc.account_check.state === "MISMATCH" && <AccountCheckBox check={doc.account_check} />}
          </div>
        )}
      {ack && (
        <Alert kind="info">
          Beberapa vendor/rekening dalam satu voucher dikonfirmasi oleh <b>{ack.by}</b> ({waktu(ack.at)}): “{ack.reason}”
        </Alert>
      )}
      {registering && (
        <VendorModal vendor={registering.vendor} clientId={doc.client.id}
                     prefill={registering.vendor
                       ? { bank_name: registering.payee.bank_name, account_no: registering.payee.account_no, account_name: registering.payee.account_name }
                       : { name: registering.payee.vendor_name, bank_name: registering.payee.bank_name,
                           account_no: registering.payee.account_no, account_name: registering.payee.account_name }}
                     intro={<Alert kind="info">
                       Data diisi dari invoice. Ini hanya pencatatan ke Data Referensi untuk rekap: pengajuan voucher tetap berjalan seperti
                       biasa. Rekening baru dianggap terverifikasi setelah dicek Finance Reviewer.
                       {registering.vendor?.verified_at && " Mengubah data bank vendor yang sudah terverifikasi membuatnya perlu diverifikasi ulang."}
                     </Alert>}
                     onClose={() => setRegistering(null)}
                     onDone={async (v) => {
                       setRegistering(null);
                       await refresh(`Rekening ${v.name} tercatat di Data Referensi dan menunggu verifikasi Finance Reviewer.`);
                     }} />
      )}
      {verifying && (
        <VerifyVendorModal vendor={verifying} onClose={() => setVerifying(null)}
                           onDone={async () => { setVerifying(null); await refresh(`Rekening ${verifying.name} terverifikasi.`); }} />
      )}
    </>
  );
}

function ReasonModal({ title, label, placeholder, submitLabel, intro, onClose, onSubmit }: {
  title: string; label: string; placeholder: string; submitLabel: string; intro?: ReactNode;
  onClose: () => void; onSubmit: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const valid = reason.trim().length >= 5;
  return (
    <Modal title={title} onClose={onClose}>
      {intro}
      {error && <Alert>{error}</Alert>}
      <div className="field">
        <label htmlFor="reason">{label}</label>
        <textarea id="reason" className="input" autoFocus value={reason} placeholder={placeholder} maxLength={1000}
                  onChange={(e) => setReason(e.target.value)} />
        <small>Minimal 5 karakter.</small>
      </div>
      <div className="actions" style={{ justifyContent: "flex-end" }}>
        <button className="btn" onClick={onClose}>Batal</button>
        <button className="btn primary" disabled={!valid || busy} onClick={async () => {
          setBusy(true);
          try { await onSubmit(reason.trim()); } catch (e) { setError((e as Error).message); setBusy(false); }
        }}>{submitLabel}</button>
      </div>
    </Modal>
  );
}

/** Saran nama vendor dari data referensi klien untuk kolom nama vendor (datalist). */
function VendorOptions({ clientId }: { clientId: string }) {
  const vendors = useApi(() => api.get<Vendor[]>("/vendors", { client_id: clientId }), [clientId]);
  return <datalist id="vendor-options">{vendors.data?.map((v) => <option key={v.id} value={v.name} />)}</datalist>;
}

/** Rentang halaman bukti dari PDF unggahan (Tahap 15): satu PDF bisa berisi beberapa invoice. PIC bisa mengubah
 *  rentang halaman, menambah bukti dari halaman yang terlewat AI, atau menghapus bukti yang keliru. */
function BuktiPages({ doc, file, busy, dirty, onPos, onChange, onNotice, onAdd }: {
  doc: DocumentDetail; file: DocFile; busy: boolean; dirty: boolean; onPos: (p: number) => void;
  onChange: (d: DocumentDetail, n?: Notice) => void; onNotice: (n: Notice) => void; onAdd: () => void;
}) {
  const [modal, setModal] = useState<"pages" | null>(null);
  const pages = file.upload_pages ?? file.page_count;
  const from = file.page_from ?? 1;
  const to = file.page_to ?? pages;
  const label = from === to ? `hal. ${from}` : `hal. ${from}–${to}`;
  const guard = async () => !dirty || askConfirm({
    title: "Perubahan belum disimpan", danger: true, okLabel: "Lanjutkan tanpa menyimpan",
    body: "Perubahan pada bukti ini belum disimpan dan akan hilang.",
  });

  async function remove() {
    if (!(await guard()) || !(await askConfirm({
      title: `Hapus bukti ${file.position}?`, danger: true, okLabel: "Hapus bukti",
      body: <>Bukti {file.position} ({file.original_filename}) dihapus dari voucher ini. Halaman PDF-nya tetap dilampirkan bila
        masih dipakai bukti lain.</>,
    }))) return;
    try {
      const next = await api.del<DocumentDetail>(`/documents/${doc.id}/files/${file.position}`);
      onPos(Math.min(file.position, next.files.length));
      onChange(next, { kind: "ok", text: `Bukti ${file.position} dihapus.` });
    } catch (e) { onNotice({ kind: "error", text: (e as Error).message }); }
  }

  return (
    <div className="bukti-pages">
      <span className="muted">Halaman bukti: <b>{label}</b> dari {pages} hal. {file.upload_name ?? file.original_filename}</span>
      <div className="actions">
        {pages > 1 && <button type="button" className="btn sm" disabled={busy} onClick={async () => { if (await guard()) setModal("pages"); }}><ListOrdered /> Ubah halaman</button>}
        <button type="button" className="btn sm" disabled={busy} onClick={onAdd}><Plus /> Tambah bukti</button>
        {doc.files.length > 1 && <button type="button" className="btn ghost sm" disabled={busy} onClick={remove}><Trash2 /> Hapus bukti</button>}
      </div>
      {modal && (
        <PageRangeModal doc={doc} file={file} add={false} pages={pages} start={{ from, to }}
                        onClose={() => setModal(null)}
                        onSaved={(next, position, text) => { setModal(null); if (position) onPos(position); onChange(next, { kind: "ok", text }); }} />
      )}
    </div>
  );
}

/** Tahap 21: tambah bukti di draf. Unggah file baru (dibaca AI atau diisi sendiri), atau ambil dari halaman PDF yang
 *  sudah diunggah (alur lama "Tambah bukti"). */
function AddProofModal({ doc, file, onClose, onSaved }: {
  doc: DocumentDetail; file: DocFile; onClose: () => void;
  onSaved: (next: DocumentDetail, position: number | null, notice: Notice) => void;
}) {
  const [source, setSource] = useState<"upload" | "pages">("upload");
  const [files, setFiles] = useState<File[]>([]);
  const [readAi, setReadAi] = useState(doc.ai_enabled !== false);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const pages = file.upload_pages ?? file.page_count;
  const add = (list: FileList | null) => setFiles((fs) => [...fs, ...Array.from(list ?? [])]);

  async function upload() {
    setBusy(true); setError(null);
    const form = new FormData();
    files.forEach((f) => form.append("files", f));
    form.set("read_ai", String(readAi));
    try {
      const next = await api.post<DocumentDetail>(`/documents/${doc.id}/uploads`, form);
      const first = doc.files.length + 1;
      onSaved(next, readAi ? null : first, {
        kind: readAi ? "info" : "ok",
        text: readAi ? `${files.length} bukti ditambahkan. AI sedang membacanya; bukti lain tidak berubah.`
          : `${files.length} bukti ditambahkan sebagai bukti ${first}${files.length > 1 ? `–${first + files.length - 1}` : ""}. Isi datanya.`,
      });
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }

  if (source === "pages") {
    return (
      <PageRangeModal doc={doc} file={file} add pages={pages} start={{ from: file.page_to ?? pages, to: file.page_to ?? pages }}
                      onClose={onClose} onSaved={(next, position, text) => onSaved(next, position, { kind: "ok", text })} />
    );
  }
  return (
    <Modal title="Tambah bukti" onClose={onClose}>
      <div className="seg" role="radiogroup" aria-label="Sumber bukti">
        <button type="button" role="radio" aria-checked className="active">Unggah file baru</button>
        <button type="button" role="radio" aria-checked={false} onClick={() => setSource("pages")}>Ambil dari halaman PDF yang ada</button>
      </div>
      {error && <Alert>{error}</Alert>}
      {files.length > 0 && (
        <ul className="file-list">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`}>
              <FileText /><span className="name">{f.name}</span>
              <button type="button" className="btn ghost sm icon-btn" aria-label={`Hapus ${f.name}`} disabled={busy}
                      onClick={() => setFiles(files.filter((_, n) => n !== i))}><X /></button>
            </li>
          ))}
        </ul>
      )}
      <div className={`drop ${over ? "over" : ""}`} onClick={() => input.current?.click()} role="button" tabIndex={0}
           onKeyDown={(e) => e.key === "Enter" && input.current?.click()}
           onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
           onDrop={(e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}>
        <UploadCloud />
        <div style={{ marginTop: 6 }}>Seret file PDF atau foto bukti ke sini atau <b>ketuk untuk memilih</b></div>
        <small className="muted">Mis. kuitansi biaya admin yang menyusul. Bukti baru ditaruh di urutan terakhir; data bukti lain tidak berubah.</small>
      </div>
      <input ref={input} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      <label className="toggle">
        <input type="checkbox" checked={readAi} disabled={doc.ai_enabled === false} onChange={(e) => setReadAi(e.target.checked)} />
        Baca dengan AI <span className="muted">· {doc.ai_enabled === false ? "AI sedang tidak aktif, isi datanya sendiri" : "hanya bukti baru yang dibaca"}</span>
      </label>
      <div className="actions" style={{ justifyContent: "flex-end" }}>
        <button type="button" className="btn" onClick={onClose} disabled={busy}>Batal</button>
        <button type="button" className="btn primary" disabled={busy || !files.length} onClick={upload}>
          <UploadCloud /> {busy ? "Mengunggah…" : `Tambahkan ${files.length || ""} bukti`}
        </button>
      </div>
    </Modal>
  );
}

function PageRangeModal({ doc, file, add, pages, start, onClose, onSaved }: {
  doc: DocumentDetail; file: DocFile; add: boolean; pages: number; start: { from: number; to: number };
  onClose: () => void; onSaved: (d: DocumentDetail, position: number | null, text: string) => void;
}) {
  const [from, setFrom] = useState(String(start.from));
  const [to, setTo] = useState(String(start.to));
  const [readAi, setReadAi] = useState(doc.ai_enabled !== false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const a = Number(from), b = Number(to);
  const valid = Number.isInteger(a) && Number.isInteger(b) && a >= 1 && a <= b && b <= pages;

  async function save() {
    setBusy(true);
    setError(null);
    try {
      if (add) {
        const next = await api.post<DocumentDetail>(`/documents/${doc.id}/files`,
          { source_position: file.position, page_from: a, page_to: b, read_ai: readAi });
        const created = next.files.find((f) => f.upload_name === (file.upload_name ?? file.original_filename)
          && f.page_from === a && f.page_to === b && !doc.files.some((o) => o.original_filename === f.original_filename));
        onSaved(next, created?.position ?? null, readAi ? "Bukti ditambahkan. AI sedang membaca bukti baru." : "Bukti ditambahkan. Isi datanya dari file bukti.");
      } else {
        const next = await api.put<DocumentDetail>(`/documents/${doc.id}/files/${file.position}/pages`, { page_from: a, page_to: b });
        onSaved(next, null, "Halaman bukti diperbarui.");
      }
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal title={add ? "Tambah bukti dari halaman PDF" : `Ubah halaman bukti ${file.position}`} onClose={onClose}>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        {add ? "Pakai bila AI melewatkan invoice/struk. Bukti baru diambil dari" : "Halaman yang dipakai bukti ini dari"}{" "}
        <b>{file.upload_name ?? file.original_filename}</b> ({pages} hal.). Sertakan lampirannya, mis. rincian dan Faktur Pajak.
        {add && " Beberapa struk dalam satu halaman: tambahkan bukti dengan halaman yang sama."}
      </p>
      {error && <Alert>{error}</Alert>}
      <div className="grid-2">
        <div className="field">
          <label htmlFor="pg-from">Dari halaman</label>
          <input id="pg-from" className="input" type="number" min={1} max={pages} value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="pg-to">Sampai halaman</label>
          <input id="pg-to" className="input" type="number" min={1} max={pages} value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>
      {!valid && <small className="error-text">Pilih halaman 1 sampai {pages}; halaman awal tidak boleh setelah halaman akhir.</small>}
      {add && doc.ai_enabled !== false && (
        <label className="toggle"><input type="checkbox" checked={readAi} onChange={(e) => setReadAi(e.target.checked)} />
          Baca dengan AI (bukti lain tidak dibaca ulang)</label>
      )}
      <div className="actions" style={{ justifyContent: "flex-end" }}>
        <button className="btn" onClick={onClose}>Batal</button>
        <button className="btn primary" disabled={!valid || busy} onClick={save}>{add ? "Tambah bukti" : "Simpan halaman"}</button>
      </div>
    </Modal>
  );
}

const KIND_TITLE = { PENGAJU: "Diajukan oleh", PENYETUJU: "Disetujui oleh" } as const;

/** Penanda tangan yang akan dicetak di voucher; PIC/Intake bisa mengubah profil pengaju (nama, jabatan, perusahaan/unit,
 *  tanda tangan) dan pemberi persetujuan sebelum voucher terbit. */
function SignersPanel({ doc, onChange }: { doc: DocumentDetail; onChange: (d: DocumentDetail) => void }) {
  const { has } = useAuth();
  const [editing, setEditing] = useState(false);
  const [signing, setSigning] = useState(false);
  const [ids, setIds] = useState<string[]>([]);
  const [initial, setInitial] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pengaju = doc.signers.find((s) => s.kind === "PENGAJU");
  const currentSource: SubmitterSource = pengaju?.source === "PIC" ? "PIC" : "MANUAL";
  const current = {
    name: pengaju?.name ?? doc.on_behalf_of ?? doc.uploaded_by,
    position: pengaju?.position ?? "", company: pengaju?.company ?? "",
  };
  const [source, setSource] = useState<SubmitterSource>(currentSource);
  const [profile, setProfile] = useState(current);
  const locked = doc.status === "AMIGA_REVIEWED" || doc.status === "SENT_TO_CLIENT" || doc.status === "CANCELLED";
  const canEdit = has("PIC_KLIEN", "INTAKE_SUPPORT") && !locked;
  const sigVersion = doc.submitter_signature ? doc.updated_at : null;
  const signature = doc.submitter_signature
    ? <SignatureImage path={`/documents/${doc.id}/submitter-signature`} version={sigVersion} alt="Tanda tangan pengaju" />
    : <span className="sig-empty">Tanda tangan pengaju: belum ada (diisi basah)</span>;

  async function open() {
    const list = await api.get<Signatory[]>("/signatories", { client_id: doc.client.id });
    // Urutan kotak "Disetujui oleh" saat ini, dicocokkan dari nama + jabatan
    setInitial(doc.signers.filter((x) => x.kind === "PENYETUJU")
      .map((x) => list.find((s) => s.full_name === x.name && s.position === x.position)?.id)
      .filter((id): id is string => Boolean(id)));
    setSource(currentSource);
    setProfile(currentSource === "PIC" ? { name: "", position: "", company: "" } : current);
    setEditing(true);
  }

  async function save() {
    setError(null);
    const changed = source !== currentSource || (source === "MANUAL" && (profile.name.trim() !== current.name
      || profile.position.trim() !== current.position || profile.company.trim() !== current.company));
    if (changed && source === "MANUAL" && !profile.name.trim()) { setError("Isi nama pengaju."); return; }
    try {
      onChange(await api.put<DocumentDetail>(`/documents/${doc.id}/signers`, {
        signatory_ids: ids,
        ...(changed && (source === "PIC" ? { submitter_source: "PIC" } : {
          submitter_source: "MANUAL", submitter_name: profile.name.trim(), submitter_position: profile.position.trim(),
          submitter_company: profile.company.trim() })),
      }));
      setEditing(false);
    } catch (e) { setError((e as Error).message); }
  }

  async function removeSignature() {
    setError(null);
    try { onChange(await api.del<DocumentDetail>(`/documents/${doc.id}/submitter-signature`)); }
    catch (e) { setError((e as Error).message); }
  }

  return (
    <section className="card panel">
      <div className="panel-head">
        <div><h2>Penanda tangan voucher</h2><p>{doc.status === "CANCELLED" ? "Pengajuan dibatalkan." : locked ? "Sudah tercetak di voucher." : "Dicetak di kotak tanda tangan voucher."}</p></div>
        {canEdit && !editing && <button className="btn sm" onClick={open}>Ubah</button>}
      </div>
      {error && <Alert>{error}</Alert>}
      {editing && initial ? (
        <>
          <div className="section-title">Diajukan oleh</div>
          <div className="submitter-profile">
            <SourceToggle value={source} onChange={setSource} />
            {source === "PIC" ? (
              currentSource === "PIC"
                ? <LockedProfileView pic={{ ...current, signature }} accountLink={has("PIC_KLIEN")} />
                : <p className="muted" style={{ margin: 0, fontSize: 13 }}>Diisi dari profil akun PIC Klien (nama, jabatan,
                    perusahaan, dan tanda tangan) saat disimpan.</p>
            ) : (
              <>
                <div className="grid-3">
                  <div className="field">
                    <label htmlFor="edit-submitter">Nama</label>
                    <input id="edit-submitter" className="input" maxLength={200} value={profile.name}
                           onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
                  </div>
                  <div className="field">
                    <label htmlFor="edit-position">Jabatan</label>
                    <input id="edit-position" className="input" maxLength={120} value={profile.position}
                           onChange={(e) => setProfile({ ...profile, position: e.target.value })} />
                  </div>
                  <div className="field">
                    <label htmlFor="edit-company">Perusahaan / unit</label>
                    <input id="edit-company" className="input" maxLength={200} value={profile.company} placeholder={doc.client.name}
                           onChange={(e) => setProfile({ ...profile, company: e.target.value })} />
                  </div>
                </div>
                <small className="muted">Tanda tangan untuk isian manual ditambahkan setelah disimpan.</small>
              </>
            )}
          </div>
          <SignerPicker clientId={doc.client.id} clientName={doc.client.name} initial={initial} onChange={setIds}
                        submitter={source === "MANUAL" ? profile.name.trim() || current.name : current.name} showSubmitter={false} />
          <div className="actions" style={{ justifyContent: "flex-end" }}>
            <button className="btn" onClick={() => setEditing(false)}>Batal</button>
            <button className="btn primary" onClick={save}>Simpan</button>
          </div>
        </>
      ) : !doc.signers.length ? (
        <p className="muted" style={{ margin: 0 }}>Belum dipilih. Kotak tanda tangan klien dicetak kosong untuk diisi manual.</p>
      ) : (
        <dl className="meta">
          {doc.signers.map((s, i) => (
            <Fragment key={i}><dt>{KIND_TITLE[s.kind]}</dt>
              <dd><b>{s.name}</b> {s.position && <span className="muted">· {s.position}</span>}
                {s.company && <span className="muted"> · {s.company}</span>}</dd></Fragment>
          ))}
        </dl>
      )}
      {!editing && (pengaju || canEdit) && (
        <div className="sig-row">
          <div className="sig-box">{signature}</div>
          {canEdit && currentSource === "MANUAL" && (
            <div className="sig-actions">
              <button className="btn sm" onClick={() => setSigning(true)}><PenLine /> {doc.submitter_signature ? "Ganti tanda tangan" : "Tambah tanda tangan"}</button>
              {doc.submitter_signature && <button className="btn ghost sm" onClick={removeSignature}><Trash2 /> Hapus</button>}
            </div>
          )}
          {currentSource === "PIC" && <small className="muted">Diisi PIC Klien: profil dan tanda tangan dari akun PIC.</small>}
        </div>
      )}
      {signing && (
        <SignatureModal title="Tanda tangan pengaju" signer={pengaju?.name ?? current.name} onClose={() => setSigning(false)}
                        onSave={async (image) => {
                          onChange(await api.put<DocumentDetail>(`/documents/${doc.id}/submitter-signature`, { image }));
                          setSigning(false);
                        }} />
      )}
    </section>
  );
}

/** Mode baca AI dan fitur rekening; bisa diganti selama draf atau ada kendala (Tahap 14). */
function OptionsPanel({ doc, onChange, onNotice }: {
  doc: DocumentDetail; onChange: (d: DocumentDetail, n?: Notice) => void; onNotice: (n: Notice) => void;
}) {
  const [busy, setBusy] = useState(false);
  const mode: ExtractionMode = doc.extraction_mode ?? "ITEMIZED";

  async function put(body: { extraction_mode?: ExtractionMode; include_account?: boolean; auto_tax?: boolean }, text: string) {
    setBusy(true);
    try {
      onChange(await api.put<DocumentDetail>(`/documents/${doc.id}/options`, body), { kind: "ok", text });
    } catch (e) {
      onNotice({ kind: "error", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function switchMode(next: ExtractionMode) {
    if (next === mode) return;
    const ask = next === "ITEMIZED"
      ? "AI akan membaca rincian barang/jasa dari setiap bukti. Data utama, uraian, dan pajak tetap. Lanjutkan?"
      : "Rincian barang/jasa disembunyikan dan voucher berisi 1 baris per invoice. Total tetap; pajak per baris perlu dipilih ulang. Lanjutkan?";
    if (!(await askConfirm({ title: next === "ITEMIZED" ? "Ganti ke mode rincian?" : "Ganti ke mode total saja?", body: ask, okLabel: "Ganti mode" }))) return;
    void put({ extraction_mode: next }, next === "ITEMIZED" ? "AI sedang membaca rincian barang/jasa." : "Mode diganti ke total saja.");
  }

  return (
    <section className="card panel">
      <div className="panel-head"><div><h2>Mode AI &amp; fitur</h2><p>Bisa diganti selama pengajuan belum diajukan.</p></div></div>
      <div className="mode-cards" role="radiogroup" aria-label="Mode baca AI">
        {(Object.keys(MODE_INFO) as ExtractionMode[]).map((m) => (
          <label key={m} className={`mode-card${mode === m ? " on" : ""}`}>
            <input type="radio" name="doc-mode" value={m} checked={mode === m} disabled={busy} onChange={() => switchMode(m)} />
            <span className="mode-ic">{m === "TOTAL_ONLY" ? <Receipt /> : <ListOrdered />}</span>
            <span><b>{MODE_INFO[m].title}</b><small>{MODE_INFO[m].desc}</small></span>
          </label>
        ))}
      </div>
      <label className="toggle">
        <input type="checkbox" checked={doc.auto_tax !== false} disabled={busy}
               onChange={(e) => put({ auto_tax: e.target.checked },
                                    e.target.checked ? "Pajak otomatis diaktifkan dan diterapkan ke semua bukti." : "Pajak otomatis dinonaktifkan. Anda dapat mengatur pajak secara manual.")} />
        <span>Atur pajak secara otomatis <span className="muted">· otomatis menerapkan saran pajak sistem ke setiap bukti</span></span>
      </label>
      <label className="toggle">
        <input type="checkbox" checked={Boolean(doc.include_account)} disabled={busy}
               onChange={(e) => put({ include_account: e.target.checked },
                                    e.target.checked ? "Rekening tujuan akan diisi, dicek, dan dicetak di voucher." : "Rekening tujuan tidak dicantumkan di voucher.")} />
        <span>Perlu input rekening tujuan ke voucher</span>
      </label>
    </section>
  );
}

/** Pratinjau voucher (tanpa lampiran) langsung di halaman; dimuat ulang setelah data, pajak, atau penanda tangan disimpan.
 *  Di layar kecil PDF tidak selalu bisa tampil di dalam halaman, jadi tersedia tombol buka di tab baru. */
function VoucherPreview({ doc, stale }: { doc: DocumentDetail; stale: boolean }) {
  const [shown, setShown] = useState(() => window.matchMedia?.("(min-width: 861px)").matches ?? true);
  const version = doc.updated_at + JSON.stringify(doc.files.map((f) => f.data?.tax ?? null)) + JSON.stringify(doc.signers);
  // Versi singkat (hash) supaya pratinjau dimuat ulang hanya bila isinya berubah
  const v = [...version].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7) >>> 0;
  const path = `/documents/${doc.id}/voucher-preview?attachments=false&v=${v}`;

  async function openInTab() {
    const win = window.open("", "_blank");
    try {
      const url = URL.createObjectURL(await api.blob(path));
      if (win) win.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch { win?.close(); }
  }

  return (
    <div className="voucher-preview">
      <div className="section-title" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span>Pratinjau voucher</span>
        <span className="actions">
          <button type="button" className="btn ghost sm" onClick={() => setShown(!shown)}>{shown ? "Sembunyikan" : "Tampilkan"}</button>
          <button type="button" className="btn ghost sm" onClick={openInTab}><ExternalLink /> Buka di tab baru</button>
        </span>
      </div>
      {stale && <small className="warn-text">Simpan perubahan dulu agar pratinjau ikut diperbarui.</small>}
      {shown && <div className="voucher-frame"><PdfFrame path={path} title="Pratinjau voucher" /></div>}
      <small className="muted">Bertanda SIMULASI, tanpa lampiran. Nomor voucher dan tanda tangan penyetuju muncul setelah disetujui.</small>
    </div>
  );
}

/** Buka foto asli (sebelum diubah ke PDF) di tab baru; file butuh token, jadi diunduh sebagai blob. */
function OriginalLink({ docId, position }: { docId: string; position: number }) {
  const [error, setError] = useState(false);
  async function open() {
    const win = window.open("", "_blank");  // dibuka langsung saat diklik supaya tidak diblokir browser
    try {
      const blob = await api.blob(`/documents/${docId}/files/${position}/original`);
      const url = URL.createObjectURL(blob);
      if (win) win.location.href = url; else window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      win?.close();
      setError(true);
    }
  }
  return (
    <button type="button" className="btn ghost sm" onClick={open} title="Foto yang diunggah, sebelum diubah menjadi PDF">
      {error ? "Foto asli tidak tersedia" : "Lihat foto asli"}
    </button>
  );
}
