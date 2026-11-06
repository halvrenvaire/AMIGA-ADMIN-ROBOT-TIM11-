import { Link } from "react-router-dom";
import { AlertTriangle, CalendarClock, CheckCircle2, Circle, ClipboardCheck, FilePen, Hourglass, PlayCircle, X } from "lucide-react";
import type { ReactNode } from "react";
import { api } from "../api";
import { useAuth } from "../auth";
import { daysUntil } from "../format";
import type { DocumentSummary, TelegramStatus } from "../types";
import { startGuide, useGuideMemory } from "./Tour";
import { useApi } from "./ui";

/** Dashboard Tahap 22: "Perlu tindakan Anda" (U22.5) dan "Langkah pertama" untuk PIC baru (U22.1). */
export function ActionCenter() {
  const { user, has } = useAuth();
  const submitter = has("PIC_KLIEN", "INTAKE_SUPPORT");
  const reviewer = has("FINANCE_REVIEWER");
  const lead = has("SERVICE_LEAD");
  const none = () => Promise.resolve([] as DocumentSummary[]);
  // Peran bisa rangkap (mis. Intake Support + Finance Reviewer): kartu setiap peran ditampilkan
  const docs = useApi(() => (submitter ? api.get<DocumentSummary[]>("/documents") : none()), [submitter]);
  const queue = useApi(() => (reviewer ? api.get<DocumentSummary[]>("/documents", { status: "READY_FOR_REVIEW", reviewer_id: user?.id })
    : lead ? api.get<DocumentSummary[]>("/documents", { status: "READY_FOR_REVIEW" }) : none()), [user?.id]);
  const problems = useApi(() => (lead && !reviewer ? api.get<DocumentSummary[]>("/documents", { status: "EXCEPTION" }) : none()), [lead]);
  if (!user || !docs.data || !queue.data) return null;

  const list = docs.data;
  const ready = queue.data;
  const count = (s: string) => list.filter((d) => d.status === s).length;
  const urgent = (ds: DocumentSummary[]) => ds.filter((d) => { const n = daysUntil(d.due_date); return n !== null && n <= 1; }).length;

  const cards: Todo[] = [];
  if (submitter) {
    cards.push(
      { icon: <FilePen />, n: count("DRAFT"), label: "Draf belum diajukan", note: "Periksa data dan pajak, lalu ajukan", to: "/pengajuan?status=DRAFT", tone: "teal" },
      { icon: <AlertTriangle />, n: count("EXCEPTION"), label: "Ada kendala atau dikembalikan", note: "Baca alasannya, perbaiki, ajukan lagi", to: "/pengajuan?status=EXCEPTION", tone: "pink" },
      { icon: <Hourglass />, n: count("READY_FOR_REVIEW"), label: "Sedang ditinjau", note: "Menunggu Finance Reviewer, tidak perlu tindakan", to: "/pengajuan?status=READY_FOR_REVIEW", tone: "gray", info: true },
    );
  }
  if (reviewer) {
    cards.push(
      { icon: <ClipboardCheck />, n: ready.length, label: "Menunggu tinjauan Anda", note: "Dahulukan tenggat terdekat", to: "/peninjauan", tone: "teal" },
      { icon: <CalendarClock />, n: urgent(ready), label: "Tenggat besok, hari ini, atau lewat", note: "Tinjau lebih dulu", to: "/peninjauan", tone: "pink" },
    );
  } else if (lead) {
    cards.push(
      { icon: <ClipboardCheck />, n: ready.length, label: "Siap ditinjau", note: "Pantau beban reviewer", to: "/antrean?status=READY_FOR_REVIEW", tone: "teal" },
      { icon: <CalendarClock />, n: urgent(ready), label: "Tenggat dekat atau lewat", note: "Alihkan bila reviewer penuh", to: "/antrean?status=READY_FOR_REVIEW", tone: "pink" },
      { icon: <AlertTriangle />, n: problems.data?.length ?? 0, label: "Ada kendala", note: "Menunggu perbaikan PIC", to: "/antrean?status=EXCEPTION", tone: "gray", info: true },
    );
  }
  if (!cards.length) return null;
  const allClear = cards.every((c) => c.info || c.n === 0);

  return (
    <>
      {submitter && <FirstSteps docs={list} />}
      <section className="todo" aria-labelledby="todo-h">
        <h2 id="todo-h">Perlu tindakan Anda</h2>
        {allClear && <p className="muted todo-clear"><CheckCircle2 size={16} aria-hidden="true" /> Semua beres: tidak ada dokumen yang menunggu tindakan Anda.</p>}
        <div className="todo-cards">
          {cards.map((c) => (
            <Link key={c.label} to={c.to} className={`card todo-card ${c.tone}${c.n === 0 ? " zero" : ""}`}>
              <span className="todo-ic" aria-hidden="true">{c.icon}</span>
              <span className="todo-text"><b className="num">{c.n}</b><span>{c.label}</span><small>{c.n === 0 && !c.info ? "Tidak ada" : c.note}</small></span>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}

interface Todo { icon: ReactNode; n: number; label: string; note: string; to: string; tone: string; info?: boolean }

/** Daftar "Langkah pertama" untuk PIC Klien / Intake Support; tercentang otomatis dari data akun. */
function FirstSteps({ docs }: { docs: DocumentSummary[] }) {
  const { user, has } = useAuth();
  const { memory, update } = useGuideMemory();
  const tg = useApi(() => api.get<TelegramStatus>("/auth/me/telegram").catch(() => null), []);
  if (!user || memory.hideFirstSteps) return null;
  const pic = has("PIC_KLIEN");
  const items: { done: boolean; label: string; note: string; action: ReactNode; optional?: boolean }[] = [
    { done: memory.seen.includes("P1"), label: "Tonton panduan membuat pengajuan", note: "± 3 menit, menyorot isian satu per satu",
      action: <button type="button" className="btn sm" onClick={() => startGuide("P1")}><PlayCircle /> Putar</button> },
    ...(pic ? [
      { done: Boolean(user.submitter_profile?.position), label: "Lengkapi profil \"Diajukan oleh\"", note: "Jabatan dan perusahaan/unit yang dicetak di voucher",
        action: <Link className="btn sm" to="/akun">Buka akun</Link> },
      { done: Boolean(user.signature_updated_at), label: "Buat tanda tangan elektronik", note: "Dicetak otomatis di kotak Diajukan oleh",
        action: <Link className="btn sm" to="/akun">Buat</Link> },
    ] : []),
    { done: docs.some((d) => d.uploaded_by === user.full_name || d.on_behalf_of === user.full_name), label: "Buat voucher pertama", note: "Unggah invoice, AI membaca totalnya",
      action: <Link className="btn sm primary" to="/unggah">Buat voucher</Link> },
    ...(tg.data?.configured ? [{ done: tg.data.linked, label: "Hubungkan bot Telegram", note: "Opsional: unggah dan cek status dari HP", optional: true,
      action: <Link className="btn sm" to="/akun">Hubungkan</Link> }] : []),
  ];
  const required = items.filter((i) => !i.optional);
  const done = items.filter((i) => i.done).length;
  if (required.every((i) => i.done)) return null;
  return (
    <section className="card panel first-steps" aria-labelledby="first-h">
      <div className="panel-head">
        <div>
          <h2 id="first-h">Langkah pertama</h2>
          <p>{done} dari {items.length} selesai · daftar ini hilang sendiri setelah semuanya beres</p>
        </div>
        <button type="button" className="btn ghost sm" onClick={() => update((m) => ({ ...m, hideFirstSteps: true }))}><X /> Sembunyikan</button>
      </div>
      <div className="guide-progress" aria-hidden="true"><i style={{ width: `${(done / items.length) * 100}%` }} /></div>
      <ol className="first-list">
        {items.map((i) => (
          <li key={i.label} className={i.done ? "done" : ""}>
            {i.done ? <CheckCircle2 className="ok-text" aria-label="selesai" /> : <Circle aria-label="belum" />}
            <span><b>{i.label}</b>{i.optional && <span className="chip gray">opsional</span>}<small>{i.note}</small></span>
            {!i.done && i.action}
          </li>
        ))}
      </ol>
    </section>
  );
}
