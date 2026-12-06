import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { BookOpen, CircleHelp, Compass, Info, Keyboard, PlayCircle, RotateCcw, Workflow, X } from "lucide-react";
import { api } from "../api";
import { useAuth } from "../auth";
import { ROLE_LABEL, STATUS_LABEL } from "../format";
import type { DocumentSummary, Role } from "../types";
import {
  ACTION_LABEL, GUIDES, REVIEWERS, SHORTCUTS, STATUS_HELP, SUBMITTERS, firstGuide, forRoles,
  type Guide, type Step,
} from "./guides";
import { Modal } from "./ui";

/** Tutorial di dalam aplikasi. Tahap 19: tombol ? memutar tutorial halaman yang sedang dibuka. Tahap 22: panduan per
 *  peran yang bisa pindah halaman dan membuka tab form, Pusat Panduan untuk memutar ulang, kartu sambutan pertama kali,
 *  dan tombol ⓘ yang memutar panduan mulai dari langkah terkait. Isi panduan ada di `guides.ts`. */

// --- Tutorial per halaman (Tahap 19, diperbarui Tahap 22) ---

interface PageTour { match: RegExp; name: string; steps: Step[] }

const PAGE_TOURS: PageTour[] = [
  {
    match: /^\/unggah/, name: "Pembuatan voucher",
    steps: [
      { title: "Membuat pengajuan voucher", body: "Isi data pengajuan, unggah invoice, lalu simpan draf. AI membaca total dan menyarankan pajak; Anda memeriksanya di halaman berikutnya." },
      { target: "#client", action: "isi", title: "Klien", body: "Perusahaan yang mengajukan voucher." },
      { target: "[data-tour=submitter]", action: "isi", title: "Diajukan oleh", body: "Nama, jabatan, dan tanda tangan pengaju yang dicetak di voucher." },
      { target: ".mode-cards", action: "klik", title: "Mode baca AI", body: "Total saja (bawaan) atau Rincian per barang/jasa." },
      { target: "[data-tour=upload-method]", action: "klik", title: "Cara hitung Pajak", body: "Dikurangi atau ditambahkan, berlaku untuk semua bukti. Bisa diubah di draf." },
      { target: ".drop", action: "isi", title: "File bukti", body: "PDF atau foto invoice. Satu PDF boleh berisi beberapa invoice." },
      { target: ".upload-form .actions .btn.primary", action: "klik", real: true, title: "Simpan draf & lanjutkan", body: "AI mulai membaca dan Anda dibawa ke halaman draf." },
    ],
  },
  {
    match: /^\/dokumen\/[^/]+$/, name: "Detail dokumen",
    steps: [
      { title: "Halaman detail dokumen", body: "Bukti asli di samping, data per bukti di form bertab, dan total selalu terlihat di bawah." },
      { target: ".ws-pdf, .proof-float", action: "periksa", title: "Bukti asli", body: "Berdampingan, pop up, atau jendela terpisah. F2 menampilkan atau menyembunyikan." },
      { target: ".ws-files", action: "klik", title: "Tab bukti", body: "Satu tab per bukti dengan penanda lengkap / belum dilihat. Alt+← / Alt+→ untuk pindah." },
      { target: ".ws-files .tab-add", action: "klik", real: true, title: "Tambah bukti", body: "Unggah file baru atau ambil halaman dari PDF yang ada.", roles: SUBMITTERS },
      { target: ".ws-tabs-row", action: "info", title: "Bagian form", body: "Data & rincian, Pajak, Tabel voucher, Lampiran, Penanda tangan & opsi, Info & kendala. Titik merah = belum lengkap." },
      { target: ".gap-btn", action: "klik", title: "Kelengkapan", body: "Daftar hal yang belum lengkap. Klik Perbaiki untuk langsung ke kolomnya.", roles: SUBMITTERS },
      { target: ".ws-footer", action: "periksa", title: "Total dan tombol utama", body: "Total dihitung ulang saat mengetik. Simpan, simulasi, dan ajukan (atau Setujui/Kembalikan untuk reviewer) selalu terlihat." },
      { target: "[data-tour=fullscreen]", action: "klik", title: "Layar penuh", body: "Sembunyikan sidebar dan topbar. Esc untuk keluar." },
    ],
  },
  {
    match: /^\/antrean/, name: "Dashboard antrean",
    steps: [
      { target: ".status-strip", action: "klik", title: "Saring menurut status", body: "Klik status untuk menampilkan dokumen dengan status itu saja." },
      { target: ".filters", action: "isi", title: "Filter", body: "Saring menurut klien, reviewer, atau kata kunci." },
      { target: "table.docs", action: "periksa", title: "Daftar dokumen", body: "Urutan bawaan menurut tenggat. Klik Request ID untuk membuka dokumen." },
      { target: ".load-panel", action: "periksa", title: "Beban reviewer", body: "Jumlah dokumen yang sedang ditangani setiap Finance Reviewer.", roles: ["SERVICE_LEAD"] },
    ],
  },
  {
    match: /^\/(pengajuan|peninjauan|voucher|riwayat|cari)/, name: "Daftar dokumen",
    steps: [
      { target: ".filters", action: "isi", title: "Filter", body: "Saring daftar menurut status, klien, atau kata kunci." },
      { target: "table.docs, table.table", action: "periksa", title: "Daftar", body: "Klik judul kolom untuk mengurutkan. Arahkan kursor ke status untuk melihat artinya." },
    ],
  },
  {
    match: /^\/dashboard/, name: "Dashboard",
    steps: [
      { target: ".todo-cards", action: "klik", title: "Perlu tindakan Anda", body: "Dokumen yang menunggu Anda hari ini. Klik untuk membuka daftarnya." },
      { target: ".first-steps", action: "klik", title: "Langkah pertama", body: "Hal yang perlu disiapkan sebelum voucher pertama. Tercentang otomatis.", roles: SUBMITTERS },
      { target: ".kpi-status", action: "klik", title: "Dokumen per status", body: "Klik salah satu untuk membuka daftarnya." },
      { target: ".content .card.panel", action: "periksa", title: "Ringkasan kinerja", body: "Grafik dan angka kinerja pengajuan sesuai peran Anda." },
    ],
  },
  {
    match: /^\/referensi\/tarif-pajak/, name: "Tarif pajak",
    steps: [
      { target: "table", action: "periksa", title: "Tabel tarif pajak", body: "Tarif pajak dengan dan tanpa NPWP yang dipakai sistem. Perubahan tarif tidak mengubah draf yang sudah dihitung." },
    ],
  },
];

