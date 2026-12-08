import type { Role } from "../types";
import type { FormTab } from "./Completeness";

/** Isi panduan per peran (Tahap 22). Mesin pemutarnya ada di `Tour.tsx`; berkas ini hanya data supaya mudah diperbarui
 *  saat layar berubah. Sasaran (`target`) memakai selector CSS; tambahkan `data-tour` di komponen bila perlu. */

/** Jenis tindakan, tampil sebagai label di kartu langkah. */
export type StepAction = "klik" | "isi" | "periksa" | "info";

export interface Step {
  /** Nama langkah, dipakai tombol ⓘ untuk memutar panduan mulai dari langkah ini. */
  key?: string;
  /** Selector CSS bagian yang disorot; kosong = kartu di tengah layar. */
  target?: string;
  title: string;
  body: string;
  action?: StepAction;
  /** Hanya untuk peran ini. */
  roles?: Role[];
  /** Pindah halaman dulu. "doc" = dokumen contoh panduan ini (draf atau siap ditinjau milik pengguna). */
  route?: string;
  /** Buka tab form Detail dokumen dulu. */
  tab?: FormTab;
  /** Tombol yang benar-benar menyimpan, mengajukan, atau membuka dialog: panduan tidak lanjut sendiri saat diklik. */
  real?: boolean;
  /** Bagian yang memang hanya tampil pada keadaan tertentu (mis. kendala, mode Rincian): bila tidak ada, kartu
   *  menjelaskannya tanpa sorotan dan tidak dicatat sebagai sasaran hilang. */
  optional?: boolean;
  /** Tombol di kartu, mis. menuju Pembuatan Voucher bila belum ada draf. */
  cta?: { label: string; to: string };
}

/** Dokumen yang dibutuhkan panduan: draf/berkendala yang bisa diedit, atau dokumen siap ditinjau. */
export type GuideNeeds = "edit" | "review";

export interface Guide {
  id: string;
  roles: Role[];
  title: string;
  summary: string;
  needs?: GuideNeeds;
  steps: Step[];
}

export const SUBMITTERS: Role[] = ["PIC_KLIEN", "INTAKE_SUPPORT"];
export const REVIEWERS: Role[] = ["FINANCE_REVIEWER", "SERVICE_LEAD"];

const DOC = "doc";

