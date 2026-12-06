import { Plus, Trash2 } from "lucide-react";
import { rupiah } from "../format";
import { QUICK_EXTRAS } from "./VoucherRowsEditor";

/** Satu biaya tanpa lampiran (Tahap 23), mis. Biaya Admin Bank. Disimpan sebagai baris tambahan tabel voucher. */
export interface ExtraCost { id: string; extra: string; amount: string; reason: string }

let seq = 0;
export const newExtraCost = (extra = ""): ExtraCost => ({ id: `x${++seq}`, extra, amount: "", reason: "" });
export const extraTotal = (list: ExtraCost[]) => list.reduce((s, x) => s + (Number(x.amount) || 0), 0);
/** Biaya yang belum lengkap: uraian kosong, atau jumlah kosong/nol/bukan angka. */
export const extraInvalid = (list: ExtraCost[]) => list.some((x) => !x.extra.trim() || !Number(x.amount));
/** Bentuk yang dikirim ke backend (baris tambahan tabel voucher). */
export const extraRowsOf = (list: ExtraCost[]) =>
  list.map((x) => ({ extra: x.extra.trim(), amount: x.amount.trim(), ...(x.reason.trim() && { reason: x.reason.trim() }) }));

/** Daftar biaya tanpa lampiran (Tahap 23): dipakai di form Unggah dan di dialog sebelum diajukan. Tidak butuh file
 *  bukti dan tidak menghalangi pengajuan; ikut total voucher. Jumlah minus = potongan lain. */
export function ExtraCosts({ value, onChange, disabled = false }: {
  value: ExtraCost[]; onChange: (v: ExtraCost[]) => void; disabled?: boolean;
}) {
  const set = (id: string, patch: Partial<ExtraCost>) => onChange(value.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const add = (text = "") => {
    const item = newExtraCost(text);
    onChange([...value, item]);
    setTimeout(() => document.querySelector<HTMLInputElement>(`[data-extra-${text ? "amount" : "text"}="${item.id}"]`)?.focus(), 30);
  };
  return (
    <div className="extra-costs" data-tour="extra-costs">
      {value.length > 0 && (
        <ul className="extra-cost-list">
          {value.map((x, i) => (
            <li key={x.id} className="extra-cost">
              <input className={`input${!x.extra.trim() ? " flag" : ""}`} value={x.extra} disabled={disabled} maxLength={300}
                     data-extra-text={x.id} aria-label={`Uraian biaya ${i + 1}`} placeholder="mis. Biaya Admin Bank"
                     onChange={(e) => set(x.id, { extra: e.target.value })} />
              <input className={`input num${!Number(x.amount) ? " flag" : ""}`} type="number" step="any" value={x.amount}
                     disabled={disabled} data-extra-amount={x.id} aria-label={`Jumlah biaya ${i + 1}`} placeholder="Jumlah, mis. 25000"
                     onChange={(e) => set(x.id, { amount: e.target.value })} />
              <input className="input extra-reason" value={x.reason} disabled={disabled} maxLength={300}
                     aria-label={`Catatan untuk reviewer biaya ${i + 1}`} placeholder="Catatan untuk reviewer (opsional)"
                     onChange={(e) => set(x.id, { reason: e.target.value })} />
              <button type="button" className="btn ghost sm icon-btn" disabled={disabled} aria-label={`Hapus biaya ${i + 1}`}
                      onClick={() => onChange(value.filter((y) => y.id !== x.id))}><Trash2 /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="vrows-extra-bar">
        <button type="button" className="btn sm primary-soft" disabled={disabled} onClick={() => add()}><Plus /> Biaya tanpa lampiran</button>
        <span className="muted">Pilihan cepat:</span>
        {QUICK_EXTRAS.map((t) => (
          <button key={t} type="button" className="chip-btn" disabled={disabled} onClick={() => add(t)}>+ {t}</button>
        ))}
        {value.length > 0 && <small className="muted">Total biaya: <b className="num">{rupiah(extraTotal(value))}</b> · jumlah minus = potongan lain</small>}
      </div>
    </div>
  );
}