// Pengenalan umum untuk halaman tanpa tutorial khusus
const GENERAL: Step[] = [
  { target: ".side nav", title: "Menu", body: "Pindah halaman dari sini. Menu yang tampil menyesuaikan peran Anda." },
  { target: ".side a[href='/unggah']", action: "klik", title: "Pembuatan Voucher", body: "Mulai pengajuan baru dari invoice vendor atau reimburse.", roles: SUBMITTERS },
  { target: ".side a[href='/pengajuan']", action: "klik", title: "Pengajuan Saya", body: "Status semua pengajuan Anda.", roles: SUBMITTERS },
  { target: ".side a[href='/antrean']", action: "klik", title: "Dashboard Antrean", body: "Semua dokumen yang menunggu ditinjau, urut menurut tenggat.", roles: REVIEWERS },
  { target: ".side a[href='/peninjauan']", action: "klik", title: "Peninjauan Saya", body: "Dokumen yang ditugaskan kepada Anda.", roles: ["FINANCE_REVIEWER"] },
  { target: ".top form[role=search]", action: "isi", title: "Cari dokumen", body: "Ketik Request ID atau nama vendor lalu tekan Enter." },
  { target: ".fab", action: "klik", title: "Asisten AI", body: "Tanya soal SOP, status invoice, atau cara memakai aplikasi." },
  { target: ".user-link", action: "klik", title: "Akun", body: "Profil \"Diajukan oleh\", tanda tangan elektronik, dan hubungkan bot Telegram." },
];

