import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { ExternalLink, GripHorizontal, Maximize, Minus, PanelLeft, Plus, RotateCw, X } from "lucide-react";
import { PdfFrame } from "./ui";

/** Tampilan pratinjau bukti di layar pengisian (Tahap 20): berdampingan, pop up mengambang, jendela terpisah, atau
 *  disembunyikan (F2). Pilihan diingat per browser. */
export type PreviewMode = "dock" | "float" | "window" | "hidden";

export const readPref = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : (JSON.parse(raw) as T);
  } catch { return fallback; }
};
export const writePref = (key: string, value: unknown) => {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* penyimpanan browser tidak tersedia */ }
};

/** Path file bukti di backend (sama dengan panel PDF lama). */
export const proofPath = (docId: string, files: number, pos: number) =>
  files > 1 ? `/documents/${docId}/files/${pos}` : `/documents/${docId}/file`;

/** Kanal sinkron antara form dan jendela bukti terpisah. */
export const proofChannel = (docId: string) => `amiga-bukti:${docId}`;
export type ProofMessage =
  | { type: "pos"; pos: number }          // bukti aktif berganti (dua arah)
  | { type: "hello" }                     // jendela menanyakan bukti aktif / masih tersambung
  | { type: "bye" }                       // form ditutup
  | { type: "closed"; back?: boolean };   // jendela ditutup; back = kembali ke pop up

const ZOOMS = [50, 75, 100, 125, 150, 200, 300];

/** Bukti dengan zoom, pas lebar, dan putar (U4). Zoom dan putar memakai CSS, PDF tetap tajam (vektor). */
export function ProofViewer({ path, title, extra }: { path: string; title: string; extra?: ReactNode }) {
  const [zoom, setZoom] = useState(100);
  const [rotate, setRotate] = useState(0);
  const step = (dir: number) => {
    const i = ZOOMS.findIndex((z) => z >= zoom);
    setZoom(ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, (i < 0 ? ZOOMS.length - 1 : i) + dir))]);
  };
  const turned = rotate % 180 !== 0;
  // Ukuran kotak (px) dipakai saat bukti diputar 90°/270°: lebar dan tinggi bertukar
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => {
      el.style.setProperty("--proof-w", `${e.contentRect.width}px`);
      el.style.setProperty("--proof-h", `${e.contentRect.height}px`);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="proof-viewer">
      <div className="proof-tools" role="toolbar" aria-label="Zoom dan putar bukti">
        <button type="button" className="btn ghost sm icon-btn" onClick={() => step(-1)} aria-label="Perkecil" disabled={zoom <= ZOOMS[0]}><Minus /></button>
        <span className="num proof-zoom" aria-live="polite">{zoom}%</span>
        <button type="button" className="btn ghost sm icon-btn" onClick={() => step(1)} aria-label="Perbesar" disabled={zoom >= ZOOMS[ZOOMS.length - 1]}><Plus /></button>
        <button type="button" className="btn ghost sm" onClick={() => { setZoom(100); }} title="Pas lebar"><Maximize /> Pas lebar</button>
        <button type="button" className="btn ghost sm" onClick={() => setRotate((r) => (r + 90) % 360)} title="Putar 90°"><RotateCw /> Putar</button>
        {extra}
      </div>
      <div className="proof-scroll">
        <div className="proof-box" ref={boxRef} style={{ width: `${zoom}%`, height: `${zoom}%` }}>
          <div className="proof-turn" style={turned
            ? { width: "var(--proof-h)", height: "var(--proof-w)", transform: `translate(-50%, -50%) rotate(${rotate}deg)` }
            : { transform: `translate(-50%, -50%) rotate(${rotate}deg)` }}>
            <PdfFrame path={path} title={title} />
          </div>
        </div>
      </div>
    </div>
  );
}

interface Box { x: number; y: number; w: number; h: number }
const BOX_KEY = "amiga_preview_box";

function clampBox(b: Box): Box {
  const vw = window.innerWidth, vh = window.innerHeight;
  const w = Math.min(Math.max(b.w, 280), vw - 16), h = Math.min(Math.max(b.h, 220), vh - 16);
  return { w, h, x: Math.min(Math.max(b.x, 8), vw - w - 8), y: Math.min(Math.max(b.y, 8), vh - h - 8) };
}