export const GUIDES: Guide[] = [
  // --- PIC Klien dan Intake Support ---
  {
    id: "P1", roles: SUBMITTERS, title: "Membuat pengajuan voucher",
    summary: "Isi data pengajuan, unggah invoice, lalu simpan draf. AI membaca total dan menyarankan pajak.",
    steps: [
      { title: "Membuat pengajuan voucher", action: "info",
        body: "Alurnya: isi data pengajuan → unggah invoice → AI membaca → Anda memeriksa draf → ajukan ke Finance Reviewer. Panduan ini menunjukkan isian di halaman Pembuatan Voucher." },
      { route: "/unggah", target: "#client", action: "isi", title: "Klien",
        body: "Pilih perusahaan yang mengajukan voucher. Hanya perusahaan yang ditugaskan kepada Anda yang muncul." },
      { route: "/unggah", target: "#type", action: "isi", title: "Kategori",
        body: "Vendor, Reimburse, atau Lainnya. Dipakai untuk filter dan saran tata letak lampiran, tidak dicetak di voucher." },
      { route: "/unggah", target: "#submitted", action: "isi", title: "Tanggal pengajuan",
        body: "Bawaannya hari ini. Ubah bila invoice diterima di tanggal lain." },
      { route: "/unggah", target: "[data-tour=purpose]", action: "isi", title: "Peruntukan",
        body: "Untuk apa voucher ini, mis. \"Pembayaran gaji, reimburse, dan operasional Desember\". Dicetak di kop voucher bersama Nomor, Nama pengaju, Tanggal, dan Nominal." },
      { route: "/unggah", target: "[data-tour=submitter]", action: "isi", title: "Diajukan oleh",
        body: "Nama, jabatan, dan tanda tangan pengaju yang dicetak di voucher. Pilih profil akun Anda atau isi manual." },
      { route: "/unggah", target: "[data-tour=approver]", action: "isi", title: "Disetujui oleh",
        body: "Pemberi persetujuan dari pihak klien (boleh kosong). Daftarnya diatur di Data Referensi → Penanda tangan." },
      { route: "/unggah", target: ".mode-cards", action: "klik", title: "Mode baca AI",
        body: "Total saja (bawaan): satu baris voucher per invoice. Rincian: satu baris per barang/jasa. Masih bisa diganti di draf." },
      { key: "metode", route: "/unggah", target: "[data-tour=upload-method]", action: "klik", title: "Cara hitung Pajak",
        body: "Berlaku untuk semua bukti di voucher ini. Dipotong: pajak dikurangi dari jumlah bukti (mis. PPh 23 vendor jasa). Ditambahkan: pajak ditanggung perusahaan dan ditambahkan ke jumlah bukti (mis. PPh 21). Bisa diubah di draf." },
      { route: "/unggah", target: "details.extras", action: "info", title: "Fitur tambahan",
        body: "Saluran dan tenggat, rekening tujuan, dan \"Atur pajak secara otomatis\" agar saran pajak langsung terpasang." },
      { route: "/unggah", target: ".drop", action: "isi", title: "File bukti",
        body: "Seret atau klik untuk memilih PDF atau foto invoice. Satu PDF boleh berisi beberapa invoice beserta Faktur Pajak dan timesheet: AI memisahkannya per bukti." },
      { route: "/unggah", target: "[data-tour=extra-costs]", action: "isi", title: "Biaya tanpa lampiran",
        body: "Biaya yang tidak punya file bukti, mis. Biaya Admin Bank. Isi uraian, jumlah, dan catatan untuk reviewer bila perlu. Tidak menghalangi pengajuan dan bisa diubah sebelum diajukan." },
      { route: "/unggah", target: ".upload-form .actions .btn.primary", action: "klik", real: true, title: "Simpan draf & lanjutkan",
        body: "AI mulai membaca dan Anda dibawa ke halaman draf. Lanjutkan dengan panduan \"Memeriksa dan melengkapi draf\"." },
    ],
  },
  {
    id: "P2", roles: SUBMITTERS, needs: "edit", title: "Memeriksa dan melengkapi draf",
    summary: "Cocokkan data hasil baca AI dengan bukti asli, lengkapi yang kurang, lalu simpan.",
    steps: [
      { title: "Memeriksa draf", action: "info",
        body: "Setiap bukti diperiksa satu per satu: bukti asli di samping, data di form, dan total selalu terlihat di bawah." },
      { route: DOC, tab: "data", target: ".ws-pdf, .proof-float", action: "periksa", title: "Bukti asli",
        body: "Cocokkan angka di form dengan bukti ini. Bisa di-zoom dan diputar. F2 menampilkan atau menyembunyikan." },
      { route: DOC, target: "[aria-label='Tampilan pratinjau bukti']", action: "klik", title: "Tampilan bukti",
        body: "Berdampingan, pop up yang bisa digeser, atau jendela terpisah untuk monitor kedua." },
      { route: DOC, target: ".ws-files", action: "klik", title: "Tab bukti",
        body: "Setiap bukti punya tab sendiri. ✓ berarti lengkap, ● angka berarti jumlah yang masih kurang. Alt+← / Alt+→ untuk pindah bukti." },
      { key: "tambah-bukti", route: DOC, target: ".ws-files .tab-add", action: "klik", real: true, title: "Tambah bukti",
        body: "Ada bukti yang tertinggal? Unggah file baru atau ambil halaman dari PDF yang sudah ada, tanpa membuat pengajuan baru." },
      { route: DOC, target: ".ws-tabs-row", action: "info", title: "Bagian form",
        body: "Data & rincian, Pajak, Tabel voucher, Lampiran, Penanda tangan & opsi, serta Info & kendala. Titik merah menandai bagian yang belum lengkap." },
      { route: DOC, tab: "data", target: "#sec-data", action: "isi", title: "Informasi utama",
        body: "Vendor, nomor, tanggal, dan total hasil baca AI. Kolom wajib yang kosong bergaris merah. Perbaiki bila berbeda dengan bukti." },
      { route: DOC, tab: "data", target: "#sec-rincian", action: "isi", optional: true, title: "Rincian barang/jasa",
        body: "Hanya di mode Rincian. Enter pindah ke sel berikutnya, Enter di baris terakhir menambah baris. Jumlah rincian harus sama dengan total bukti." },
      { route: DOC, tab: "data", target: "#sec-uraian", action: "isi", title: "Uraian transaksi",
        body: "Teks yang dicetak sebagai baris di voucher. Wajib diisi sebelum diajukan." },
      { route: DOC, target: "[data-tour=save]", action: "klik", real: true, title: "Simpan bukti",
        body: "Simpan setiap bukti setelah diubah (Ctrl+S). Pindah bukti tanpa menyimpan akan ditanyakan dulu." },
      { route: DOC, target: ".gap-btn", action: "klik", title: "Kelengkapan",
        body: "Daftar hal yang belum lengkap di semua bukti. Klik Perbaiki untuk langsung ke bukti, tab, dan kolomnya." },
    ],
  },
  {
    id: "P3", roles: SUBMITTERS, needs: "edit", title: "Mengatur pajak",
    summary: "Pilih cara hitung Pajak untuk voucher, pakai saran sistem, dan periksa DPP.",
    steps: [
      { key: "metode", route: DOC, tab: "pajak", target: ".tax-methodbar", action: "klik", title: "Cara hitung Pajak (semua bukti)",
        body: "Dipotong: pajak dikurangi dari jumlah bukti. Ditambahkan: pajak ditanggung perusahaan dan ditambahkan. Berlaku untuk semua bukti; mengubahnya menghitung ulang semua pajak." },
      { key: "semua", route: DOC, tab: "pajak", target: ".tax-allbar", action: "klik", real: true, title: "Isi dengan saran sistem",
        body: "Cara tercepat: jenis pajak dan DPP sesuai saran sistem diisikan ke bukti yang belum diatur. Pajak yang sudah Anda pilih tidak ditimpa. Bila semua sudah diatur, tombol ini mengganti semuanya (dengan konfirmasi)." },
      { key: "jenis", route: DOC, tab: "pajak", target: ".tax-panel", action: "isi", title: "Pajak per bukti",
        body: "Pilih jenis pajak (mis. PPh 23, atau Tanpa pajak) dan DPP-nya, lalu Terapkan pajak. \"Terapkan saran sistem\" di kanan atas memasang saran untuk bukti ini saja." },
      { route: DOC, tab: "pajak", target: ".tax-side", action: "periksa", title: "Ringkasan pajak",
        body: "Bukti mana yang sudah dan belum diatur pajaknya, serta total pajak voucher." },
      { key: "dpp", title: "Bila muncul \"cocokkan DPP\"", action: "periksa",
        body: "DPP diambil dari imbalan jasa yang dibaca AI dan belum dipastikan. Cocokkan angkanya dengan invoice; ubah bila berbeda. Peringatan yang sama tampil di bot Telegram." },
    ],
  },
  {
    id: "P4", roles: SUBMITTERS, needs: "edit", title: "Mengatur tabel voucher dan lampiran",
    summary: "Atur baris yang dicetak di voucher, tambah biaya admin, dan susun lampiran bukti.",
    steps: [
      { key: "tabel", route: DOC, tab: "tabel", target: ".vrows-table", action: "isi", title: "Baris voucher",
        body: "Semua uraian dan jumlah bisa diubah. Jumlah bukti dan nominal pajak yang diubah di sini ikut tersimpan ke data dan pajak bukti itu. Baris bukti yang sedang dibuka diberi warna." },
      { route: DOC, tab: "tabel", target: ".vrows-extra-bar", action: "klik", title: "Biaya tanpa lampiran",
        body: "Tambah biaya yang tidak punya bukti, seperti Biaya Admin Bank atau Biaya Transfer, beserta catatan untuk reviewer. Jumlah minus berarti potongan lain. Kolom Tanggal dan Qty ikut tercetak di voucher." },
      { route: DOC, tab: "tabel", target: ".vrows-head .actions", action: "klik", title: "Gabung, keterangan, kembalikan",
        body: "Centang beberapa baris lalu Gabungkan, tambah baris keterangan tanpa jumlah, atau kembalikan susunan bawaan." },
      { route: DOC, tab: "tabel", target: ".vrows-preview", action: "periksa", title: "Pratinjau tabel",
        body: "Tampilan tabel seperti di voucher. Jangan lupa Simpan tabel voucher setelah mengubah." },
      { key: "lampiran", route: DOC, tab: "lampiran", target: ".attach-global", action: "klik", title: "Tata letak lampiran",
        body: "Satu tata letak untuk seluruh voucher: 1, 2, 4, 6, 8, atau 10 bukti per lembar. Saran sistem mengikuti bentuk bukti; bon kecil muat lebih banyak per lembar." },
      { route: DOC, tab: "lampiran", target: ".attach-list", action: "isi", title: "Pengaturan per bukti",
        body: "Tampilkan atau sembunyikan, pilih halaman (mis. 1, 3-4), putar, dan ubah urutan dengan seret atau panah." },
      { route: DOC, tab: "lampiran", target: ".attach-preview", action: "periksa", title: "Pratinjau lembar lampiran",
        body: "Susunan lembar A4 lampiran. Kotak berwarna adalah bukti yang sedang dibuka." },
      { route: DOC, target: "[data-tour=simulate]", action: "klik", real: true, title: "Lihat simulasi voucher",
        body: "Voucher bertanda SIMULASI lengkap dengan lampiran, untuk dicek sebelum diajukan. Ukuran huruf tabel bisa diatur (Otomatis atau 7,5–11 pt) supaya kotak tanda tangan satu halaman dengan total, lalu klik Simpan untuk voucher ini." },
    ],
  },
  {
    id: "P5", roles: SUBMITTERS, needs: "edit", title: "Mengajukan dan menindaklanjuti kendala",
    summary: "Ajukan ke Finance Reviewer, lalu perbaiki dokumen yang dikembalikan.",
    steps: [
      { route: DOC, target: "[data-tour=submit]", action: "klik", real: true, title: "Ajukan untuk direview",
        body: "Aktif bila semua bukti lengkap, tersimpan, dan pajaknya dipilih. Klik untuk membuka \"Periksa sebelum diajukan\"." },
      { route: DOC, target: ".submit-review", action: "periksa", optional: true, title: "Periksa sebelum diajukan",
        body: "Lengkapi Peruntukan, tambah biaya tanpa lampiran (mis. Biaya Admin Bank) bila ada, lalu cek Total dibayar." },
      { route: DOC, target: "[data-tour=submit-now]", action: "klik", optional: true, real: true, title: "Ajukan sekarang",
        body: "Dokumen dikirim ke Finance Reviewer dan tidak bisa diedit sampai dikembalikan." },
      { route: DOC, tab: "info", target: "#sec-kendala", action: "periksa", title: "Kendala dan alasan pengembalian", optional: true,
        body: "Bila reviewer mengembalikan dokumen, alasannya ada di sini. Perbaiki bagian yang disebut, simpan, lalu ajukan lagi." },
      { route: "/pengajuan", target: ".filters", action: "klik", title: "Pengajuan Saya",
        body: "Saring status Draf untuk yang belum diajukan dan Ada kendala untuk yang menunggu perbaikan Anda." },
      { route: "/pengajuan", target: "table.docs, .empty-state", action: "periksa", title: "Daftar pengajuan",
        body: "Klik Request ID untuk membuka dokumen. Arahkan kursor ke status untuk melihat artinya." },
    ],
  },
  {
    id: "P6", roles: SUBMITTERS, title: "Profil, tanda tangan, dan bot Telegram",
    summary: "Siapkan data pengaju yang dicetak di voucher dan hubungkan bot Telegram.",
    steps: [
      { route: "/akun", target: "[data-tour=acc-submitter]", action: "isi", roles: ["PIC_KLIEN"], title: "Profil \"Diajukan oleh\" dan tanda tangan",
        body: "Jabatan, perusahaan/unit, dan tanda tangan elektronik Anda, dipakai otomatis di voucher bila pengajuan memilih \"Diisi PIC Klien\"." },
      { route: "/akun", target: "[data-tour=acc-telegram]", action: "klik", title: "Hubungkan bot Telegram",
        body: "Klik untuk mendapat kode sekali pakai, lalu kirim kode itu ke bot. Password tidak pernah diketik di chat." },
      { title: "Memakai bot Telegram", action: "info",
        body: "Kirim foto atau PDF invoice ke bot untuk membuat draf. Bot menampilkan ringkasan, saran pajak per bukti, cara hitung Pajak (➖ dipotong / ➕ ditambahkan), dan simulasi voucher, lalu Anda bisa mengajukan dari chat. Bot juga memberi tahu bila dokumen dikembalikan." },
    ],
  },

  // --- Finance Reviewer ---
  {
    id: "R1", roles: ["FINANCE_REVIEWER"], title: "Menemukan dokumen yang harus ditinjau",
    summary: "Peninjauan Saya dan Dashboard Antrean, urut menurut tenggat.",
    steps: [
      { route: "/peninjauan", target: "table.docs, .empty-state", action: "periksa", title: "Peninjauan Saya",
        body: "Dokumen siap ditinjau yang ditugaskan kepada Anda. Dahulukan tenggat terdekat, lalu klik Tinjau." },
      { route: "/antrean", target: ".status-strip", action: "klik", title: "Dashboard Antrean",
        body: "Semua dokumen; klik status untuk menyaring." },
      { route: "/antrean", target: ".filters", action: "isi", title: "Filter",
        body: "Saring menurut klien, reviewer, kata kunci, bermasalah, atau tenggat dekat." },
    ],
  },
  {
    id: "R2", roles: ["FINANCE_REVIEWER"], needs: "review", title: "Meninjau voucher",
    summary: "Lihat setiap bukti, cocokkan data, pajak, tabel, dan lampiran.",
    steps: [
      { route: DOC, tab: "data", target: ".ws-files", action: "klik", title: "Lihat semua bukti",
        body: "Setiap bukti ditandai \"belum dilihat\" sampai dibuka. Pastikan semuanya \"dilihat\" sebelum memutuskan." },
      { route: DOC, target: ".ws-pdf, .proof-float", action: "periksa", title: "Bukti asli",
        body: "Bandingkan dengan data di form. Bisa pop up atau jendela terpisah untuk monitor kedua." },
      { route: DOC, tab: "data", target: ".ro-data", action: "periksa", title: "Data & rincian",
        body: "Vendor, nomor, tanggal, total, dan uraian. Kolom yang diubah PIC atau ditandai sistem diberi penanda." },
      { key: "pajak", route: DOC, tab: "pajak", target: ".tax-layout", action: "periksa", title: "Pajak",
        body: "Cara hitung Pajak dan pajak per bukti. Perhatikan penanda \"nominal pajak diubah PIC\" dan \"cocokkan DPP\"." },
      { key: "tabel", route: DOC, tab: "tabel", target: ".vrows", action: "periksa", title: "Tabel voucher",
        body: "Baris yang akan dicetak, termasuk biaya bertanda \"tanpa lampiran\" (mis. Biaya Admin Bank) beserta catatan PIC, dan jumlah yang diubah PIC." },
      { key: "lampiran", route: DOC, tab: "lampiran", target: ".attach", action: "periksa", title: "Lampiran",
        body: "Bukti yang dilampirkan, halaman yang dipilih, dan tata letak per lembar." },
      { route: DOC, target: "[data-tour=simulate]", action: "klik", real: true, title: "Simulasi voucher",
        body: "Lihat voucher lengkap dengan lampiran sebelum menyetujui." },
    ],
  },
  {
    id: "R3", roles: ["FINANCE_REVIEWER"], needs: "review", title: "Menyetujui atau mengembalikan",
    summary: "Bereskan kendala, cek rekening, lalu Setujui atau Kembalikan ke PIC dengan alasan.",
    steps: [
      { route: DOC, tab: "info", target: "#sec-kendala", action: "periksa", title: "Kendala", optional: true,
        body: "Kendala yang menahan persetujuan harus beres dulu. Pengingat (abu-abu) tidak menahan." },
      { key: "rekening", route: DOC, target: ".account-confirm", action: "isi", optional: true, title: "Cek rekening",
        body: "Muncul bila rekening belum terverifikasi atau berbeda dengan data vendor. Cocokkan ke sumber tepercaya (mis. telepon vendor), centang, dan tulis caranya." },
      { route: DOC, target: "[data-tour=return]", action: "klik", real: true, title: "Kembalikan ke PIC",
        body: "Ada yang salah, termasuk salah ketik kecil? Kembalikan dengan alasan yang jelas; PIC membacanya di Info & kendala dan di bot." },
      { route: DOC, target: "[data-tour=approve]", action: "klik", real: true, title: "Setujui voucher",
        body: "Nomor voucher dan tanda tangan elektronik dibuat. Tombol aktif bila tidak ada kendala dan rekening sudah dicek." },
    ],
  },

  // --- Service Lead ---
  {
    id: "L1", roles: ["SERVICE_LEAD"], title: "Memantau antrean dan mengalihkan reviewer",
    summary: "Status, beban reviewer, pengalihan, dan rekap voucher.",
    steps: [
      { route: "/antrean", target: ".status-strip", action: "klik", title: "Status dokumen",
        body: "Jumlah per status; klik untuk menyaring antrean." },
      { route: "/antrean", target: ".load-panel", action: "periksa", title: "Beban reviewer",
        body: "Jumlah dokumen yang sedang ditangani setiap Finance Reviewer." },
      { route: "/antrean", target: "[data-tour=reassign], table.docs, .empty-state", action: "klik", real: true, title: "Alihkan reviewer",
        body: "Tombol Alihkan di baris dokumen siap ditinjau memindahkan dokumen ke reviewer lain untuk meratakan beban." },
      { route: "/rekap-voucher", target: ".page-head", action: "periksa", title: "Rekap voucher",
        body: "Rekap voucher terbit per periode dan klien, bisa diunduh." },
    ],
  },
];