// --- Penyimpanan per akun: panduan yang sudah ditonton, kartu sambutan, Langkah pertama ---

interface GuideMemory { seen: string[]; welcomed: Role[]; hideFirstSteps?: boolean }
const STORE_EVENT = "amiga:guide-store";
const storeKey = (userId: string) => `amiga.guide.${userId}`;

function readMemory(userId: string): GuideMemory {
  try {
    const raw = JSON.parse(localStorage.getItem(storeKey(userId)) ?? "{}");
    return { seen: raw.seen ?? [], welcomed: raw.welcomed ?? [], hideFirstSteps: raw.hideFirstSteps };
  } catch {
    return { seen: [], welcomed: [] };
  }
}

function writeMemory(userId: string, change: (m: GuideMemory) => GuideMemory) {
  try { localStorage.setItem(storeKey(userId), JSON.stringify(change(readMemory(userId)))); } catch { /* abaikan */ }
  window.dispatchEvent(new Event(STORE_EVENT));
}

/** Ingatan panduan akun ini; diperbarui otomatis saat berubah. */
export function useGuideMemory() {
  const { user } = useAuth();
  const id = user?.id ?? "-";
  const [memory, setMemory] = useState(() => readMemory(id));
  useEffect(() => {
    const sync = () => setMemory(readMemory(id));
    sync();
    window.addEventListener(STORE_EVENT, sync);
    return () => window.removeEventListener(STORE_EVENT, sync);
  }, [id]);
  const update = useCallback((change: (m: GuideMemory) => GuideMemory) => writeMemory(id, change), [id]);
  return { memory, update };
}

// --- Perintah dari mana saja: putar panduan, buka Pusat Panduan, tutorial halaman ---

type GuideCommand = { type: "guide"; id: string; from?: string } | { type: "center" } | { type: "page" };
const COMMAND_EVENT = "amiga:guide";
const send = (cmd: GuideCommand) => window.dispatchEvent(new CustomEvent<GuideCommand>(COMMAND_EVENT, { detail: cmd }));

export const startGuide = (id: string, from?: string) => send({ type: "guide", id, from });
export const openGuideCenter = () => send({ type: "center" });

/** Tombol ⓘ kecil: memutar panduan mulai dari langkah terkait (U22.4). */
export function HelpTip({ guide, step, label }: { guide: string; step?: string; label: string }) {
  return (
    <button type="button" className="help-tip" onClick={() => startGuide(guide, step)} aria-label={`Penjelasan: ${label}`} title={`Penjelasan: ${label}`}>
      <Info size={14} aria-hidden="true" />
    </button>
  );
}

// --- Mencari bagian layar ---

function visible(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  const r = el.getBoundingClientRect();
  const style = getComputedStyle(el);
  return r.width > 0 && r.height > 0 && r.right > 0 && r.left < window.innerWidth && style.visibility !== "hidden";
}

function find(target?: string): HTMLElement | null {
  if (!target) return null;
  try {
    const found = Array.from(document.querySelectorAll(target)).find(visible);
    return found instanceof HTMLElement ? found : null;
  } catch {
    return null;
  }
}

// --- Tombol ? di topbar ---

export function TourButton() {
  const [open, setOpen] = useState(false);
  const { memory } = useGuideMemory();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    window.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); window.removeEventListener("keydown", esc); };
  }, [open]);
  const choose = (cmd: GuideCommand) => { setOpen(false); send(cmd); };
  return (
    <div className="tour-menu-wrap" ref={ref}>
      <button type="button" className={`btn ghost sm icon-btn tour-btn${memory.seen.length ? "" : " pulse"}`} onClick={() => setOpen(!open)}
              aria-label="Panduan dan tutorial" title="Panduan dan tutorial" aria-haspopup="menu" aria-expanded={open}>
        <CircleHelp />
      </button>
      {open && (
        <div className="tour-menu" role="menu">
          <button type="button" role="menuitem" onClick={() => choose({ type: "page" })}>
            <Compass size={16} aria-hidden="true" /><span><b>Tutorial halaman ini</b><small>Sorotan singkat bagian layar yang sedang dibuka</small></span>
          </button>
          <button type="button" role="menuitem" onClick={() => choose({ type: "center" })}>
            <BookOpen size={16} aria-hidden="true" /><span><b>Semua panduan</b><small>Panduan langkah demi langkah untuk peran Anda</small></span>
          </button>
        </div>
      )}
    </div>
  );
}