/** Pop up bukti: geser (pegang judul), ubah ukuran (sudut kanan bawah), perkecil jadi kapsul. Posisi dan ukurannya
 *  diingat. Isinya mengikuti bukti yang sedang aktif di form. */
export function FloatingPreview({ path, title, onMode, minimized, onMinimize }: {
  path: string; title: string; onMode: (m: PreviewMode) => void; minimized: boolean; onMinimize: (m: boolean) => void;
}) {
  const [box, setBox] = useState<Box>(() => clampBox(readPref<Box>(BOX_KEY,
    { x: window.innerWidth - 520, y: 90, w: 480, h: Math.min(640, window.innerHeight - 120) })));
  const drag = useRef<{ kind: "move" | "size"; sx: number; sy: number; start: Box } | null>(null);
  useEffect(() => { writePref(BOX_KEY, box); }, [box]);
  useEffect(() => {
    const fit = () => setBox((b) => clampBox(b));
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  const begin = (kind: "move" | "size") => (e: ReactPointerEvent) => {
    if ((e.target as HTMLElement).closest("button") && kind === "move") return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { kind, sx: e.clientX, sy: e.clientY, start: box };
  };
  const move = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
    setBox(clampBox(d.kind === "move" ? { ...d.start, x: d.start.x + dx, y: d.start.y + dy }
      : { ...d.start, w: d.start.w + dx, h: d.start.h + dy }));
  };
  const end = () => { drag.current = null; };

  if (minimized) {
    return (
      <button type="button" className="proof-pill" onClick={() => onMinimize(false)} title="Tampilkan bukti (F2)">
        <GripHorizontal size={14} aria-hidden="true" /> {title} <span className="muted">Tampilkan (F2)</span>
      </button>
    );
  }
  return (
    <div className="proof-float card" style={{ left: box.x, top: box.y, width: box.w, height: box.h }} role="dialog" aria-label={`Pratinjau ${title}`}>
      <div className="proof-float-head" onPointerDown={begin("move")} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        <GripHorizontal size={15} aria-hidden="true" />
        <b>{title}</b>
        <span className="actions">
          <button type="button" className="btn ghost sm icon-btn" onClick={() => onMinimize(true)} aria-label="Perkecil jadi kapsul" title="Perkecil"><Minus /></button>
          <button type="button" className="btn ghost sm icon-btn" onClick={() => onMode("dock")} aria-label="Tampilkan berdampingan" title="Berdampingan"><PanelLeft /></button>
          <button type="button" className="btn ghost sm icon-btn" onClick={() => onMode("window")} aria-label="Buka di jendela terpisah" title="Jendela terpisah (monitor kedua)"><ExternalLink /></button>
          <button type="button" className="btn ghost sm icon-btn" onClick={() => onMode("hidden")} aria-label="Tutup pratinjau" title="Tutup (F2)"><X /></button>
        </span>
      </div>
      <ProofViewer path={path} title={title} />
      <div className="proof-resize" onPointerDown={begin("size")} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
           aria-hidden="true" title="Ubah ukuran" />
    </div>
  );
}

/** Pilihan tampilan pratinjau: berdampingan · pop up · jendela terpisah. */
export function PreviewModeSwitch({ mode, onMode }: { mode: PreviewMode; onMode: (m: PreviewMode) => void }) {
  const opts: { m: PreviewMode; label: string }[] = [{ m: "dock", label: "Berdampingan" }, { m: "float", label: "Pop up" }, { m: "window", label: "Jendela terpisah" }];
  return (
    <div className="seg sm" role="radiogroup" aria-label="Tampilan pratinjau bukti">
      {opts.map((o) => (
        <button key={o.m} type="button" role="radio" aria-checked={mode === o.m} className={mode === o.m ? "active" : ""} onClick={() => onMode(o.m)}>
          {o.label}{o.m === "window" && <ExternalLink size={12} aria-hidden="true" />}
        </button>
      ))}
    </div>
  );
}