/** Panduan pertama yang ditawarkan kartu sambutan, menurut peran. */
export function firstGuide(roles: Role[]): Guide | undefined {
  return forRoles(roles)[0];
}

export function forRoles(roles: Role[]): Guide[] {
  return GUIDES.filter((g) => g.roles.some((r) => roles.includes(r)));
}

export const ACTION_LABEL: Record<StepAction, string> = { klik: "Klik", isi: "Isi", periksa: "Periksa", info: "Info" };

/** Arti setiap status dan siapa yang bertindak (Pusat Panduan dan penjelasan chip status). */
export const STATUS_HELP: Record<string, { text: string; who: string }> = {
  QUEUED: { text: "Menunggu giliran dibaca AI.", who: "Sistem" },
  PROCESSING: { text: "AI sedang membaca invoice.", who: "Sistem" },
  DRAFT: { text: "Belum diajukan. PIC memeriksa data, pajak, tabel, dan lampiran.", who: "PIC Klien / Intake Support" },
  READY_FOR_REVIEW: { text: "Sudah diajukan, menunggu keputusan Finance Reviewer.", who: "Finance Reviewer" },
  EXCEPTION: { text: "Ada kendala atau dikembalikan reviewer. PIC memperbaiki lalu mengajukan lagi.", who: "PIC Klien / Intake Support" },
  AMIGA_REVIEWED: { text: "Disetujui. Nomor voucher dan tanda tangan elektronik sudah dibuat.", who: "Selesai, siap diserahkan" },
  SENT_TO_CLIENT: { text: "Voucher sudah diserahkan ke klien.", who: "Selesai" },
  CANCELLED: { text: "Pengajuan dibatalkan.", who: "Selesai" },
};

export const SHORTCUTS: [string, string][] = [
  ["Ctrl+S", "Simpan bukti yang sedang dibuka"],
  ["Alt+← / Alt+→", "Pindah ke bukti sebelumnya / berikutnya"],
  ["F2", "Tampilkan atau sembunyikan bukti asli"],
  ["Esc", "Keluar layar penuh, tutup dialog atau panduan"],
  ["← / →", "Langkah panduan sebelumnya / berikutnya"],
];