// --- Pemutar (dipasang sekali di Layout) ---

interface Run {
  title: string;
  steps: Step[];
  index: number;
  guideId?: string;
  docId?: string | null;
}
const RUN_KEY = "amiga.guide.run";
const readRun = (): Run | null => {
  try { return JSON.parse(sessionStorage.getItem(RUN_KEY) ?? "null"); } catch { return null; }
};
const saveRun = (run: Run | null) => {
  try { run ? sessionStorage.setItem(RUN_KEY, JSON.stringify(run)) : sessionStorage.removeItem(RUN_KEY); } catch { /* abaikan */ }
};

/** Dokumen untuk dicontohkan: dokumen yang sedang dibuka, atau draf/siap ditinjau terbaru milik pengguna. */
async function exampleDoc(guide: Guide, userId: string, userName: string, pathname: string): Promise<string | null> {
  // Dokumen yang sedang dibuka dipakai bila statusnya cocok (draf/berkendala untuk PIC, siap ditinjau untuk reviewer)
  const open = pathname.match(/^\/dokumen\/([^/]+)$/);
  if (open) {
    const current = await api.get<DocumentSummary>(`/documents/${open[1]}`).catch(() => null);
    const fits = guide.needs === "edit" ? ["DRAFT", "EXCEPTION"] : ["READY_FOR_REVIEW"];
    if (current && fits.includes(current.status)) return current.id;
  }
  const list = (params: Record<string, string>) => api.get<DocumentSummary[]>("/documents", params).catch(() => []);
  if (guide.needs === "edit") {
    for (const status of ["DRAFT", "EXCEPTION"]) {
      const docs = await list({ status });
      const doc = docs.find((d) => d.uploaded_by === userName || d.on_behalf_of === userName) ?? docs[0];
      if (doc) return doc.id;
    }
    return null;
  }
  const mine = await list({ status: "READY_FOR_REVIEW", reviewer_id: userId, sort: "tenggat" });
  return (mine[0] ?? (await list({ status: "READY_FOR_REVIEW", sort: "tenggat" }))[0])?.id ?? null;
}

/** Penanda untuk test otomatis: langkah panduan yang sasarannya tidak ditemukan. */
function reportMissing(run: Run, step: Step) {
  const w = window as unknown as { __amigaGuideMissing?: string[] };
  (w.__amigaGuideMissing ??= []).push(`${run.guideId ?? "halaman"}: ${step.title} (${step.target})`);
  console.warn(`[panduan] sasaran tidak ditemukan: ${run.guideId ?? "halaman"} · ${step.title} · ${step.target}`);
}

