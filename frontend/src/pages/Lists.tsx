import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { BookOpen, ClipboardCheck, FileClock, FileText, Upload as UploadIcon } from "lucide-react";
import { api } from "../api";
import { useAuth } from "../auth";
import { DocumentTable } from "../components/DocumentTable";
import { Alert, EmptyState, Loading, useApi } from "../components/ui";
import { openGuideCenter, startGuide } from "../components/Tour";
import { STATUS_LABEL, STATUS_ORDER, REQUEST_CATEGORIES } from "../format";
import type { DocStatus, DocumentSummary } from "../types";

function useDocs(params: Record<string, string | boolean | undefined>, deps: unknown[]) {
  return useApi(() => api.get<DocumentSummary[]>("/documents", params), deps);
}

function ListCard({ title, note, state, children, showReviewer, action, empty }: {
  title: string; note: string; state: ReturnType<typeof useDocs>; children?: React.ReactNode;
  showReviewer?: boolean; action?: (d: DocumentSummary) => React.ReactNode; empty?: React.ReactNode;
}) {
  return (
    <section className="card panel">
      <div className="panel-head"><div><h2>{title}</h2><p>{note}</p></div></div>
      {children}
      {state.error && <Alert>{state.error}</Alert>}
      {state.loading && !state.data ? <Loading /> : <DocumentTable docs={state.data ?? []} showReviewer={showReviewer} action={action} empty={empty} />}
    </section>
  );
}

/** Pengajuan Saya — status, kode & alasan EXCEPTION (Layar 02, PIC Klien / Intake Support). */
export function Submissions() {
  const [params] = useSearchParams();
  const [status, setStatus] = useState<DocStatus | "">((params.get("status") as DocStatus | null) ?? "");
  const [category, setCategory] = useState("");
  const docs = useDocs({ status, request_type: category }, [status, category]);
  const all = useDocs({}, []);
  const exceptions = all.data?.filter((d) => d.status === "EXCEPTION").length ?? 0;
  const drafts = all.data?.filter((d) => d.status === "DRAFT").length ?? 0;
  return (
    <>
      <div className="page-head">
        <div><h1>Pengajuan saya</h1><p>Semua invoice klien Anda beserta statusnya.</p></div>
        <Link className="btn primary" to="/unggah"><UploadIcon /> Buat voucher</Link>
      </div>
      {drafts > 0 && (
        <Alert kind="info">
          <span>{drafts} <b>draf</b> belum dikirim ke reviewer. Periksa datanya lalu klik &quot;Ajukan untuk Direview&quot;.{" "}
            <button className="btn sm" onClick={() => setStatus("DRAFT")}>Tampilkan</button></span>
        </Alert>
      )}
      {exceptions > 0 && (
        <Alert kind="warn">
          <span>{exceptions} dokumen <b>ada kendala</b> dan menunggu perbaikan Anda.{" "}
            <button className="btn sm" onClick={() => setStatus("EXCEPTION")}>Tampilkan</button></span>
        </Alert>
      )}
      <ListCard title="Daftar pengajuan" note="Terbaru di atas" state={docs} showReviewer={false}
                empty={status || category ? undefined : (
                  <EmptyState icon={<FileText />} title="Belum ada pengajuan"
                              text="Pengajuan dimulai dari invoice vendor atau nota reimburse. AI membaca totalnya dan menyarankan pajak.">
                    <Link className="btn primary" to="/unggah"><UploadIcon /> Buat voucher pertama</Link>
                    <button type="button" className="btn" onClick={() => startGuide("P1")}><BookOpen /> Lihat panduan</button>
                  </EmptyState>
                )}>
        <div className="filters">
          <button className={`btn sm ${status === "" ? "primary" : ""}`} onClick={() => setStatus("")}>Semua</button>
          {STATUS_ORDER.map((s) => (
            <button key={s} className={`btn sm ${status === s ? "primary" : ""}`} onClick={() => setStatus(s)}>{STATUS_LABEL[s]}</button>
          ))}
          <select className="input" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Kategori">
            <option value="">Semua kategori</option>
            {REQUEST_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
      </ListCard>
    </>
  );
}

/** Peninjauan Saya — dokumen READY_FOR_REVIEW yang ditugaskan ke reviewer ini. */
export function MyReviews() {
  const { user } = useAuth();
  const docs = useDocs({ status: "READY_FOR_REVIEW", reviewer_id: user?.id, sort: "tenggat" }, [user?.id]);
  return (
    <>
      <div className="page-head">
        <div><h1>Peninjauan saya</h1><p>Dahulukan dokumen dengan tenggat terdekat (SOP 7.4).</p></div>
      </div>
      <ListCard title="Siap ditinjau" note="Ditugaskan kepada Anda" state={docs} showReviewer={false}
                action={(d) => <Link className="btn sm primary" to={`/dokumen/${d.id}`}>Tinjau</Link>}
                empty={(
                  <EmptyState icon={<ClipboardCheck />} title="Tidak ada dokumen yang menunggu Anda"
                              text="Dokumen yang diajukan PIC dan ditugaskan kepada Anda akan muncul di sini.">
                    <Link className="btn" to="/antrean">Buka Dashboard Antrean</Link>
                    <button type="button" className="btn" onClick={() => startGuide("R2")}><BookOpen /> Panduan meninjau</button>
                  </EmptyState>
                )} />
    </>
  );
}

/** Riwayat & Audit (Layar 05): pilih dokumen untuk melihat jejak auditnya. */
export function Histories() {
  const docs = useDocs({}, []);
  return (
    <>
      <div className="page-head">
        <div><h1>Riwayat & jejak audit</h1><p>Setiap aksi, perubahan nilai, pengembalian, penolakan SoD, dan pengalihan tercatat permanen.</p></div>
      </div>
      <ListCard title="Dokumen" note="Pilih dokumen untuk melihat kronologinya" state={docs}
                action={(d) => <Link className="btn sm" to={`/dokumen/${d.id}/riwayat`}>Riwayat</Link>}
                empty={(
                  <EmptyState icon={<FileClock />} title="Belum ada dokumen"
                              text="Setiap aksi pada dokumen (unggah, ubah, ajukan, kembalikan, setujui) tercatat di sini.">
                    <button type="button" className="btn" onClick={openGuideCenter}><BookOpen /> Lihat panduan</button>
                  </EmptyState>
                )} />
    </>
  );
}

/** Hasil pencarian dari kolom cari di top bar. */
export function SearchResults() {
  const [params] = useSearchParams();
  const q = params.get("q") ?? "";
  const docs = useDocs({ q }, [q]);
  return (
    <ListCard title={`Hasil pencarian "${q}"`} note="Request ID atau nama vendor, hanya klien yang ditugaskan" state={docs} />
  );
}
