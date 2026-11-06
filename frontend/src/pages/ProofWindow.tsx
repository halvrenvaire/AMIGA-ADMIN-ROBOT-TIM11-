import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, PictureInPicture2 } from "lucide-react";
import { api } from "../api";
import { ProofViewer, proofChannel, proofPath, type ProofMessage } from "../components/FloatingPreview";
import { Alert, Loading, useApi } from "../components/ui";
import type { DocumentDetail } from "../types";

/** Jendela bukti terpisah untuk monitor kedua (Tahap 20). Tersambung ke form lewat BroadcastChannel: bukti aktif ikut
 *  berganti dua arah; bila form ditutup, status menjadi "Terputus". */
export function ProofWindow() {
  const { id = "" } = useParams();
  const doc = useApi(() => api.get<DocumentDetail>(`/documents/${id}`), [id]);
  const [pos, setPos] = useState(() => Number(new URLSearchParams(window.location.search).get("pos")) || 1);
  const [connected, setConnected] = useState(false);
  const channel = useRef<BroadcastChannel | null>(null);
  const lastSeen = useRef(0);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel(proofChannel(id));
    channel.current = ch;
    ch.onmessage = (e: MessageEvent<ProofMessage>) => {
      if (e.data.type === "pos") { setPos(e.data.pos); lastSeen.current = Date.now(); setConnected(true); }
      if (e.data.type === "bye") setConnected(false);
    };
    const ping = () => {
      ch.postMessage({ type: "hello" } satisfies ProofMessage);
      if (Date.now() - lastSeen.current > 6000) setConnected(false);
    };
    ping();
    const timer = setInterval(ping, 3000);
    const closing = () => ch.postMessage({ type: "closed" } satisfies ProofMessage);
    window.addEventListener("beforeunload", closing);
    return () => { clearInterval(timer); window.removeEventListener("beforeunload", closing); closing(); ch.close(); };
  }, [id]);

  useEffect(() => {
    if (doc.data) document.title = `Bukti ${pos} · ${doc.data.request_id}`;
  }, [doc.data, pos]);

  if (doc.error && !doc.data) return <div className="proof-window"><Alert>{doc.error}</Alert></div>;
  if (!doc.data) return <Loading />;
  const d = doc.data;
  const total = Math.max(d.files.length, 1);
  const go = (next: number) => {
    const p = Math.min(Math.max(next, 1), total);
    setPos(p);
    channel.current?.postMessage({ type: "pos", pos: p } satisfies ProofMessage);
  };
  const file = d.files.find((f) => f.position === pos);

  return (
    <div className="proof-window">
      <header className="proof-window-head">
        <span className={`proof-link ${connected ? "on" : "off"}`}>● {connected ? "Tersambung ke form" : "Terputus"}</span>
        <b className="mono">{d.request_id}</b>
        <span className="actions">
          <button type="button" className="btn sm icon-btn" onClick={() => go(pos - 1)} disabled={pos <= 1} aria-label="Bukti sebelumnya"><ChevronLeft /></button>
          <span>Bukti {pos} dari {total}{file && <span className="muted"> · {file.original_filename}</span>}</span>
          <button type="button" className="btn sm icon-btn" onClick={() => go(pos + 1)} disabled={pos >= total} aria-label="Bukti berikutnya"><ChevronRight /></button>
        </span>
        <button type="button" className="btn sm" onClick={() => { channel.current?.postMessage({ type: "closed", back: true } satisfies ProofMessage); window.close(); }}>
          <PictureInPicture2 /> Kembalikan ke pop up
        </button>
      </header>
      {!connected && <Alert kind="info">Form pengisian tidak tersambung. Jendela ini tetap bisa dipakai untuk melihat bukti, atau ditutup.</Alert>}
      <ProofViewer path={proofPath(d.id, d.files.length, pos)} title={`Bukti ${pos}`} />
    </div>
  );
}