export function GuideHost() {
  const { user, has } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { memory, update } = useGuideMemory();
  const [run, setRun] = useState<Run | null>(readRun);
  const [center, setCenter] = useState(false);
  const [welcome, setWelcome] = useState(false);
  const allowed = useCallback((s: Step) => !s.roles || has(...s.roles), [has]);

  const changeRun = useCallback((next: Run | null) => { saveRun(next); setRun(next); }, []);

  const playGuide = useCallback(async (id: string, from?: string) => {
    const guide = GUIDES.find((g) => g.id === id);
    if (!guide || !user) return;
    setCenter(false);
    let steps = guide.steps.filter(allowed);
    let docId: string | null = null;
    if (guide.needs) {
      docId = await exampleDoc(guide, user.id, user.full_name, pathname);
      if (!docId) {
        // Tanpa dokumen: bagian yang butuh dokumen dijelaskan tanpa sorotan (Q22.1)
        const edit = guide.needs === "edit";
        steps = [
          { title: edit ? "Belum ada draf untuk dicontohkan" : "Belum ada dokumen siap ditinjau", action: "info",
            body: edit ? "Panduan ini menyorot draf Anda. Karena belum ada draf, setiap bagian dijelaskan tanpa sorotan. Buat voucher dulu untuk melihatnya langsung di layar."
              : "Panduan ini menyorot dokumen yang siap ditinjau. Karena belum ada, setiap bagian dijelaskan tanpa sorotan.",
            cta: edit ? { label: "Buat voucher", to: "/unggah" } : { label: "Buka antrean", to: "/antrean" } },
          ...steps.map((s) => (s.route === "doc" ? { ...s, route: undefined, tab: undefined, target: undefined } : s)),
        ];
      }
    }
    const start = from ? Math.max(0, steps.findIndex((s) => s.key === from)) : 0;
    changeRun({ title: guide.title, steps, index: start, guideId: guide.id, docId });
  }, [allowed, pathname, user]);

  const playPage = useCallback(() => {
    setCenter(false);
    const tour = PAGE_TOURS.find((t) => t.match.test(pathname));
    const own = (tour?.steps ?? []).filter(allowed);
    const body = own.length ? own : GENERAL.filter(allowed);
    const hint = "Lanjut atau panah kanan untuk langkah berikutnya, Esc untuk menutup. Panduan lengkap per peran ada di tombol ? → Semua panduan.";
    const intro: Step = body[0] && !body[0].target
      ? { ...body[0], body: `${body[0].body} ${hint}` }
      : { title: tour ? `Tutorial: ${tour.name}` : "Tutorial AMIGA Robot Admin", body: hint };
    const rest = body[0] && !body[0].target ? body.slice(1) : body;
    // Tutorial halaman: bagian yang tidak tampil (beda peran, status, atau tersembunyi di HP) dilewati
    changeRun({ title: tour?.name ?? "Tutorial", steps: [intro, ...rest].filter((s) => !s.target || find(s.target)), index: 0 });
  }, [allowed, pathname]);

  useEffect(() => {
    const onCommand = (e: Event) => {
      const cmd = (e as CustomEvent<GuideCommand>).detail;
      if (cmd.type === "guide") void playGuide(cmd.id, cmd.from);
      else if (cmd.type === "center") setCenter(true);
      else playPage();
    };
    window.addEventListener(COMMAND_EVENT, onCommand);
    return () => window.removeEventListener(COMMAND_EVENT, onCommand);
  }, [playGuide, playPage]);

  // Kartu sambutan: sekali per peran yang punya panduan (Q22.3)
  const roles = (user?.roles ?? []).filter((r) => forRoles([r]).length);
  const unwelcomed = roles.filter((r) => !memory.welcomed.includes(r));
  useEffect(() => {
    let off = false;
    try { off = localStorage.getItem("amiga.guide.welcomeOff") === "1"; } catch { /* abaikan */ }
    if (!off && unwelcomed.length && !run) setWelcome(true);
  }, [unwelcomed.length]);  // eslint-disable-line react-hooks/exhaustive-deps

  const closeWelcome = () => {
    setWelcome(false);
    update((m) => ({ ...m, welcomed: [...new Set([...m.welcomed, ...roles])] }));
  };

  const finish = (completed: boolean) => {
    if (run?.guideId && completed) update((m) => ({ ...m, seen: [...new Set([...m.seen, run.guideId!])] }));
    changeRun(null);
  };

  if (!user) return null;
  const mine = forRoles(user.roles);
  const first = firstGuide(user.roles);

  return (
    <>
      {run && run.steps.length > 0 && (
        <TourOverlay key={`${run.guideId ?? "page"}-${run.steps.length}`} run={run}
                     onIndex={(index) => changeRun({ ...run, index })} onClose={finish}
                     onGo={(to) => { finish(false); navigate(to); }} />
      )}
      {center && <GuideCenter guides={mine} seen={memory.seen} onPlay={(id) => void playGuide(id)}
                              onPage={playPage} onClose={() => setCenter(false)} />}
      {welcome && first && (
        <Modal title="Selamat datang di AMIGA Robot Admin" onClose={closeWelcome}>
          <div className="welcome">
            <p>Anda masuk sebagai <b>{user.roles.map((r) => ROLE_LABEL[r]).join(" + ")}</b>. Panduan singkat menyorot bagian
              yang perlu Anda klik dan isi, langkah demi langkah.</p>
            <ul className="welcome-list">
              {mine.slice(0, 4).map((g) => <li key={g.id}><PlayCircle size={15} aria-hidden="true" /> {g.title}</li>)}
            </ul>
            <p className="muted">Semua panduan bisa diputar ulang kapan saja lewat tombol <CircleHelp size={14} style={{ verticalAlign: "-2px" }} /> di kanan atas.</p>
          </div>
          <div className="actions" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="btn" onClick={closeWelcome}>Nanti saja</button>
            <button type="button" className="btn" onClick={() => { closeWelcome(); setCenter(true); }}>Lihat semua panduan</button>
            <button type="button" className="btn primary" onClick={() => { closeWelcome(); void playGuide(first.id); }}>
              <PlayCircle /> Mulai: {first.title}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

// --- Pusat Panduan ---

const FLOW: { status: keyof typeof STATUS_HELP }[] = [
  { status: "DRAFT" }, { status: "READY_FOR_REVIEW" }, { status: "AMIGA_REVIEWED" }, { status: "SENT_TO_CLIENT" },
];

function GuideCenter({ guides, seen, onPlay, onPage, onClose }: {
  guides: Guide[]; seen: string[]; onPlay: (id: string) => void; onPage: () => void; onClose: () => void;
}) {
  const { user } = useAuth();
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  const done = guides.filter((g) => seen.includes(g.id)).length;
  return createPortal(
    <div className="guide-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="guide-center" role="dialog" aria-modal="true" aria-labelledby="guide-center-title">
        <header className="guide-center-head">
          <div>
            <h2 id="guide-center-title"><BookOpen size={18} aria-hidden="true" /> Pusat Panduan</h2>
            <small className="muted">{user?.roles.map((r) => ROLE_LABEL[r]).join(" + ")} · {done} dari {guides.length} panduan sudah ditonton</small>
          </div>
          <button type="button" className="btn ghost sm icon-btn" onClick={onClose} aria-label="Tutup"><X /></button>
        </header>
        <div className="guide-progress" aria-hidden="true"><i style={{ width: `${guides.length ? (done / guides.length) * 100 : 0}%` }} /></div>

        <section aria-label="Panduan untuk Anda">
          {guides.length === 0 && <p className="muted">Belum ada panduan khusus untuk peran Anda. Coba tutorial halaman ini.</p>}
          <ol className="guide-list">
            {guides.map((g, n) => {
              const watched = seen.includes(g.id);
              return (
                <li key={g.id} className={`guide-item${watched ? " seen" : ""}`}>
                  <span className="guide-no" aria-hidden="true">{n + 1}</span>
                  <div className="guide-text">
                    <b>{g.title}</b>
                    <small>{g.summary}</small>
                    <small className="muted">{g.steps.length} langkah · ±{Math.max(1, Math.round(g.steps.length / 4))} menit
                      {watched && <> · <span className="ok-text">✓ sudah ditonton</span></>}</small>
                  </div>
                  <button type="button" className={`btn sm${watched ? "" : " primary"}`} onClick={() => onPlay(g.id)}>
                    {watched ? <><RotateCcw /> Putar lagi</> : <><PlayCircle /> Putar</>}
                  </button>
                </li>
              );
            })}
          </ol>
          <button type="button" className="btn sm" onClick={onPage}><Compass /> Tutorial halaman ini</button>
        </section>

        <section className="guide-block" aria-labelledby="guide-flow-h">
          <h3 id="guide-flow-h"><Workflow size={16} aria-hidden="true" /> Alur status voucher</h3>
          <ol className="status-flow">
            {FLOW.map(({ status }) => (
              <li key={status}>
                <span className={`badge ${status}`}>{STATUS_LABEL[status as keyof typeof STATUS_LABEL]}</span>
                <small><b>{STATUS_HELP[status].who}</b> · {STATUS_HELP[status].text}</small>
              </li>
            ))}
          </ol>
          <p className="status-flow-side">
            <span className="badge EXCEPTION">{STATUS_LABEL.EXCEPTION}</span>
            <small>{STATUS_HELP.EXCEPTION.text} Setelah diperbaiki, dokumen kembali ke <b>{STATUS_LABEL.READY_FOR_REVIEW}</b>.</small>
          </p>
        </section>

        <section className="guide-block" aria-labelledby="guide-keys-h">
          <h3 id="guide-keys-h"><Keyboard size={16} aria-hidden="true" /> Pintasan keyboard</h3>
          <dl className="shortcut-list">
            {SHORTCUTS.map(([k, v]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></div>)}
          </dl>
        </section>
      </aside>
    </div>,
    document.body,
  );
}

// --- Kartu langkah dan sorotan ---

interface Box { top: number; left: number; width: number; height: number }

function TourOverlay({ run, onIndex, onClose, onGo }: {
  run: Run; onIndex: (i: number) => void; onClose: (completed: boolean) => void; onGo: (to: string) => void;
}) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { steps, index } = run;
  const [box, setBox] = useState<Box | null>(null);
  const [ready, setReady] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const [cardPos, setCardPos] = useState<{ top: number; left: number } | null>(null);
  const step = steps[Math.min(index, steps.length - 1)];
  const last = index >= steps.length - 1;
  const route = step.route === "doc" ? (run.docId ? `/dokumen/${run.docId}` : undefined) : step.route;

  const next = useCallback(() => (last ? onClose(true) : onIndex(index + 1)), [last, onClose, onIndex, index]);
  const prev = useCallback(() => onIndex(Math.max(0, index - 1)), [onIndex, index]);

  // Siapkan langkah: pindah halaman, buka tab, lalu tunggu bagian yang disorot muncul (paling lama 5 detik)
  useEffect(() => {
    setReady(false);
    if (route && pathname !== route) {
      navigate(route);
      return;
    }
    if (!step.target && !step.tab) { setReady(true); return; }
    const began = Date.now();
    const timer = window.setInterval(() => {
      if (step.tab) {
        const tab = document.getElementById(`tab-${step.tab}`);
        if (tab && tab.getAttribute("aria-selected") !== "true") tab.click();
      }
      const el = find(step.target);
      const timedOut = Date.now() - began > (step.optional ? 1500 : 5000);
      if ((el || !step.target) && (!step.tab || document.getElementById(`tab-${step.tab}`)?.getAttribute("aria-selected") === "true") || timedOut) {
        window.clearInterval(timer);
        if (!el && step.target && run.guideId && !step.optional) reportMissing(run, step);
        el?.scrollIntoView({ block: "center", behavior: "smooth" });
        setReady(true);
      }
    }, 120);
    return () => window.clearInterval(timer);
  }, [step, route, pathname]);  // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (ready) cardRef.current?.focus(); }, [ready, step]);

  // Ikuti posisi bagian itu saat halaman bergulir, berubah ukuran, atau masih beranimasi
  useEffect(() => {
    if (!ready) { setBox(null); return; }
    let frame = 0;
    const tick = () => {
      const el = find(step.target);
      if (el) {
        const r = el.getBoundingClientRect();
        const pad = 6;
        const nb = { top: r.top + window.scrollY - pad, left: r.left + window.scrollX - pad, width: r.width + pad * 2, height: r.height + pad * 2 };
        setBox((b) => (b && Math.abs(b.top - nb.top) < 0.5 && Math.abs(b.left - nb.left) < 0.5
          && Math.abs(b.width - nb.width) < 0.5 && Math.abs(b.height - nb.height) < 0.5 ? b : nb));
      } else {
        setBox(null);
      }
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [step, ready]);

  // Langkah "Klik": mengklik bagian yang disorot juga melanjutkan panduan (Q22.2), kecuali tombol yang benar-benar
  // menyimpan, mengajukan, atau membuka dialog
  useEffect(() => {
    if (!ready || step.action !== "klik" || step.real) return;
    const onClick = (e: MouseEvent) => {
      const el = find(step.target);
      if (el && e.target instanceof Node && el.contains(e.target)) window.setTimeout(next, 250);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [ready, step, next]);

  // Kartu di bawah bagian yang disorot bila muat, selain itu di atasnya; selalu di dalam layar
  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    const w = card.offsetWidth, h = card.offsetHeight, vw = window.innerWidth, vh = window.innerHeight, gap = 12;
    if (!box || vw <= 600) { setCardPos(null); return; }
    const sy = window.scrollY, sx = window.scrollX;
    const boxTop = box.top - sy;
    const boxLeft = box.left - sx;
    let top = boxTop + box.height + gap;
    let left = Math.min(Math.max(8, boxLeft), vw - w - 8);
    if (top + h > vh - 8) top = boxTop - h - gap;
    if (top < 8) {
      // Tidak muat di bawah maupun di atas: letakkan di samping supaya bagian yang disorot tidak tertutup
      top = Math.min(Math.max(8, boxTop), vh - h - 8);
      if (boxLeft - w - gap >= 8) left = boxLeft - w - gap;
      else if (boxLeft + box.width + gap + w <= vw - 8) left = boxLeft + box.width + gap;
      else top = Math.min(Math.max(8, vh - h - 8), boxTop + gap);
    }
    setCardPos({ top: top + sy, left: left + sx });
  }, [box, index]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Panah di kolom isian dipakai untuk menggeser kursor, bukan pindah langkah
      const t = e.target as HTMLElement | null;
      const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
      if (e.key === "Escape") onClose(last);
      else if (typing) return;
      else if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") prev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev, onClose, last]);

  const action = step.action ?? (step.target ? "periksa" : "info");
  const hint = step.real ? "Mengklik tombol ini benar-benar menjalankannya; panduan tidak menekannya untuk Anda."
    : action === "klik" && box ? "Klik bagian yang disorot atau tombol Lanjut." : null;

  return createPortal(
    <div className="tour" aria-live="polite">
      {box ? <div className={`tour-spot${action === "klik" || action === "isi" ? " pulse" : ""}`} style={box} /> : <div className="tour-dim" />}
      <div ref={cardRef} className={`tour-card${cardPos ? "" : " centered"}`} style={{ ...(cardPos ?? {}), visibility: ready ? undefined : "hidden" }}
           role="dialog" aria-modal="true" aria-labelledby="tour-title" tabIndex={-1}>
        <button type="button" className="btn ghost sm icon-btn tour-close" onClick={() => onClose(last)} aria-label="Tutup panduan"><X /></button>
        <div className="tour-meta">
          <span className={`tour-action ${action}`}>{ACTION_LABEL[action]}</span>
          <small className="tour-count">{run.guideId ? `${run.title} · ` : ""}Langkah {index + 1} dari {steps.length}</small>
        </div>
        <h3 id="tour-title">{step.title}</h3>
        <p>{step.body}</p>
        {hint && <p className="tour-hint">{hint}</p>}
        <div className="tour-actions">
          <div className="tour-dots" aria-hidden="true">
            {steps.map((_, i) => <span key={i} className={i === index ? "on" : ""} />)}
          </div>
          {step.cta && <button type="button" className="btn sm" onClick={() => onGo(step.cta!.to)}>{step.cta.label}</button>}
          {index > 0 && <button type="button" className="btn sm" onClick={prev}>Sebelumnya</button>}
          <button type="button" className="btn primary sm" onClick={next}>{last ? "Selesai" : "Lanjut"}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
