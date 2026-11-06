import { useEffect, useRef, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { AlertTriangle } from "lucide-react";
import { Modal } from "./ui";

export interface ConfirmOptions {
  title: string;
  body: ReactNode;
  okLabel?: string;
  cancelLabel?: string;
  /** Tombol OK merah: tindakan menghapus atau membuang ubahan. */
  danger?: boolean;
}

function ConfirmDialog({ title, body, okLabel = "Lanjutkan", cancelLabel = "Batal", danger, onDone }: ConfirmOptions & {
  onDone: (ok: boolean) => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { cancelRef.current?.focus(); }, []);
  return (
    <Modal title={title} onClose={() => onDone(false)}>
      <div className="confirm-body">
        {danger && <AlertTriangle className="confirm-icon" aria-hidden="true" />}
        <div>{body}</div>
      </div>
      <div className="actions" style={{ justifyContent: "flex-end" }}>
        <button type="button" ref={cancelRef} className="btn" onClick={() => onDone(false)}>{cancelLabel}</button>
        <button type="button" className={`btn ${danger ? "danger" : "primary"}`} onClick={() => onDone(true)}>{okLabel}</button>
      </div>
    </Modal>
  );
}

/** Pengganti `window.confirm()` (Tahap 21): dialog bergaya aplikasi, hasilnya Promise<boolean>.
 *  Esc atau klik di luar = batal; fokus awal di tombol Batal supaya Enter tidak langsung menjalankan tindakan. */
export function askConfirm(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    const done = (ok: boolean) => {
      root.unmount();
      host.remove();
      resolve(ok);
    };
    root.render(<ConfirmDialog {...options} onDone={done} />);
  });
}
