# Tracking Tugas — Feedback Owner AMIGA

Sumber: **Ringkasan Pemahaman Feedback Owner AMIGA** (18 Okt 2026, 12 masukan owner), ditambah feedback owner setelahnya.
Dokumen acuan lain: [BRD v3.0](../readme/BRD_AMIGA_Robot_Admin_v3.0.pdf) · [PRD v3](../readme/PRD_AMIGA_Robot_Admin_v3.pdf) · [BPMN v2](../readme/AMIGA_Robot_Admin_Invoice_to_Voucher_v2.png)

**Cara pakai**

- `[x]` selesai · `[ ]` belum · 🔄 sedang dikerjakan · ❓ menunggu jawaban owner/tim
- Setiap tugas punya ID (mis. `T3.2`). Sebut ID-nya saat minta update, misalnya "T6.1 sudah selesai".
- Saat tugas selesai: centang, isi kolom commit, perbarui ringkasan progres, lalu commit dan push.
- Nomor `#1`–`#12` merujuk ke nomor masukan owner di dokumen ringkasan.

_Terakhir diperbarui: 8 Des 2026_

---

## Ringkasan progres

| Tahap | Isi | Ukuran | Selesai | Status |
| --- | --- | --- | --- | --- |
| 1 | Istilah, judul PDF, kategori, rekening tidak dicetak, nama pengaju bebas, Telegram pilih perusahaan | Kecil | 7/8 | 🔄 sisa T1.4 |
| 2 | Lampiran bukti di PDF, batas 20 bukti reimburse | Sedang | 6/6 | ✅ |
| 3 | Alur draf: PIC edit per invoice, simulasi voucher, reviewer hanya menyetujui | Besar | 7/7 | ✅ |
| 4 | Pajak: tabel tarif, NPWP, saran AI, potongan di voucher | Besar | 8/8 | ✅ |
| 5 | Konfirmasi tarif pajak | Kecil | 1/2 | ❓ PPh 26 |
| 6 | Feedback owner 19–20 Okt (kop voucher, PPN, tabel voucher) | Sedang | 4/4 | ✅ |
| 7 | Pertanyaan terbuka ke owner | — | 0/4 | ❓ |
| 8 | Dokumen & rilis (BRD, PRD, BPMN, buku panduan, deploy) | Sedang | 3/8 | ⏳ |
| 9 | Feedback owner 20 Okt (PPN per invoice, PPh per baris, navigasi cepat layar tinjau) | Besar | 8/8 | ✅ |
| 10 | Mengurangi ketergantungan AI: isi manual, subtotal otomatis, beberapa vendor per voucher, pintasan rekening vendor | Besar | 6/6 | ✅ |
| 11 | Format voucher mengikuti contoh owner (No. 1702 & 1944): kop data, kolom tabel, satu baris per invoice, kotak Diketahui oleh | Besar | 0/9 | ⏳ (4 perlu konfirmasi) |
| 12 | Berkas invoice banyak halaman (invoice + Faktur Pajak + timesheet) | Kecil | 2/2 | ✅ |
| 13 | Feedback uji coba 21–22 Okt: rekening opsional, alur simpan jelas, tampilan HP, full fit layar lebar & hide sidebar desktop | Sedang | 6/6 | ✅ |
| 14 | Mode AI total saja/rincian, rekening jadi fitur tambahan, pajak otomatis/manual, profil & tanda tangan pengaju, pratinjau voucher, estimasi biaya AI | Besar | 10/10 | ✅ |
| 15 | Toggle "Diajukan oleh" (profil PIC terkunci / isi manual), banyak invoice dalam satu PDF (pindai per 5 halaman, satu bukti per invoice, rentang halaman bisa diubah), tanda tangan di mode gelap, PPN "harga belum termasuk PPN" | Besar | 9/9 | ✅ |
| 16 | Pemisahan invoice gabungan on-demand (tombol AI) & saran PPh 23 imbalan jasa (merging branch `feat/pisah-invoice-gabungan` ke `main`) | Sedang | 8/8 | ✅ |
| 17 | Perbaikan Multi-Invoice DSS, Deteksi Total Gambar, & Otomatisasi Pajak | Sedang | 7/7 | ✅ |
| 18 | Sorting Tabel Riwayat & Akurasi Deteksi Pajak AI (Kontrak Jasa DSS & Eliminasi Kode Driver) | Sedang | 7/7 | ✅ |
| 19 | Feedback tim 24 Okt: saran PPN + PPh otomatis masuk voucher, langkah pajak di bot Telegram, tutorial di dalam aplikasi, dokumentasi | Besar | 5/5 | ✅ |
| 20 | Feedback 6 Nov: layar pengisian ala Accurate (layar penuh, pop up bukti, penanda kelengkapan), PPN dihapus, PPh dikurangi/ditambahkan per bukti, tabel dan lampiran voucher bisa diatur | Besar | 11/12 | 🔄 sisa reset data di database lokal (T20.11); `08ed446` |
| 21 | Review Tahap 20 (6 Nov): tabel voucher bebas diubah (uraian PPh, baris tambahan, nominal PPh), sorot baris bukti aktif, unggah bukti tambahan di draf, dialog di dalam aplikasi, perbaikan Terapkan saran sistem, cara hitung PPh per voucher, tata letak lampiran global 1–10, lampiran ganda cukup sekali | Besar | 12/12 | ✅ |
| 22 | Panduan dalam aplikasi per peran (PIC, Finance Reviewer, Service Lead): Pusat Panduan, alur lintas halaman yang membuka tab, penanda Klik/Isi/Periksa, bisa diputar ulang | Sedang | 7/7 | ✅ |
| 23 | Feedback klien 6 Des: ganti pajak di draf banyak bukti, nomor & nama pengaju di voucher, biaya tanpa lampiran sebelum Ajukan, "PPh" jadi "Pajak", Peruntukan, kolom Tanggal & Qty | Sedang | 8/8 | ✅ belum di-commit; U23.1 (format nomor voucher) masih dibahas |
| 25 | Lepas dari AWS: deploy di VPS klien (skrip + Docker), AI pindah ke OpenAI `gpt-6-luna` (Bedrock alternatif), model dan biaya AI per pengajuan, panduan kunci OpenAI, domain, ganti model, serah terima | Besar | 12/13 | 🔄 `6e8792d`; T25.12 butuh kunci OpenAI asli |
| 26 | Kotak tanda tangan voucher tidak terpisah dari tabel (mode Otomatis), ukuran huruf tabel bisa diatur dari pratinjau simulasi, test menyeluruh, docs serah terima disatukan | Sedang | 10/10 | ✅ belum di-commit |

---

## Tahap 1 — Istilah & kategori (spesifikasi 2.A, 2.E, 2.F)

| ID | Tugas | Masukan | Status | Commit |
| --- | --- | --- | --- | --- |
| T1.1 | Menu "Unggah Dokumen" diganti "Pembuatan Voucher" | #1 | [x] | `2644eb8` |
| T1.2 | Judul PDF menjadi "Voucher Pengeluaran" | #10 | [x] | `2644eb8` |
| T1.3 | "Jenis permintaan" menjadi kategori (Vendor / Reimburse / Lainnya), divalidasi server, data lama dimigrasi | #10 | [x] | `2644eb8` |
| T1.4 | Daftar kategori **bisa ditambah admin** (sekarang masih tetap di kode: `REQUEST_CATEGORIES`) | #10 | [ ] | — |
| T1.5 | Kategori jadi filter di Dashboard Antrean, Voucher, dan Pengajuan Saya; tidak dicetak di PDF | #10 | [x] | `2644eb8` |
| T1.6 | Rekening tujuan tidak dicetak di voucher; cek rekening palsu tetap jalan di sistem (bagian rekening **diganti oleh T14.3**: rekening dicetak bila fitur rekening diaktifkan) | #6 | [x] | `2644eb8` |
| T1.7 | Nama "Diajukan oleh" diketik bebas (default nama PIC); spesimen PIC tidak dicetak bila nama lain | #8 | [x] | `2644eb8` |
| T1.8 | Telegram: pilihan perusahaan juga muncul saat kirim foto; kategori lewat tombol | #5 | [x] | `2644eb8` |

## Tahap 2 — Lampiran & reimburse (spesifikasi 2.B, 2.E)

| ID | Tugas | Masukan | Status | Commit |
| --- | --- | --- | --- | --- |
| T2.1 | Halaman 2 dst. voucher berisi lampiran semua bukti (vektor, berlabel) | #7 | [x] | `18cfe86` |
| T2.2 | Beberapa bon digabung satu halaman (reimburse 4 per halaman, lainnya 1 per halaman) | #7 | [x] | `18cfe86` |
| T2.3 | Reimburse sampai 20 bukti; kategori lain tetap maks. 10 | #11 | [x] | `18cfe86` |
| T2.4 | Reimburse: struk/nota sah, boleh banyak vendor (aturan satu vendor/rekening tidak berlaku) | #11 | [x] | `18cfe86` |
| T2.5 | Reimburse: wajib hanya tanggal dan total; rekening vendor tidak dicek (dibayar ke karyawan) (bagian rekening **diganti oleh T14.3**: rekening hanya diisi bila fitur rekening aktif) | #11 | [x] | `18cfe86` |
| T2.6 | Test reimburse (lampiran, batas, aturan) | — | [x] | `18cfe86` |

## Tahap 3 — Alur draf (spesifikasi 2.C)

| ID | Tugas | Masukan | Status | Commit |
| --- | --- | --- | --- | --- |
| T3.1 | Status baru `DRAFT`: hasil AI berhenti di draf (atau EXCEPTION bila ada kendala wajib) | #2 | [x] | `e456f7a` |
| T3.2 | Data disimpan dan diedit **per invoice** oleh PIC; voucher disusun dan diverifikasi ulang setiap simpan | #3 | [x] | `e456f7a` |
| T3.3 | Simulasi Voucher Pengeluaran (bertanda SIMULASI, lengkap dengan lampiran) | #4 | [x] | `e456f7a` |
| T3.4 | Simulasi bisa dilihat layar penuh, tab baru, dan diunduh | #4 | [x] | `0ed9289` |
| T3.5 | PIC mengirim draf ke Finance Reviewer; ditolak bila masih ada kendala wajib | #2 | [x] | `e456f7a` |
| T3.6 | Finance Reviewer **tidak bisa mengedit**: hanya Setujui atau Kembalikan ke PIC; pengirim draf dihitung pihak pengaju (SoD) | #2 | [x] | `e456f7a` |
| T3.7 | Telegram: tombol "Kirim ke reviewer" untuk draf, pesan data belum lengkap diringkas | #2 | [x] | `e456f7a`, `1e2ea1a` |

## Tahap 4 — Pajak (spesifikasi 2.D)

| ID | Tugas | Masukan | Status | Commit |
| --- | --- | --- | --- | --- |
| T4.1 | Tabel tarif pajak (PPh 21 non final, PPh 23, PPh 4 ayat 2, PPh 26, Tanpa potongan), bisa diubah Service Lead / System Admin | #9, #12 | [x] | `4047cf6` |
| T4.2 | Tarif mengikuti NPWP vendor dari Data Referensi; bisa diubah PIC per invoice | #9 | [x] | `4047cf6` |
| T4.3 | DPP otomatis dari rincian tanpa baris PPN | #9 | [x] | `4047cf6` |
| T4.4 | AI menyarankan jenis pajak (cadangan aturan kata kunci); PPh 21 untuk PT/CV dikoreksi ke PPh 23; reimburse Tanpa potongan | #12 | [x] | `4047cf6` |
| T4.5 | PIC **wajib memilih** pajak tiap bukti sebelum kirim; saran AI tidak berlaku otomatis | #12 | [x] | `7b8e445` |
| T4.6 | Voucher mencetak jumlah tagihan, potongan per invoice, dan total dibayarkan (bersih) | #9 | [x] | `4047cf6` |
| T4.7 | Tabel voucher, CSV, rekap, dan Telegram memakai nilai bersih | #9 | [x] | `4047cf6` |
| T4.8 | Perubahan pajak tercatat di jejak audit | — | [x] | `4047cf6` |

## Tahap 5 — Konfirmasi tarif

| ID | Tugas | Status | Commit |
| --- | --- | --- | --- |
| T5.1 | Tarif PPh 21, PPh 23, PPh 4 ayat 2, dan Tanpa potongan dikonfirmasi tim (label "perlu dikonfirmasi" dicabut) | [x] | `4809b51` |
| T5.2 | PPh 26: owner menulis "Ppn 26 (luar negeri)". Maksudnya PPh 26 atau PPN luar negeri? | ❓ | — |

## Tahap 6 — Feedback owner 19–20 Okt 2026

| ID | Tugas | Status | Commit |
| --- | --- | --- | --- |
| T6.1 | Kop voucher memakai **logo klien** (diunggah PIC Klien atau System Admin) | [x] | `82be79e` |
| T6.2 | Klien, Request ID, vendor, No./Tgl. invoice, rekening, catatan e-sign, dan teks batas otorisasi **tidak dicetak** di voucher | [x] | `82be79e` |
| T6.3 | PPN tidak diperhitungkan lagi: baris PPN tidak dicetak, voucher memakai total invoice termasuk PPN, PPh dihitung dari nilai sebelum PPN | [x] | `5305fec` |
| T6.4 | Tabel voucher jadi No · Uraian · Jumlah: PPN dilebur ke nilai barang, potongan PPh jadi baris bernomor tepat di bawah barangnya | [x] | `ecfdf59` |

## Tahap 7 — Pertanyaan terbuka ke owner

| ID | Pertanyaan | Status | Jawaban |
| --- | --- | --- | --- |
| T7.1 | Kategori apa saja selain Pembayaran vendor dan Reimburse (kas kecil, uang muka, perjalanan dinas)? | ❓ | — |
| T7.2 | Jenis pajak yang paling sering dipakai klien AMIGA; apakah ada daftar tarif resmi dari konsultan pajak? | ❓ | — |
| T7.3 | Benarkah reimburse karyawan (bon tol, parkir) tidak dipotong PPh? (sementara: saran Tanpa potongan, PIC tetap boleh memilih) | ❓ | — |
| T7.4 | PPh 26 atau PPN luar negeri? (lihat T5.2) | ❓ | — |

## Tahap 8 — Dokumen & rilis

| ID | Tugas | Status | Catatan |
| --- | --- | --- | --- |
| T8.1 | Perbarui BPMN: alur draf (PIC edit → simulasi → kirim), reviewer tanpa edit | [ ] | BPMN v2 masih alur lama (reviewer mengoreksi) |
| T8.2 | BRD v3.0 (as-built 27 Okt 2026): 18 perubahan D1–D18 terhadap v2.0 (alur draf, kategori, reimburse, banyak invoice per PDF, mode baca AI, pajak dan PPN, DPP PPh 23 imbalan jasa, format voucher, rekening opsional, isi manual, profil pengaju, bot @amiga_online_ro_bot, kemudahan pakai, biaya AI, lokasi server, status DRAFT), epic dan UAT diperbarui, pertanyaan terbuka dan lembar persetujuan. Sisa format voucher Tahap 11 dicatat sebagai backlog | [x] | `df19cf6` |
| T8.3 | Perbarui PRD (v3.1): FR baru Tahap 1–6, 9, dan 10 (isi manual saat AI bermasalah, VENDOR_MISMATCH jadi peringatan, cek rekening per invoice); FR-5.2 (teks batas otorisasi) dicabut owner; batas 5 halaman per file dihapus (T12.1); rekening tidak wajib (T13.1) | [ ] | |
| T8.4 | Perbarui SOP (`docs/sop.md`) untuk alur draf dan pajak (termasuk PPN dan PPh per baris, Tahap 9), isi manual saat AI bermasalah, dan konfirmasi beberapa vendor (Tahap 10), lalu jalankan `POST /reindex` | [ ] | Asisten AI menjawab dari SOP |
| T8.5 | Deploy ulang ke EC2 (`git pull` lalu skrip deploy) | [ ] | Skrip deploy disimpan lokal (diabaikan git) |
| T8.8 | Perbarui BRD/PRD/SOP/User Guide untuk Tahap 20: PPN dihapus, PPh dipotong/ditambahkan per bukti, tabel voucher dan lampiran diatur PIC, layar pengisian bertab (layar penuh, pop up bukti, penanda kelengkapan); jalankan `POST /reindex` setelah SOP diubah; Tahap 21 (PPh per voucher, tabel voucher bebas diubah, lampiran global) dan Tahap 22 (panduan dalam aplikasi per peran, Pusat Panduan); Tahap 23 (istilah "Pajak" untuk label umum, langkah Periksa sebelum diajukan, biaya tanpa lampiran, Peruntukan, kop voucher Nomor/Nama/Nominal, kolom Tanggal dan Qty) | [ ] | Dari T20.12 dan T23.6 |
| T8.9 | Perbarui BRD/PRD/User Guide untuk Tahap 25: AI bawaan OpenAI (`gpt-6-luna`, embedding `text-embedding-3-small`), Bedrock alternatif, server VPS klien (bukan EC2), model dan biaya per pengajuan di kartu Biaya AI; `docs/user-guide/build_user_guide.py` masih menyebut Nova/Titan | [ ] | Dari T25.13 |

## Tahap 20 — Feedback 6 Nov 2026: layar pengisian ala Accurate, PPN dihapus, PPh ditambahkan, tabel & lampiran voucher bisa diatur

Status: **dieksekusi 6 Nov 2026 (`08ed446`).** Sisa: reset data transaksi di database lokal (T20.11); pembaruan dokumen dicatat sebagai T8.8. Wireframe: https://claude.ai/artifact/8gsgA1WsE3eSRVJ4VnPrV6 (8 papan).

### 20.A Pemahaman permintaan

1. **Layar pengisian ala Accurate** (PIC dan Reviewer): form bertab, grid rincian, footer total dan tombol yang selalu terlihat. Ada **mode layar penuh**; bukti tampil sebagai **pop up** mengambang (geser, ubah ukuran, perkecil, zoom, putar) atau di **jendela terpisah** untuk monitor kedua. Reviewer memakai kerangka yang sama, baca saja.
2. **PPN dihapus total**: tidak ada deteksi, saran, pengaturan, perhitungan, maupun baris PPN. Bila PPN tercetak di bukti, PPN cukup ikut menjadi total bukti itu. Kesalahan isi bukti adalah urusan bukti, bukan aplikasi.
3. **Cara hitung PPh per bukti**: *dikurangi* (jumlah bukti − PPh, perilaku sekarang) atau *ditambahkan* (jumlah bukti + PPh, hitungan sederhana: PPh = tarif × DPP). Dipilih dan dicek per bukti, bisa diubah selama draf. Ada tombol **Terapkan saran sistem** per bukti dan untuk semua bukti.
4. **Tabel voucher bisa diubah PIC**: uraian, urutan, gabung/pisah baris, baris keterangan tanpa jumlah. Jumlah dan baris PPh dikunci dari bukti supaya total selalu benar.
5. **Lampiran voucher bisa diatur**: tiap bukti bisa ditampilkan/disembunyikan, pilih halaman, urutan, putar.
6. **Tata letak lampiran per bukti** (penting untuk struk kecil reimburse): 1/2/4/6/8 per halaman, dengan saran sistem berdasarkan bentuk dan ukuran bukti.
7. Usulan yang disetujui: U1 total dihitung ulang saat mengetik, U2 penanda kelengkapan yang jelas (prioritas), U3 pintasan keyboard, U4 zoom dan putar bukti.

### 20.B Library

**Tidak ada library baru.**

| Kebutuhan | Dipakai |
| --- | --- |
| Ikon | `lucide-react` (sudah ada) |
| Pratinjau bukti | `PdfFrame` (`components/ui.tsx`) dipakai ulang di pop up dan jendela terpisah |
| Dialog, peringatan | `Modal`, `Alert` (`components/ui.tsx`) |
| Lompat ke bagian/kekurangan | `SectionNav`, `Anchor`, `jumpTo` (`components/SectionNav.tsx`) |
| Panel pajak | `TaxPanel.tsx` (dirampingkan) |
| Pop up geser + ubah ukuran | Pointer Events + CSS bawaan, komponen baru `components/FloatingPreview.tsx` |
| Geser urutan baris/lampiran | HTML5 drag-and-drop bawaan + tombol ↑↓ (cadangan keyboard) |
| Jendela terpisah | `window.open` + `BroadcastChannel` bawaan |
| PDF lampiran (backend) | `fpdf2` dan `pypdf` yang sudah dipakai `voucher_attachments.py` |
| Ukuran bukti untuk saran tata letak | `pypdf` (ukuran halaman) dan `Pillow` (gambar), keduanya sudah terpasang |
| Test | `pytest`, `cypress`, `tsc --noEmit` |

### 20.C Langkah perubahan

Urutan: 2 → 3 → 4/5/6 (backend) → 1 dan U1–U4 (frontend), supaya tampilan dibangun di atas data yang sudah final.

**PPN dihapus (2)**
- `tax_service.py`: hapus `VAT_LINE`, `is_vat_line`, `line_is_vat`, `vat_settings`, `suggest_vat`, `vat_breakdown`, `total_dpp`, `printed_vat`, `VatLine`, `Summary.vat`, bagian PPN di `summary()`/`label()`/`groups()`. DPP = subtotal baris (atau total bukti bila tanpa rincian). Saran PPh 23 imbalan jasa DSS yang bergantung pada PPN ikut hilang; PIC mengatur DPP lewat PPh per baris.
- `extraction_service.py` dan `invoice_split.py`: AI tidak lagi diminta membaca PPN (`vat_printed`, `fee_matches_vat`, label "Jumlah PPN").
- `voucher_service.py`: hapus pembagian PPN dan teks "(termasuk PPN)".
- `routers/documents.py`, `schemas.py`, `types.ts`: hapus field `vat`; payload lama yang masih mengirim `vat` diabaikan.
- `telegram_bot.py`: hapus langkah PPN.
- `TaxPanel.tsx`, `DocumentPage.tsx`: hapus semua kontrol dan teks PPN.

**PPh ditambahkan, per bukti (3)**
- Disimpan di `files.data.tax.method` (`deduct` bawaan | `add`), **tanpa migrasi**.
- `tax_service.Summary`: total dibayar = Σ per bukti (jumlah − PPh atau jumlah + PPh). Cek per bukti: pajak dipilih dan cara hitung terisi.
- `voucher_service.py`: baris PPh "(x)" bila dikurangi, "PPh 23 ditanggung perusahaan (2% × DPP)" tanpa kurung bila ditambahkan.
- Endpoint baru `POST /documents/{id}/files/{pos}/tax/apply-suggestion` (tombol Terapkan saran sistem per bukti, cara hitung tetap, tercatat di audit). Untuk semua bukti dipakai endpoint lama `POST /documents/{id}/tax/apply-all` (menimpa pajak semua bukti; layar meminta konfirmasi bila ada bukti yang sudah diatur).
- Telegram: pilihan cara hitung lewat tombol saat mengatur pajak.

**Tabel voucher bisa diubah (4)**
- Migrasi alembic: kolom `documents.voucher_rows` (JSONB, null = bawaan).
- `voucher_service.default_rows(doc)` menyusun baris bawaan (sumber: bukti/pajak, kunci `file:1`, `tax:1`); `apply_overrides()` menerapkan uraian, urutan, gabungan, dan baris keterangan. Jumlah selalu diambil ulang dari bukti; bila bukti berubah, override yang tidak cocok dibuang dengan pemberitahuan.
- Endpoint `PUT/DELETE /documents/{id}/voucher-rows` (hanya PIC saat DRAFT/EXCEPTION).
- Frontend: tab "Tabel voucher" dengan pratinjau langsung.

**Lampiran bisa diatur (5, 6)**
- Disimpan di `files.data.attachment`: `{show, pages, per_page, rotate, order}`, tanpa migrasi.
- `voucher_attachments.py`: hormati `show`/`pages`/`rotate`/`order`; `_grid()` mendukung 1, 2, 4, 6, 8 per halaman; bukti dengan tata letak sama digabung dalam satu halaman.
- `recommend_layout(file)`: invoice/A4 → 1; struk sempit-tinggi → 4 atau 6; struk sangat kecil (tol, parkir) → 6 atau 8; dipilih jumlah terbanyak yang masih menjaga perkiraan ukuran huruf ≥ 7 pt.
- Endpoint `PUT /documents/{id}/files/{pos}/attachment` dan `POST /documents/{id}/attachments/recommend`.
- Frontend: tab "Lampiran" dengan pilihan tata letak bergambar dan pratinjau halaman A4.

**Layar pengisian (1, U1–U4)**
- `DocumentPage.tsx`: header form, tab bukti dengan penanda kelengkapan, tab bagian (Data & rincian · Pajak · Tabel voucher · Lampiran · Penanda tangan & opsi · Info & kendala), grid rincian (Enter pindah sel, Enter di baris terakhir menambah baris), footer lengket dengan total live (U1).
- `components/Completeness.tsx` (baru, U2): satu fungsi `checkFile(file)` → daftar kekurangan; dipakai tab bukti, titik merah tab bagian, garis merah kolom, tombol "N hal belum lengkap", dan daftar "Perbaiki →".
- Mode layar penuh: `.shell.focus-mode` di `Layout.tsx`, disimpan di `localStorage`.
- `components/FloatingPreview.tsx` (baru): pop up, zoom, pas lebar, putar (U4), perkecil jadi kapsul. Route baru `/dokumen/:id/bukti` untuk jendela terpisah.
- Pintasan (U3): `Ctrl+S` simpan, `Alt+←/→` pindah bukti, `F2` tampilkan/sembunyikan pratinjau, `Esc` keluar layar penuh. Dipasang hanya di halaman ini.
- Reviewer: kerangka sama, baca saja; tab bukti menandai "sudah dilihat"; footer Setujui/Kembalikan.

**Data trial (Q7)**: transaksi lama di-reset dengan `backend/scripts/reset_transactions.py` saat eksekusi (data referensi dan akun tetap).

### 20.D Test singkat

| Bagian | Test | Jenis |
| --- | --- | --- |
| 2 | Bukti dengan baris "PPN 11%": total bukti dipakai apa adanya, tidak ada key `vat` di ringkasan | pytest |
| 2 | Voucher tidak memuat kata "PPN" atau "(termasuk PPN)" dari sistem | pytest |
| 2 | Payload pajak dengan `vat` lama tetap 200 | pytest |
| 3 | 10.000.000, PPh 23 2%: `deduct` → 9.800.000; `add` → 10.200.000 | pytest |
| 3 | Dua bukti beda cara hitung dalam satu voucher: total = Σ per bukti | pytest |
| 3 | Terapkan saran sistem satu bukti: cara hitung tetap, tercatat di riwayat, 409 setelah diajukan | pytest |
| 4 | Ubah uraian/urutan/gabung: total tabel tetap = total dibayar; jumlah tidak bisa diubah lewat API | pytest |
| 4 | Bukti dihapus setelah override: override bukti itu dibuang, tidak error | pytest |
| 5 | `show=false` → halaman lampiran berkurang | pytest |
| 6 | `recommend_layout`: invoice A4 → 1, struk tol → 6/8; `_grid(6)` = 3×2 | pytest |
| 1 | Layar penuh: sidebar hilang, Esc kembali, diingat setelah reload | cypress |
| 1 | Pop up berganti saat tab Bukti 2 diklik; diperkecil jadi kapsul; F2 | cypress |
| U2 | Bukti tanpa uraian: tab bertitik merah, tombol Ajukan menyebut jumlah kekurangan, "Perbaiki" fokus ke kolom | cypress |
| U1 | Ubah total: footer berubah sebelum simpan | cypress |
| 1 | Reviewer: input tidak bisa diedit, footer Setujui/Kembalikan | cypress |
| semua | `npm run typecheck`, `npm run build`, seluruh `pytest` | lokal |

### 20.E Jawaban open questions (6 Nov)

| ID | Jawaban |
| --- | --- |
| Q1 | Tidak perlu dikenali. PPN tidak masuk baris voucher; bila ada di bukti, ikut total bukti |
| Q2 | Tidak perlu, sama dengan Q1 |
| Q3 | Hitung sederhana, dicek per bukti |
| Q4 | Per bukti, bisa diubah di draf, plus tombol Terapkan saran sistem |
| Q5 | Pop up dan jendela terpisah, keduanya |
| Q6 | Reviewer ikut kerangka yang sama |
| Q7 | Status masih trial: data transaksi lama di-reset |
| U1–U4 | Disetujui; U2 prioritas |

### 20.F Tugas

| ID | Tugas | Status | Commit |
| --- | --- | --- | --- |
| T20.1 | Backend: PPN dihapus dari pajak, ekstraksi AI, pemisahan invoice, voucher, label | [x] | `08ed446` |
| T20.2 | Bot Telegram: langkah PPN dihapus, pilihan cara hitung PPh | [x] | `08ed446` |
| T20.3 | Backend: cara hitung PPh per bukti (`deduct`/`add`), total, voucher PDF, audit | [x] | `08ed446` |
| T20.4 | Backend: Terapkan saran sistem per bukti dan semua bukti | [x] | `08ed446` |
| T20.5 | Backend: tabel voucher bisa diubah (`voucher_rows`, migrasi, endpoint) | [x] | `08ed446` |
| T20.6 | Backend: lampiran tampil/sembunyi, halaman, urutan, putar, tata letak 1–8 + saran | [x] | `08ed446` |
| T20.7 | Frontend: kerangka form ala Accurate (tab, grid, footer live) untuk PIC & Reviewer | [x] | `08ed446` |
| T20.8 | Frontend: penanda kelengkapan (U2) dan pintasan keyboard (U3) | [x] | `08ed446` |
| T20.9 | Frontend: layar penuh, pop up (zoom/putar, U4), jendela terpisah | [x] | `08ed446` |
| T20.10 | Frontend: panel pajak tanpa PPN + cara hitung PPh; tab Tabel voucher; tab Lampiran | [x] | `08ed446` |
| T20.11 | Reset data transaksi trial; test backend & cypress; typecheck & build | 🔄 pytest 479 lulus (18 test integrasi Bedrock butuh kredensial AWS), typecheck & build lulus, dicek di browser (Playwright). Cypress belum dijalankan (binary belum terpasang). Reset data: jalankan di laptop, database lokal | — |
| T20.12 | Catat ke Tahap 8: BRD/PRD/SOP/User Guide perlu diperbarui | [x] dicatat sebagai T8.8 | `08ed446` |

### 20.G Catatan eksekusi

- **Backend**: `tax_service` tanpa PPN (DPP = subtotal baris atau total bukti), `method` per bukti; `Summary.added_total`; `voucher_service.default_rows`/`validate_layout`/`apply_layout` (kunci baris `f{pos}:l{i}`, `f{pos}:t`, `f{pos}:pph`); migrasi `d4f1a7c3e920` kolom `documents.voucher_rows`; `voucher_attachments` per bukti (`recommend`, grid 1/2/4/6/8). Imbalan jasa yang dibaca AI kini selalu `service_fee_unverified` (petunjuk untuk PIC, tidak dipakai otomatis) karena pencocokan dengan PPN dihapus.
- **Endpoint baru**: `POST .../files/{pos}/tax/apply-suggestion`, `PUT/DELETE .../voucher-rows`, `GET .../attachments`, `PUT .../files/{pos}/attachment`, `POST .../attachments/recommend`.
- **Bot Telegram**: teks PPN dihapus; tombol "➖ PPh dipotong / ➕ PPh ditambahkan" di menu pajak per bukti; ringkasan menampilkan PPh ditambahkan.
- **Frontend**: `components/Completeness.tsx`, `FloatingPreview.tsx` (pop up + `ProofViewer` zoom/putar), `VoucherRowsEditor.tsx`, `AttachmentsEditor.tsx`, `pages/ProofWindow.tsx` (route `/dokumen/:id/bukti`, `BroadcastChannel`); `DocumentPage` memakai kerangka bertab untuk PIC dan Reviewer, tampilan lama tetap dipakai selama AI membaca. Layar penuh memakai kelas `body.focus-mode` (tanpa mengubah `Layout.tsx`). CSV Tabel Voucher mendapat kolom "PPh Ditambahkan".
- **Test baru**: `tests/test_tahap20.py` (9 test) dan tombol cara hitung di `test_telegram_upload.py`.
- **Setelah tarik kode**: `cd backend && .venv/bin/alembic upgrade head`, lalu reset data trial `.venv/bin/python scripts/reset_transactions.py --yes`.

## Tahap 21 — Review Tahap 20 (6 Nov 2026): tabel voucher bebas diubah, unggah bukti di draf, PPh per voucher, lampiran global

Status: **selesai dieksekusi 6 Nov 2026 (`08ed446`).** Jawaban open questions ada di 21.E, catatan eksekusi di 21.H. Dibangun di atas Tahap 20. Referensi: voucher buatan tim `1702` (DSS, PPh 23 dipotong) dan `046-11-2026` (ORIX, PPh 21 ditambahkan + Biaya Admin), serta `samples/test_case_amiga/test_voucher bayar dss.pdf`.

### 21.A Pemahaman permintaan

1. **Uraian baris PPh bisa diubah.** Di tab Tabel voucher, semua uraian (termasuk baris PPh) bisa diedit, bukan hanya baris barang/jasa.
2. **Sorot baris bukti aktif.** Saat tab Bukti N dipilih, baris tabel voucher yang berasal dari bukti N (barang/jasa dan PPh-nya) diberi warna, supaya mudah diperiksa per bukti (kasus DSS: 6 bukti, 12 baris).
3. **Tabel voucher bisa ditambah dan nominalnya diubah.** PIC bisa menambah baris biaya lain (mis. Biaya Admin Rp 5.000 seperti voucher ORIX) dengan uraian dan jumlah sendiri. Bila nominal PPh belum sesuai, PIC bisa mengganti nominal PPh langsung di tabel voucher.
4. **Unggah bukti tambahan di draf.** PIC bisa menambah file bukti baru setelah draf jadi, tanpa membuat pengajuan baru.
5. **Dialog di dalam aplikasi.** Semua pop up konfirmasi bawaan browser (`confirm()`, mis. "Perubahan pada bukti ini belum disimpan") diganti dialog bergaya aplikasi.
6. **Perbaiki "Terapkan saran sistem" untuk pajak.** Tombol per bukti dan untuk semua bukti harus benar-benar memasang PPh (kasus DSS).
7. **Cara hitung PPh berlaku untuk satu voucher.** Dipilih di form pengajuan (Unggah), bisa diubah di draf, dan berlaku untuk semua bukti: dikurangi atau ditambahkan. Tidak lagi per bukti.
8. **Tata letak lampiran satu untuk seluruh voucher.** Pilihan 1, 2, 4, 6, 8, 10 per lembar (tidak per bukti), tetap dengan saran sistem.
9. **Lampiran yang sama cukup sekali.** Bila beberapa bukti berasal dari halaman yang sama (contoh `test_voucher bayar dss.pdf`: 1 halaman berisi 6 tagihan → 6 bukti → halaman yang sama tercetak 6 kali), ada opsi untuk melampirkannya satu kali saja.
10. **Contoh voucher tim sebagai acuan perbaikan.** Usulan dari contoh itu ada di 21.F.

### 21.B Penyebab (perbaikan) dan library (fitur)

**Penyebab masalah**

| No | Penyebab |
| --- | --- |
| 1 | Disengaja di Tahap 20: `VoucherRowsEditor.tsx` hanya menampilkan kolom isian bila `!e.tax`, jadi baris PPh tampil sebagai teks. Backend (`validate_layout`) sebenarnya sudah menerima uraian untuk kunci `f{pos}:pph`. |
| 5 | `DocumentPage.tsx` (7 tempat), `VoucherRowsEditor.tsx` (1), dan `ClientLogo.tsx` (1) memakai `window.confirm()` bawaan browser. Komponen `Modal` di `components/ui.tsx` sudah ada, tetapi belum ada versi konfirmasinya. Catatan: peringatan saat menutup tab atau reload (`beforeunload`) tetap dialog browser, karena browser tidak mengizinkan dialog buatan sendiri di situ. |
| 6 | **Dugaan kuat, dibuktikan dulu dengan test sebelum diperbaiki.** Sejak PPN dihapus (Tahap 20), imbalan jasa DSS yang dibaca AI selalu disimpan sebagai `service_fee_unverified` (dulu dipastikan lewat kecocokan dengan PPN). `prefill_tax()` (`document_processing.py:199`) melewati bukti seperti itu (`unsure_fee`), sehingga tombol per bukti mengembalikan pajak lama tanpa perubahan atau galat 422, dan tombol semua bukti selesai tanpa memasang apa pun. Pesannya tetap "berhasil", jadi tampak tidak berfungsi. |
| 9 | `voucher_attachments.units()` mengambil halaman per bukti dari rentang halamannya. Bila beberapa bukti menunjuk halaman yang sama dari unggahan yang sama (atau file yang sama diunggah dua kali), halaman itu ditempel berulang. |

**Library: tidak ada library baru.**

| Kebutuhan | Dipakai |
| --- | --- |
| Dialog konfirmasi | `Modal` (`components/ui.tsx`), dibungkus komponen baru `components/ConfirmDialog.tsx` (`useConfirm()` mengembalikan Promise) |
| Unggah file di draf | `<input type="file">` dan pola dropzone dari `pages/Upload.tsx`; backend `file_conversion.to_pdf`, `_count_pdf_pages`, `storage`, `process_document(retry_manual=True)` yang sudah ada |
| Sorot baris | CSS dan kunci baris `f{pos}:…` yang sudah ada |
| Lampiran ganda | `hashlib` (bawaan Python) untuk sidik file unggahan; `pypdf` yang sudah dipakai |
| Ikon | `lucide-react` (sudah ada) |

### 21.C Langkah perubahan

Urutan: 6 (bug) → 7 → 3 → 1/2 → 8/9 → 4 → 5, supaya data pajak final sebelum tabel dan tampilan disentuh. Satu migrasi Alembic untuk 7 dan 8/9.

**6. Terapkan saran sistem (perbaikan)**
- Tulis test dulu dari sampel DSS sintetis (`scripts/make_dss_sample.py`): bukti dengan `service_fee_unverified` + saran PPH23 → `POST .../tax/apply-suggestion` dan `POST .../tax/apply-all` harus memasang pajak. Pastikan test gagal di kode sekarang.
- `prefill_tax(..., force_apply=True)` (dipanggil hanya dari dua tombol itu): bila imbalan jasa belum pasti, saran tetap dipasang dengan DPP = imbalan jasa yang dibaca AI dan penanda `tax.base_check = true` (lihat Q21.6). Pengisian otomatis saat unggah (`auto_tax`) tetap melewatinya seperti sekarang.
- `TaxPanel.tsx`: bila `base_check`, tampilkan peringatan "DPP diambil dari imbalan jasa yang dibaca AI, cocokkan dengan invoice".
- Pesan hasil di frontend menyebut bukti mana yang terpasang dan mana yang tidak berubah, bukan selalu "berhasil".

**7. Cara hitung PPh per voucher**
- Migrasi: kolom `documents.pph_method` (`deduct`/`add`, bawaan `deduct`).
- `POST /documents` (Unggah): field form `pph_method`. `pages/Upload.tsx`: pilihan "Cara hitung PPh: Dikurangi / Ditambahkan" di sebelah "Atur pajak otomatis".
- Endpoint baru `PUT /documents/{id}/pph-method`: mengubah `pph_method` dan menyalin `method` ke pajak semua bukti, lalu nilai dibayar dihitung ulang dan dicatat di riwayat. `set_file_tax` dan `prefill_tax` memakai `doc.pph_method` (field `method` dari klien diabaikan). `tax.method` per bukti tetap disimpan sebagai salinan, jadi `summary()`, voucher PDF, dan CSV tidak perlu diubah.
- `TaxPanel.tsx`: kartu cara hitung per bukti dihapus, diganti satu baris rumus baca saja. Tab Pajak mendapat pilihan cara hitung di bagian atas (berlaku untuk semua bukti, dengan konfirmasi).
- Bot Telegram: tombol `tm:` per bukti diganti satu tombol "Cara hitung PPh (semua bukti)" di ringkasan (Q21.4).

**3. Baris tambahan dan nominal PPh di tabel voucher**
- `voucher_service.validate_layout`/`apply_layout`: jenis baris baru `{"extra": uraian, "amount": "5000"}` (jumlah boleh negatif untuk potongan lain, Q21.3), sumber "Ditambahkan PIC", ikut dihitung di total.
- `tax_service.Summary`: `extra_total` dari `documents.voucher_rows`, sehingga `net` (total dibayar), `TotalsBar`, ringkasan bot, voucher PDF, dan CSV ikut benar tanpa jalur hitung kedua.
- Nominal PPh: entri `{"keys": ["f1:pph"], "amount": "46000"}` dari tabel **disimpan ke pajak bukti itu** sebagai nominal manual (`calc=false`, `amount`; mode per baris: `groups[i].amount` + `manual=true`), dengan catatan riwayat "PPh bukti 1 diubah dari tabel voucher". Tab Pajak, total, dan Reviewer memakai angka yang sama (Q21.2).
- Jumlah baris barang/jasa tetap terkunci dan diubah dari tab Data (Q21.1).
- `VoucherRowsEditor.tsx`: tombol "+ Baris biaya" (uraian + jumlah), kolom jumlah PPh bisa diedit (ikon pensil, terkunci kembali bila dikembalikan ke hitung otomatis), penanda "diubah PIC". Tampilan Reviewer menampilkan penanda yang sama.

**1. Semua uraian bisa diubah**
- `VoucherRowsEditor.tsx`: syarat `!e.tax` dihapus, jadi baris PPh juga punya kolom isian. "Kembalikan uraian bawaan" per baris (ikon ↺) bila uraian sudah diubah.

**2. Sorot baris bukti aktif**
- `VoucherRowsEditor` menerima `activePos`. Baris yang salah satu kuncinya berawalan `f{activePos}:` mendapat kelas `vrow-active` (latar teal muda + garis kiri), juga di pratinjau kertas. Saat bukti berganti, baris pertama yang disorot digulir ke tampilan. Baris gabungan dari beberapa bukti ikut disorot bila salah satunya bukti aktif.

**8 & 9. Lampiran: tata letak global dan halaman ganda**
- Migrasi: kolom `documents.attachment_settings` (JSONB: `per_page` 1/2/4/6/8/10 atau kosong = saran sistem, `dedupe` bawaan `true`).
- `voucher_attachments.py`: `LAYOUTS` + 10, `GRIDS[10] = (2, 5)`; `recommend()` dihitung untuk seluruh voucher (ada invoice vendor → 1, semua struk → 4/6/8/10 menurut bentuk); `sheets()` memakai satu tata letak. `per_page` per bukti diabaikan (tidak dihapus dari data).
- Halaman ganda: kunci halaman = (sidik SHA-256 file unggahan, nomor halaman). Bila `dedupe`, halaman yang sudah ditempel dilewati dan keterangannya digabung, mis. "Bukti 1–6: test_voucher bayar dss".
- Endpoint: `PUT /documents/{id}/attachments/settings` (`per_page`, `dedupe`); `POST .../attachments/recommend` mengosongkan `per_page`. `GET .../attachments` menambah `layout`, `recommended`, `reason`, dan daftar `duplicates`.
- `AttachmentsEditor.tsx`: pemilih tata letak pindah ke atas (satu untuk semua, ikon 1–10), sakelar "Lampirkan halaman yang sama satu kali saja" beserta keterangan bukti mana yang sama. Per bukti tinggal Tampilkan, Halaman, Putar, Urutan. Pratinjau lembar mengikuti.

**4. Unggah bukti tambahan di draf**
- Endpoint baru `POST /documents/{id}/uploads` (multipart `files[]`, `read_ai`). Validasi ukuran/format/halaman memakai helper yang dipisahkan dari loop di `upload_document` (dipakai berdua, perilaku unggah lama tidak berubah). Batas jumlah bukti per voucher tetap berlaku.
- Tiap file disimpan sebagai `DocumentFile` baru di akhir urutan. `read_ai` → `process_document(retry_manual=True)` hanya membaca bukti baru (data bukti lain tetap); tanpa AI → isi manual.
- Frontend: tab "+ Bukti" di baris tab bukti membuka dialog (`Modal`) dengan dua pilihan: "Unggah file baru" (seret atau pilih file, centang "Baca dengan AI") dan "Ambil dari halaman PDF yang sudah ada" (alur `add_file` yang sudah ada dipindah ke sini).

**5. Dialog di dalam aplikasi**
- `components/ConfirmDialog.tsx`: `useConfirm()` → `ask({ title, body, okLabel, danger })` mengembalikan `Promise<boolean>`; Enter = OK, Esc = batal, fokus awal di tombol aman.
- Ganti 8 `confirm()` di `DocumentPage.tsx` dan `VoucherRowsEditor.tsx`; `ClientLogo.tsx` menunggu Q21.7.

### 21.D Test singkat

| No | Test | Jenis |
| --- | --- | --- |
| 6 | Bukti DSS dengan imbalan jasa belum pasti: apply-suggestion dan apply-all memasang PPH23 DPP = imbalan jasa, `base_check=true`; unggah dengan `auto_tax` tetap tidak memasang | pytest |
| 7 | `pph_method=add` saat unggah → semua bukti `add`; `PUT pph-method` mengubah semua bukti dan total; `method` dari klien di `PUT .../tax` diabaikan | pytest |
| 3 | Baris tambahan Biaya Admin 5.000: total dibayar +5.000 di `tax_summary.net`, voucher PDF, dan CSV; uraian kosong / jumlah bukan angka → 422 | pytest |
| 3 | Nominal PPh bukti 1 diubah dari tabel → pajak bukti 1 `calc=false` dengan nominal itu, tercatat di riwayat; jumlah baris barang lewat API → 422 | pytest |
| 1 | Uraian `f1:pph` diubah → tercetak di voucher | pytest |
| 8 | `per_page=10` → grid 2×5, 12 halaman = 2 lembar; voucher invoice + struk → saran 1 | pytest |
| 9 | 6 bukti dari 1 halaman: `dedupe=true` → 1 halaman lampiran berketerangan "Bukti 1–6"; `dedupe=false` → 6 | pytest |
| 4 | Unggah 1 file ke draf: bukti bertambah, data bukti lama tidak berubah, 409 setelah diajukan, batas jumlah bukti | pytest |
| 2 | Klik tab Bukti 2: baris `f2:` bertanda `vrow-active`, baris lain tidak | Playwright |
| 5 | Pindah bukti saat ada ubahan → dialog aplikasi muncul (bukan dialog browser); Batal tetap di bukti; Lanjut pindah | Playwright |
| semua | `pytest` lengkap, `tsc --noEmit`, `vite build`, cek tampilan desktop dan HP 390px | lokal |

### 21.E Open questions

| ID | Pertanyaan | Saran saya |
| --- | --- | --- |
| Q21.1 | (3) Jumlah baris barang/jasa dari bukti boleh diubah di tabel voucher, atau hanya baris PPh dan baris tambahan? | Hanya PPh dan baris tambahan. Jumlah bukti diubah di tab Data, supaya voucher tetap cocok dengan bukti |
| Q21.2 | (3) Nominal PPh yang diubah di tabel ikut mengubah pajak bukti itu (tab Pajak menunjukkan "nominal manual")? | Ya, satu sumber angka, jadi Reviewer dan total tidak bisa berbeda |
| Q21.3 | (3) Baris tambahan boleh bernilai minus (mis. potongan lain), atau hanya tambahan biaya? | Boleh plus dan minus |
| Q21.4 | (7) Di bot Telegram, cara hitung PPh jadi satu tombol di ringkasan voucher (bawaan: dikurangi)? | Ya |
| Q21.5 | (8) 10 per lembar dibuat 2 kolom × 5 baris (cocok untuk bon tol/parkir)? | Ya |
| Q21.6 | (6) Saat PIC menekan Terapkan saran sistem, DPP PPh 23 DSS memakai imbalan jasa yang dibaca AI (ditandai "cek ke invoice")? | Ya. Tanpa itu tombol tetap tidak bisa memasang PPh 23 DSS |
| Q21.7 | (5) Konfirmasi hapus logo klien (`ClientLogo.tsx`, di luar draf) ikut diganti dialog aplikasi? | Ya, supaya seragam (1 baris perubahan) |
| Q21.8 | (9) Opsi "lampirkan halaman yang sama satu kali" aktif sebagai bawaan? | Ya, bisa dimatikan per voucher |

### 21.F Usulan dari contoh voucher tim

| ID | Usulan | Alasan |
| --- | --- | --- |
| U21.1 | Uraian bawaan PPh ditambahkan mengikuti voucher ORIX: "PPh 21 - <uraian bukti>" (sekarang "PPh 21 ditanggung perusahaan (Rp … x 2,5%) …") | Sama dengan format yang tim pakai; format DSS untuk PPh dipotong sudah sama |
| U21.2 | Tombol "Kelompokkan per jenis biaya": baris berpasangan bukti+PPh diurutkan per uraian serupa (DSS: semua Management Fee dulu, lalu Overtime Driver) | Voucher 1702 disusun seperti ini; sekarang harus digeser manual 12 baris |
| U21.3 | Pilihan cepat baris tambahan: "Biaya Admin", "Biaya Transfer" | Muncul di voucher ORIX; mengurangi ketikan |
| U21.4 | Sorotan bukti aktif juga di pratinjau lembar lampiran | Konsisten dengan poin 2, memudahkan cek halaman bukti |
| U21.5 | Halaman melebar (timesheet DSS) otomatis diputar agar memenuhi lembar pada tata letak 1 per lembar | Contoh 1702 mencetak timesheet diputar; sekarang harus diputar per bukti |

### 21.G Tugas

| ID | Tugas | Status | Commit |
| --- | --- | --- | --- |
| T21.1 | Test + perbaikan Terapkan saran sistem (per bukti & semua bukti) | [x] | `08ed446` |
| T21.2 | Migrasi `pph_method` + `attachment_settings` | [x] | `08ed446` |
| T21.3 | Cara hitung PPh per voucher: Unggah, endpoint, panel pajak, bot Telegram | [x] | `08ed446` |
| T21.4 | Tabel voucher: baris tambahan + `extra_total` di ringkasan | [x] | `08ed446` |
| T21.5 | Tabel voucher: nominal PPh dari tabel → pajak bukti | [x] | `08ed446` |
| T21.6 | Tabel voucher: semua uraian bisa diubah + sorot baris bukti aktif | [x] | `08ed446` |
| T21.7 | Lampiran: tata letak global 1–10 + saran sistem | [x] | `08ed446` |
| T21.8 | Lampiran: halaman sama dilampirkan sekali | [x] | `08ed446` |
| T21.9 | Unggah bukti tambahan di draf (endpoint + dialog) | [x] | `08ed446` |
| T21.10 | `ConfirmDialog` menggantikan `confirm()` | [x] | `08ed446` |
| T21.11 | Usulan U21.x yang disetujui | [x] | `08ed446` |
| T21.12 | Test lengkap, typecheck, build, cek tampilan; catat dokumen (T8.8) | [x] | `08ed446` |

### 21.H Catatan eksekusi

- **Migrasi** `e7b2c5d8f031` (setelah `d4f1a7c3e920`): kolom `documents.pph_method` (bawaan `deduct`; draf lama yang punya bukti `add` ikut menjadi `add`) dan `documents.attachment_settings` (`{per_page, dedupe}`).
- **Penyebab Terapkan saran sistem gagal (poin 6)**: biaya jasa DSS yang dibaca AI berstatus belum terverifikasi sehingga `service_fee()` mengabaikannya dan saran jatuh ke "Tanpa PPh". Sekarang `fee_hint()` memakai biaya jasa itu sebagai DPP dan menandai pajak dengan `base_check` (peringatan "cocokkan DPP dengan invoice" di web dan bot) (Q21.6).
- **Endpoint baru**: `PUT /documents/{id}/pph-method`, `POST /documents/{id}/uploads` (bukti tambahan di draf, opsi baca AI), `PUT /documents/{id}/attachments/settings`. `PUT /voucher-rows` menerima `amount` per baris dan baris `{extra, amount}` bertanda plus/minus; jumlah dari tabel ditulis balik ke data/pajak bukti (`tax.from_table`, `tax.overrides` untuk PPh per baris) (Q21.1–Q21.3).
- **Ringkasan**: `net = bruto − PPh dipotong + PPh ditambahkan + baris tambahan` (`extra_total`); CSV Tabel Voucher mendapat kolom "Baris Tambahan".
- **Bot Telegram**: tombol `pm:` (➖ PPh dikurangi / ➕ PPh ditambahkan) di ringkasan draf untuk semua bukti; tombol cara hitung per bukti dihapus (Q21.4).
- **Lampiran**: satu tata letak untuk seluruh voucher (1, 2, 4, 6, 8, 10; 10 = 2×5 potret), saran dari bentuk semua halaman yang tampil. Halaman sama dilampirkan sekali, bawaan aktif (Q21.8). **Beda dari rencana**: identitas halaman memakai berkas unggahan + nomor halaman, bukan SHA-256 isi, karena dua PDF berbeda dengan isi identik (mis. bon terpisah yang kebetulan sama) tidak boleh digabung. Label sel memakai tanda hubung biasa ("Bukti 1-3") karena huruf en dash tidak ada di font PDF.
- **Frontend**: `ConfirmDialog.tsx` (`askConfirm`) menggantikan semua `confirm()` termasuk hapus logo klien (Q21.7); `MethodPicker` di Unggah dan tab Pajak; dialog "+ Bukti" (berkas baru atau halaman dari PDF yang ada); pilihan cepat Biaya Admin / Biaya Transfer (U21.3); sorotan bukti aktif di tabel voucher dan pratinjau lampiran (U21.4).
- **Test**: `tests/test_tahap21.py` (10 test); test lama yang mengunci perilaku lama disesuaikan (`base_check`, cara hitung per voucher, tombol bot). 489 test backend lulus (18 test integrasi Bedrock tidak dijalankan), `tsc` dan `vite build` lulus, alur UI dicek dengan Playwright (desktop dan lebar 390px, tanpa dialog bawaan browser). Cypress belum dijalankan.
- **Setelah tarik kode**: `cd backend && .venv/bin/alembic upgrade head`.

## Tahap 22 — Panduan dalam aplikasi per peran (6 Nov 2026)

Status: **selesai dieksekusi 6 Nov 2026 (`845ebb5`).** Jawaban open questions di 22.F, semua usulan 22.G disetujui, catatan eksekusi di 22.I. Dibangun di atas tutorial per halaman Tahap 19 (T19.3, `components/Tour.tsx`).

### 22.A Pemahaman permintaan

1. **Tutorial per peran**, terutama PIC Klien dan Finance Reviewer: menyorot bagian layar yang harus **diklik** dan **diisi** oleh peran itu, dari awal sampai selesai.
2. **Bisa diputar berkali-kali** sebagai acuan, tidak hanya sekali saat pertama masuk.
3. Usulan perbaikan lain yang membuat dashboard lebih menarik dan mudah dipahami boleh diajukan (22.F).

### 22.B Kondisi sekarang (Tahap 19) dan kekurangannya

Tombol **?** di topbar sudah memutar tutorial **untuk halaman yang sedang dibuka** (Unggah, Detail dokumen, Antrean, daftar, Dashboard, Tarif pajak) dan bisa diputar ulang. Kekurangannya terhadap permintaan ini:

| No | Kekurangan | Akibat |
| --- | --- | --- |
| 1 | Tutorial terikat ke satu halaman, tidak ada alur per peran lintas halaman | PIC tidak melihat urutan kerja utuh: unggah → periksa draf → pajak → tabel → lampiran → ajukan → perbaiki bila dikembalikan |
| 2 | Langkah di tab yang tidak sedang dibuka (Pajak, Tabel voucher, Lampiran, Penanda tangan) **dilewati** karena bagiannya tidak tampil | Bagian terpenting Tahap 20–21 tidak pernah disorot |
| 3 | Tutorial Detail dokumen sama untuk PIC dan Reviewer; langkah khusus Reviewer (tanda "dilihat", cek rekening, Setujui, Kembalikan dengan alasan) belum ada | Finance Reviewer tidak mendapat panduan keputusan |
| 4 | Tidak ada penanda jenis tindakan | Pengguna tidak bisa membedakan "klik ini", "isi ini", dan "cukup diperiksa" |
| 5 | Tidak ada daftar tutorial untuk dipilih ulang | Untuk mengulang satu topik (mis. hanya lampiran) harus membuka halaman yang tepat dulu |
| 6 | Isi beberapa langkah sudah usang sejak Tahap 21 (cara hitung PPh per voucher, "+ Bukti", baris tambahan) | Tutorial tidak sesuai layar |

### 22.C Rancangan

**1. Pusat Panduan** (satu tempat untuk memutar ulang)
- Tombol **?** di topbar membuka menu kecil: "Tutorial halaman ini" (perilaku lama) dan **"Semua panduan"**.
- "Semua panduan" membuka panel samping berisi kartu panduan **untuk peran pengguna saja**. Setiap kartu menampilkan judul, jumlah langkah dan perkiraan menit, status (belum ditonton / sudah ditonton), serta tombol **Putar** atau **Putar lagi**.
- Di panel yang sama: **Alur status voucher** (diagram kecil Draf → Siap ditinjau → Ada kendala → Disetujui → Dikirim ke klien, dengan siapa yang bertindak di tiap status) dan **Pintasan keyboard** (F2, Ctrl+S, Alt+←/→, Esc).

**2. Panduan per peran (alur lintas halaman)**

| Peran | Panduan | Isi utama (yang diklik / diisi) |
| --- | --- | --- |
| PIC Klien, Intake Support | P1. Membuat pengajuan voucher | Klien, kategori, Diajukan oleh, Disetujui oleh, mode baca AI, cara hitung PPh, file bukti, Simpan draf |
| | P2. Memeriksa dan melengkapi draf | Tab bukti dan tanda lengkap, bukti asli (berdampingan/pop up/jendela terpisah), Informasi utama, rincian, uraian, Kelengkapan → Perbaiki, Simpan, "+ Bukti" |
| | P3. Mengatur pajak | Cara hitung PPh (semua bukti), saran sistem, Terapkan saran sistem (per bukti / semua bukti), peringatan "cocokkan DPP" |
| | P4. Mengatur tabel voucher dan lampiran | Ubah uraian/jumlah, baris biaya tambahan (Biaya Admin), gabung baris, baris keterangan; tata letak lampiran, halaman sama sekali saja, tampil/putar/urutan bukti; Lihat simulasi voucher |
| | P5. Mengajukan dan menindaklanjuti kendala | Ajukan untuk direview, membaca alasan pengembalian di Info & kendala, perbaiki lalu ajukan ulang, Pengajuan Saya |
| | P6. Profil dan bot Telegram (singkat) | Profil Diajukan oleh, tanda tangan elektronik, hubungkan bot |
| Finance Reviewer | R1. Menemukan dokumen yang harus ditinjau | Peninjauan Saya, Dashboard Antrean, filter status/tenggat, Buka |
| | R2. Meninjau voucher | Tab bukti "belum dilihat" → "dilihat", bukti asli, Data & rincian, Pajak (cara hitung, tanda "nominal PPh diubah PIC" dan "cocokkan DPP"), Tabel voucher, Lampiran, Lihat simulasi voucher |
| | R3. Memutuskan | Kendala yang menahan persetujuan, centang cek rekening + catatan, **Setujui voucher**, **Kembalikan ke PIC** dengan alasan yang jelas |
| Service Lead | L1. Memantau dan mengalihkan | Antrean, beban reviewer, Alihkan reviewer, Rekap voucher |

System Admin tidak mendapat panduan baru (lihat Q22.4).

**3. Langkah yang bisa membuka tab dan pindah halaman**
- Setiap langkah boleh punya `route` (pindah halaman lebih dulu) dan `tab` (membuka tab form Detail dokumen lebih dulu), sehingga bagian di tab lain ikut tersorot, bukan dilewati.
- Panduan yang butuh dokumen (P2–P5, R2–R3) memakai dokumen yang cocok milik pengguna: draf terbaru untuk PIC, dokumen "Siap ditinjau" terbaru untuk Reviewer. Bila belum ada, kartu menjelaskan bagian itu tanpa sorotan dan menawarkan tombol menuju Pembuatan Voucher atau Antrean (lihat Q22.1).
- Posisi panduan disimpan di `sessionStorage`, jadi pindah halaman tidak memutus panduan.

**4. Penanda tindakan di setiap langkah**
- Label kecil di kartu: **Klik** (biru), **Isi** (hijau), **Periksa** (abu-abu), **Info**. Sorotan berdenyut pelan untuk langkah Klik dan Isi.
- Bila langkahnya Klik, pengguna boleh mengklik bagian yang disorot untuk lanjut (opsional, lihat Q22.2). Panduan tidak pernah menyimpan, mengajukan, atau menyetujui sendiri.

**5. Pertama kali masuk**
- Sekali per pengguna per peran: kartu sambutan "Mulai panduan untuk peran Anda" dengan pilihan **Mulai** atau **Nanti saja**. Status "sudah ditonton" disimpan per akun di `localStorage` (`amiga.guide.<userId>`).

**Efisien:** mesin sorotan, kartu, dan gaya `Tour.tsx` dipakai ulang. Isi panduan dipindah ke satu berkas data `components/guides.ts` supaya mudah diperbarui tanpa menyentuh logika. **Tidak ada perubahan backend, tidak ada library baru.**

### 22.D Langkah perubahan

| No | Berkas | Perubahan |
| --- | --- | --- |
| 1 | `components/guides.ts` (baru) | Data panduan: `Guide {id, roles, title, minutes, steps}`, `Step` ditambah `route`, `tab`, `action`, `needs` ("draft" / "review") |
| 2 | `components/Tour.tsx` | `TourOverlay` menjalankan `route`/`tab` sebelum menyorot, label tindakan, simpan posisi di `sessionStorage`; isi tutorial halaman diperbarui ke Tahap 21; tombol ? menjadi menu |
| 3 | `components/GuideCenter.tsx` (baru) | Panel Pusat Panduan: kartu per peran, status ditonton, alur status, pintasan keyboard |
| 4 | `pages/DocumentPage.tsx` | Atribut `data-tour` pada tab form, tombol penting (Ajukan, Setujui, Kembalikan, cek rekening, + Bukti, cara hitung PPh); pendengar event `amiga:tour-tab` untuk membuka tab. Tidak ada perubahan perilaku |
| 5 | `pages/Upload.tsx`, `VoucherRowsEditor.tsx`, `AttachmentsEditor.tsx`, `TaxPanel.tsx`, `pages/Queue.tsx` | Hanya atribut `data-tour` pada bagian yang disorot |
| 6 | `components/Layout.tsx` | Kartu sambutan pertama kali |
| 7 | `styles.css` | Gaya menu ?, panel Pusat Panduan, label tindakan, sorotan berdenyut, tampilan HP |

### 22.E Test singkat

| Test | Isi |
| --- | --- |
| Playwright per peran | Login sebagai PIC, Reviewer, Service Lead; putar setiap panduan sampai selesai; **gagal bila ada langkah yang sasarannya tidak ditemukan**, supaya panduan tidak diam-diam usang setelah layar berubah |
| Putar ulang | Status "sudah ditonton" tersimpan; Putar lagi mulai dari langkah 1 |
| Tanpa dokumen | Akun tanpa draf: panduan P2 tetap berjalan dengan kartu penjelasan dan tombol menuju Pembuatan Voucher |
| HP 390px | Kartu tampil sebagai lembar bawah, tidak ada gulir samping |
| Regresi | `tsc --noEmit`, `vite build`, `pytest` (backend tidak berubah) |

### 22.F Open questions

| ID | Pertanyaan | Saran saya | Jawaban Naufal |
| --- | --- | --- | --- |
| Q22.1 | Panduan yang butuh dokumen memakai **dokumen nyata** pengguna (draf / siap ditinjau terbaru), atau sistem membuat **dokumen contoh** khusus latihan per pengguna (tidak bisa diajukan, tidak masuk laporan)? | Dokumen nyata + kartu penjelasan bila belum ada. Dokumen contoh lebih rapi untuk latihan, tetapi butuh perubahan backend (penanda contoh di semua daftar, laporan, dan nomor voucher) | Dokumen nyata + kartu penjelasan |
| Q22.2 | Saat langkah Klik, pengguna **wajib** mengklik bagian yang disorot untuk lanjut (latihan interaktif), atau cukup tombol Lanjut? | Keduanya bisa: klik bagian yang disorot atau tombol Lanjut. Tidak dipaksa, supaya cepat saat hanya ingin mengingat | Keduanya bisa |
| Q22.3 | Kartu sambutan muncul otomatis saat pertama kali masuk? | Ya, sekali per peran, dengan Nanti saja | Ya |
| Q22.4 | Peran selain PIC dan Finance Reviewer: Service Lead dapat panduan singkat (L1); System Admin tidak dibuatkan? | Ya | Ya; Intake Support juga dapat (fungsinya mirip PIC) |
| Q22.5 | Panduan bot Telegram ikut dibuat (P6), atau cukup di User Guide Book? | Cukup kartu singkat di P6 (tanpa sorotan) yang menunjuk cara menghubungkan bot | Ya, buatkan |

### 22.G Usulan tambahan agar dashboard lebih mudah dipahami

| ID | Usulan | Alasan | Ukuran | Keputusan |
| --- | --- | --- | --- | --- |
| U22.1 | **Daftar "Langkah pertama"** di Dashboard untuk PIC baru: lengkapi profil Diajukan oleh, unggah tanda tangan, buat voucher pertama, hubungkan bot. Tercentang otomatis dari data, hilang setelah semua selesai | Pengguna baru langsung tahu apa yang harus disiapkan sebelum voucher pertama | Kecil (data sudah ada di `/me`) | Disetujui |
| U22.2 | **Keadaan kosong yang mengarahkan**: daftar kosong menampilkan satu kalimat dan tombol (mis. "Belum ada pengajuan. Buat voucher pertama · Lihat panduan") | Sekarang hanya teks "tidak ada data" | Kecil | Disetujui |
| U22.3 | **Penjelasan status saat diarahkan kursor**: chip status (Draf, Ada kendala, …) menampilkan arti dan siapa yang harus bertindak | Istilah status paling sering ditanyakan pengguna baru | Kecil | Disetujui |
| U22.4 | **Ikon ⓘ di judul kolom penting** (DPP, cara hitung PPh, tata letak lampiran) yang membuka langkah panduan terkait langsung | Bantuan tepat di tempat bingungnya, tanpa memutar seluruh panduan | Sedang | Disetujui |
| U22.5 | **Bagian "Perlu tindakan Anda"** di atas Dashboard: kartu jumlah draf belum diajukan dan dokumen dikembalikan (PIC), atau dokumen menunggu dan mendekati tenggat (Reviewer), masing-masing dengan tombol Buka | Dashboard sekarang berisi angka; pengguna masih harus mencari apa yang harus dikerjakan hari ini | Sedang | Disetujui |

### 22.H Tugas

| ID | Tugas | Status | Commit |
| --- | --- | --- | --- |
| T22.1 | Mesin panduan: `route`, `tab`, `action`, `needs`, posisi di `sessionStorage` | [x] | `845ebb5` |
| T22.2 | Isi panduan PIC (P1–P6) dan perbarui tutorial halaman ke Tahap 21 | [x] | `845ebb5` |
| T22.3 | Isi panduan Finance Reviewer (R1–R3) dan Service Lead (L1) | [x] | `845ebb5` |
| T22.4 | Pusat Panduan: menu ?, panel, status ditonton, alur status, pintasan keyboard | [x] | `845ebb5` |
| T22.5 | Kartu sambutan pertama kali | [x] | `845ebb5` |
| T22.6 | Usulan U22.x yang disetujui | [x] | `845ebb5` |
| T22.7 | Test Playwright per peran, typecheck, build, cek tampilan desktop dan HP; catat ke T8.8 (User Guide) | [x] | `845ebb5` |

### 22.I Catatan eksekusi

- **Berkas baru**: `components/guides.ts` (isi 11 panduan: P1–P6 PIC Klien dan Intake Support, R1–R3 Finance Reviewer, L1 Service Lead, arti status, pintasan keyboard) dan `components/ActionCenter.tsx` (Perlu tindakan Anda dan Langkah pertama).
- **`Tour.tsx`**: mesin panduan baru (`GuideHost` di `Layout`): langkah boleh pindah halaman (`route`, "doc" = dokumen contoh) dan membuka tab form (`tab`, mengklik `#tab-…`), menunggu bagian muncul sampai 5 detik, posisi disimpan di `sessionStorage` (tetap jalan setelah reload). Label **Klik / Isi / Periksa / Info**; langkah Klik bisa dilanjutkan dengan mengklik bagian yang disorot, kecuali tombol yang benar-benar menyimpan/mengajukan/menyetujui (`real`). Kartu yang tidak muat di atas/bawah sorotan diletakkan di samping. Panah kiri/kanan diabaikan saat mengetik di kolom isian.
- **Dokumen contoh (Q22.1)**: dokumen yang sedang dibuka bila statusnya cocok; selain itu draf/berkendala terbaru milik pengguna (panduan PIC) atau dokumen siap ditinjau yang ditugaskan kepadanya (Reviewer). Bila tidak ada, kartu pertama menjelaskan dan menawarkan "Buat voucher" / "Buka antrean", lalu setiap langkah tampil tanpa sorotan.
- **Pusat Panduan**: tombol ? kini menu (Tutorial halaman ini / Semua panduan); panel samping berisi panduan peran pengguna dengan status sudah ditonton, alur status voucher, dan pintasan keyboard. Status ditonton, kartu sambutan, dan Langkah pertama disimpan per akun di `localStorage` (`amiga.guide.<userId>`).
- **Kartu sambutan (Q22.3)**: sekali per peran yang punya panduan. Cypress mematikannya lewat `amiga.guide.welcomeOff` di `cypress/support/e2e.ts`.
- **Usulan**: U22.1 Langkah pertama (profil dan tanda tangan hanya untuk PIC Klien, bot Telegram opsional dan hanya bila bot dikonfigurasi); U22.2 keadaan kosong di Pengajuan Saya, Peninjauan Saya, Antrean, Riwayat, Voucher; U22.3 arti status di `StatusBadge`; U22.4 tombol ⓘ di cara hitung PPh (Unggah dan tab Pajak), pajak per bukti, tabel voucher, tata letak lampiran, cek rekening; U22.5 Perlu tindakan Anda (peran rangkap mendapat kartu tiap peran).
- **Atribut `data-tour`** ditambahkan tanpa mengubah perilaku: Unggah (cara hitung PPh), Detail dokumen (Simpan, Ajukan, Simulasi, Kembalikan, Setujui), Antrean (Alihkan), Akun (profil Diajukan oleh, Telegram).
- **Test**: Playwright memutar setiap panduan sampai selesai sebagai PIC, Intake Support, Finance Reviewer, Intake + Reviewer, dan Service Lead: **tidak ada sasaran hilang** (langkah yang memang situasional seperti Kendala, Rincian, dan Cek rekening ditandai `optional`), tidak ada galat konsol dan dialog browser. Dicek juga: tanpa draf (kartu penjelasan), keadaan kosong, tombol ⓘ, klik bagian yang disorot, reload di tengah panduan, mode gelap, HP 390px tanpa gulir samping. `tsc` dan `vite build` lulus; backend tidak berubah. Cypress belum dijalankan.

## Tahap 23 — Feedback klien 6 Des 2026: ganti pajak di draf banyak bukti, nomor & nama pengaju di voucher, biaya tanpa lampiran sebelum diajukan, "PPh" jadi "Pajak"

Status: **selesai dieksekusi 6 Des 2026 (belum di-commit).** Jawaban open questions di 23.F, keputusan usulan di 23.G (U23.1 format nomor voucher masih dibahas, belum dikerjakan), catatan eksekusi di 23.I. Wireframe: https://claude.ai/artifact/K8iFnwYw6M7HjfrWNMnuJG (3 papan). Referensi: tangkapan layar klien (draf 14 bukti, "PPh + Rp 2.117.797") dan contoh voucher klien `048-11-2026` (Voucher Pengajuan Gaji, Reimburse, Freelance dan Operasional Desember, 12 halaman).

### 23.A Pemahaman permintaan (Langkah 1)

1. **Ganti pajak di draf banyak bukti tidak berubah (perbaikan).** Di draf 14 bukti, klien mengganti pajak sebuah bukti lalu menerapkannya, tetapi pajaknya tidak berubah. Tampilan "Pajak ditambahkan" sudah benar dan tidak diubah.
2. **Nomor dan nama pengaju di voucher.** Voucher mencetak Nomor (voucher) dan Nama orang yang mengajukan di bagian atas, seperti kop contoh klien.
3. **Langkah tambahan sebelum Ajukan untuk item tanpa lampiran.** Sebelum mengajukan, PIC bisa menambah biaya yang tidak punya bukti (mis. Biaya Admin Bank Rp 25.000) tanpa mengunggah file, dan biaya ini tidak menghalangi pengajuan. Bagian lain alur Ajukan sudah oke.
4. **"PPh" diganti "Pajak" di teks layar.** "Cara hitung Pajak", "Pajak dipotong", "Pajak ditambahkan", "Dibayar = jumlah bukti − Pajak". Nama jenis pajak (PPh 21, PPh 23, PPh 4(2)) tetap karena itu nama resmi jenisnya.
5. **Contoh voucher klien sebagai acuan.** Dipakai untuk kop voucher di poin 2. Perbedaan lain dicatat sebagai usulan (23.G) dan tidak dikerjakan tanpa persetujuan.

### 23.B Penyebab (perbaikan) dan library (Langkah 2)

**Poin 1: tiga dugaan, dibuktikan dulu dengan test.** Belum bisa direproduksi tanpa langkah persis klien (Q23.1). Hanya dugaan yang terbukti yang diperbaiki.

| Dugaan | Bukti di kode | Gejala |
| --- | --- | --- |
| H1. Nominal pajak manual terkunci | Nominal PPh yang pernah diubah di tab Tabel voucher (`_apply_row_amounts`, `routers/documents.py`) atau saat "Hitung PPh otomatis" dimatikan disimpan `calc=false`. `TaxPanel.tsx` memakai `cutAmount` lama untuk `calc=false`, dan `tax_service.build(calc=False)` memakai `manual_amount` apa adanya, jadi mengganti Jenis PPh/NPWP tidak menghitung ulang. | Jenis berganti, nominal dan total dibayar tetap |
| H2. Uraian pajak di tabel voucher terkunci | Uraian baris `f{n}:pph` yang pernah diedit tersimpan di `documents.voucher_rows` dan selalu dipakai `apply_layout()` (`voucher_service.py`), walau jenis/tarif/DPP berganti. | Nominal berubah, uraian di pratinjau voucher masih "PPh 23 (… x 2%)" |
| H3. Tombol semua bukti menimpa pilihan PIC | `applyAllTaxes` (`DocumentPage.tsx`) memasang ulang saran sistem ke semua bukti, termasuk yang baru diubah PIC. Namanya mirip "Terapkan pajak". | Bukti yang diganti kembali ke saran (PPh 23 2%) |

**Library: tidak ada library baru.**

| Kebutuhan | Dipakai (sudah ada) |
| --- | --- |
| Dialog sebelum Ajukan | `Modal` (`components/ui.tsx`), pola `components/ConfirmDialog.tsx` |
| Biaya tanpa lampiran | Baris tambahan Tahap 21 `{"extra", "amount"}` lewat `PUT /documents/{id}/voucher-rows`; `fromDoc()`, `layoutOf()`, `QUICK_EXTRAS` dari `components/VoucherRowsEditor.tsx` (cukup di-`export`) |
| Label "Pajak" | `METHODS` di `components/TaxPanel.tsx` (satu sumber label cara hitung) |
| Kop voucher | `fpdf2` di `render_voucher()` |
| Test | `pytest` (backend), Cypress (`frontend/cypress/e2e`) |
| Ikon | `lucide-react` |

### 23.C Langkah perubahan (Langkah 3)

Urutan: 1 (bug, test dulu) → 4 (teks) → 2 (kop voucher) → 3 (dialog sebelum Ajukan). Tanpa migrasi database.

**1. Ganti pajak di draf banyak bukti**
- Tulis test reproduksi dulu (draf 3 bukti, cara hitung ditambahkan, PPh 23) untuk H1, H2, H3; pastikan gagal di kode sekarang.
- Bila H1 terbukti: `TaxPanel.tsx`, saat Jenis atau NPWP diganti dan `calc` mati, `calc` dinyalakan lagi (tarif × DPP) dengan catatan "Nominal manual dihapus karena jenis pajak berubah". `set_file_tax` membuang penanda `from_table` bila `code` berubah.
- Bila H2 terbukti: helper baru `voucher_service.drop_tax_texts(layout: list | None, pos: int) -> list | None` menghapus uraian buatan PIC untuk kunci `f{pos}:pph` dan `f{pos}:pph:*`. Dipanggil `set_file_tax`, `apply_file_tax_suggestion`, `apply_all_taxes` bila jenis, tarif, atau DPP berubah; dicatat di riwayat "Uraian pajak bukti n kembali ke bawaan".
- Bila H3 terbukti: tombol jadi "Isi ulang dengan saran sistem" dengan pilihan "Hanya bukti yang belum diatur" (bawaan) atau "Semua bukti"; backend `POST /documents/{id}/tax/apply-all?only_empty=true` melewati bukti yang sudah punya pajak.

**4. "PPh" jadi "Pajak" (teks saja, logika tidak berubah)**
- Ganti kata PPh yang umum di: `TaxPanel.tsx` (`METHODS`, "Jenis PPh" → "Jenis pajak", "Hitung PPh otomatis" → "Hitung pajak otomatis", ringkasan "± Pajak"), `DocumentPage.tsx` (judul "Cara hitung Pajak", bar total "Pajak +/−", `TaxPerFile`, dialog cara hitung), `Upload.tsx`, `VoucherRowsEditor.tsx`, `guides.ts` dan `Tour.tsx` (teks panduan).
- Tetap: nama jenis dari tabel tarif (PPh 21, PPh 23, …), kode (`PPH23`), nama field API, teks di PDF voucher ("Potongan PPh 23 (…)"), riwayat lama. Bot Telegram dan pesan galat backend menunggu Q23.3.

**2. Nomor dan nama pengaju di voucher**
- `render_voucher()`: judul jadi pita "VOUCHER PENGELUARAN", di bawahnya kop dua kolom: Nomor, Nama, Tanggal, Nominal (total dibayarkan). Peruntukan menunggu Q23.4.
- Helper baru `voucher_service.submitter_name(doc) -> str | None`: nama `signers` PENGAJU pertama (profil Diajukan oleh), cadangan nama akun `on_behalf_of` lalu pengunggah.
- Simulasi: Nomor dan Tanggal "(terbit setelah disetujui)".
- Pratinjau di layar memakai PDF yang sama (`/voucher-preview`), jadi frontend tidak berubah. Test lama `test_voucher_pdf.py` yang mencari "VOUCHER PENGELUARAN VCH/…" disesuaikan (disengaja).

**3. Biaya tanpa lampiran sebelum Ajukan**
- Komponen baru `components/SubmitReview.tsx` (`Modal`), dibuka tombol "Ajukan untuk direview" (hanya bila tombol itu aktif; aturan blokir `submitBlock` tidak berubah). Isi: (a) daftar biaya tanpa lampiran yang sudah ada, form uraian + jumlah, pilihan cepat (`QUICK_EXTRAS` + "Biaya Admin Bank"), hapus per baris; (b) ringkasan jumlah bukti, Pajak, biaya tanpa lampiran, Total dibayar, Diajukan oleh; (c) "Kembali" dan "Ajukan sekarang".
- Simpan: `PUT /documents/{id}/voucher-rows` dengan `layoutOf(fromDoc(doc.voucher_rows))` ditambah entri `{extra, amount}`. Backend tidak berubah. Baris tambahan tidak butuh lampiran dan tidak dihitung di "hal belum lengkap".
- `VoucherRowsEditor.tsx`: hanya menambah `export` untuk `fromDoc`, `layoutOf`, `QUICK_EXTRAS`.

### 23.D Daftar tugas (Langkah 4)

| ID | Tugas | Status | Commit |
| --- | --- | --- | --- |
| T23.1 | Test reproduksi ganti pajak di draf banyak bukti (H1–H3), lalu perbaiki yang terbukti | [x] | belum di-commit |
| T23.2 | Teks "PPh" umum jadi "Pajak" di web dan bot Telegram (nama jenis tetap), petunjuk jenis pajak | [x] | belum di-commit |
| T23.3 | Kop voucher: Nomor, Nama pengaju, Peruntukan, Tanggal, Nominal (voucher resmi dan simulasi) | [x] | belum di-commit |
| T23.4 | Dialog "Periksa sebelum diajukan" dengan biaya tanpa lampiran dan catatan alasan | [x] | belum di-commit |
| T23.5 | Test otomatis tiap fungsi (23.E), `tsc` dan `vite build` | [x] | belum di-commit |
| T23.6 | Catat di Tahap 8: buku panduan dan SOP perlu memuat istilah Pajak dan langkah sebelum Ajukan | [x] | belum di-commit (T8.8) |
| T23.7 | Usulan disetujui: Peruntukan di form Unggah (U23.2), kolom Tanggal dan Qty (U23.3), penanda "tanpa lampiran" untuk Reviewer (U23.4), biaya tanpa lampiran di form Unggah (U23.5) | [x] | belum di-commit |
| T23.8 | Perbarui panduan dalam aplikasi (P1, P4, P5, R2) dan tutorial halaman | [x] | belum di-commit |

### 23.E Test singkat (Langkah 6, dijalankan saat eksekusi)

Backend `backend/tests/test_tahap23.py`:
- `test_change_code_after_manual_amount_recalculates` (H1): nominal pajak bukti 2 diubah dari tabel ke 50.000, lalu jenis diganti ke PPH21 → `amount == round(DPP × tarif)` dan `tax_summary.net` berubah.
- `test_tax_text_override_dropped_when_tax_changes` (H2): uraian `f2:pph` diubah, jenis diganti → baris voucher memakai uraian bawaan baru yang menyebut "PPh 21".
- `test_apply_all_only_empty_keeps_pic_choice` (H3): bukti 2 diatur PIC, `apply-all?only_empty=true` → pajak bukti 2 tetap.
- `test_voucher_header_has_number_and_submitter_name`: PDF resmi memuat "Nomor", nomor voucher, "Nama", nama pengaju, "Nominal" = total dibayarkan.
- `test_simulation_header_number_pending`: simulasi memuat "(terbit setelah disetujui)".
- `test_submitter_name_fallback_to_uploader`: tanpa penanda tangan PENGAJU, Nama = nama akun pengunggah.
- `test_extra_row_without_attachment_allows_submit`: baris "Biaya Admin Bank" 25.000 → submit 200, `tax_summary.net` naik 25.000, jumlah lampiran tetap.

Frontend `frontend/cypress/e2e/tahap23.cy.ts`:
- Tab Pajak memuat "Cara hitung Pajak", "Pajak dipotong", "Dibayar = jumlah bukti − Pajak"; tidak memuat "Cara hitung PPh"; pilihan jenis tetap "PPh 23".
- H1 di layar: matikan hitung otomatis, isi nominal, ganti jenis → nominal dihitung ulang.
- Ajukan → dialog muncul → tambah "Biaya Admin Bank" 25.000 → Total dibayar di dialog naik 25.000 → Ajukan sekarang → status menunggu review.
- Kembali di dialog → tidak diajukan, biaya yang sudah disimpan tetap ada.

### 23.F Open questions

| ID | Pertanyaan | Jawaban (6 Des 2026) |
| --- | --- | --- |
| Q23.1 | Langkah persis poin 1 (bukti, pajak, tombol, tempat terlihat tidak berubah) | Uji ketiga dugaan. Ketiganya terbukti dan diperbaiki |
| Q23.2 | "Nomor" di poin 2 maksudnya nomor voucher atau nomor HP/NIK? | Nomor voucher |
| Q23.3 | "PPh" jadi "Pajak" juga di bot Telegram? PDF voucher tetap? | Ya, label umum (tombol dll.) jadi "Pajak" di web dan bot; tambah petunjuk jenis pajak (PPh 21, PPh 23, PPh 4(2)) supaya pengguna ingat jenisnya. PDF voucher tetap |
| Q23.4 | Baris "Peruntukan" perlu? Diisi di mana? | Ya, diisi di form Unggah (bisa diubah di draf dan di dialog sebelum Ajukan) |
| Q23.5 | Biaya tanpa lampiran perlu catatan alasan untuk reviewer? | Ya, ada kolom catatan (tidak dicetak di PDF) |

### 23.G Usulan (butuh persetujuan, tidak ikut dikerjakan)

| ID | Usulan | Alasan | Keputusan |
| --- | --- | --- | --- |
| U23.1 | Format nomor voucher per klien `NNN-MM-YYYY` (contoh 048-11-2026), menggantikan `VCH/2026/11/0001` | Sama dengan buku voucher klien | **Dibahas dulu**: dirancang penomoran otomatis yang robust, belum dikerjakan |
| U23.2 | Baris Peruntukan di kop voucher | Ada di contoh klien | Disetujui (T23.7) |
| U23.3 | Kolom Tanggal dan Qty di tabel voucher | Ada di contoh klien | Disetujui (T23.7) |
| U23.4 | Penanda "tanpa lampiran" pada baris tambahan di layar Reviewer | Reviewer tahu baris mana yang memang tidak ada buktinya | Disetujui (T23.7) |
| U23.5 | Biaya tanpa lampiran juga di form Unggah | Biaya rutin bisa dicatat sejak awal | Disetujui (T23.7) |

### 23.H Contoh voucher klien dibanding voucher AMIGA sekarang

| Bagian | Contoh klien `048-11-2026` | AMIGA sekarang | Tahap 23 |
| --- | --- | --- | --- |
| Judul | Pita abu-abu "VOUCHER PENGELUARAN" | "VOUCHER PENGELUARAN VCH/…" satu baris | Pita judul |
| Kop | Nomor, Nama, Peruntukan, Tanggal/Periode, Nominal | Tgl. Voucher saja | Nomor, Nama, Peruntukan (bila diisi), Tanggal, Nominal |
| Tabel | No, Tanggal, Keterangan, Jumlah (qty), Harga | No, Uraian, Jumlah | No, Tanggal, Uraian, Qty, Jumlah |
| Biaya tanpa bukti | "Biaya Admin Bank 25.000" sebagai baris biasa | Bisa lewat baris tambahan di tab Tabel voucher, kurang terlihat | Form Unggah dan dialog sebelum Ajukan, baris biasa di PDF |
| Tanda tangan | Diajukan Oleh (nama, jabatan), Disetujui Oleh | Sama (Tahap 14–15) | Tetap |


### 23.I Catatan eksekusi

- **Poin 1, tiga dugaan terbukti** (test gagal di kode lama, lulus setelah perbaikan):
  - H1: `set_file_tax` (`routers/documents.py`) memakai `_stale_manual_amount()`. Bila jenis pajak atau NPWP berubah dan nominal manual lama dikirim ulang apa adanya, pajak dihitung ulang (`calc=true`, DPP dari tabel dibuang). Nominal manual baru yang sengaja diisi tetap dipakai. `TaxPanel.tsx` menyalakan lagi hitung otomatis dengan catatan "Jenis pajak atau NPWP berubah: nominal manual dihapus, pajak dihitung ulang otomatis."
  - H2: helper `voucher_service.drop_tax_texts(layout, pos)` menghapus uraian pajak buatan PIC (`f{n}:pph`, `f{n}:pph:*`) bila jenis, tarif, DPP, atau NPWP berubah. Dipanggil dari `set_file_tax`, `apply_file_tax_suggestion`, dan `apply_all_taxes`; dicatat di riwayat "Uraian pajak bukti n (tabel voucher)".
  - H3: `POST /documents/{id}/tax/apply-all?only_empty=true` hanya mengisi bukti yang belum punya pajak. Tombol jadi "Isi N bukti yang belum diatur dengan saran sistem"; bila semua sudah diatur, "Ganti semua dengan saran sistem" meminta konfirmasi dulu.
- **"PPh" jadi "Pajak"**: label umum di web (`TaxPanel`, `DocumentPage`, `Upload`, `VoucherRowsEditor`, `VoucherTable` termasuk header CSV, `HistoryPage`, `Reference`, `VendorForm`, `Tour`, `guides.ts`) dan bot Telegram. Nama jenis (PPh 21, PPh 23, PPh 4(2)), kode, field API, dan PDF voucher tetap. Petunjuk jenis pajak di tab Pajak; bar total menampilkan jenis pajak yang dipakai di bawah nominal "Pajak".
- **Kop voucher** (`render_voucher`): pita "VOUCHER PENGELUARAN" lalu kotak Nomor, Nama, Peruntukan (hanya bila diisi), Tanggal, Nominal. Simulasi: Nomor "(terbit setelah disetujui)". Nama dari `submitter_name()`: penanda tangan PENGAJU pertama, cadangan akun atas nama lalu pengunggah. Kop yang lebih tinggi bisa memindahkan tanda tangan ke halaman berikutnya pada voucher dengan banyak baris.
- **Tabel voucher**: kolom No, Tanggal (tanggal invoice, cadangan tanggal pengajuan), Uraian, Qty (qty baris atau 1), Jumlah, di PDF dan tab Tabel voucher. Test regex lama di `test_voucher_pdf.py`, `test_tax.py`, `test_tax_per_line.py`, `test_tahap20.py`, `test_telegram_upload.py` disesuaikan untuk kolom dan label baru (disengaja).
- **Peruntukan**: kolom baru `documents.purpose` (maks. 300), migrasi `a3d6f8b1c427_peruntukan_voucher.py` (setelah `e7b2c5d8f031`). Diisi di form Unggah, bisa diubah lewat `PUT /documents/{id}/options` (riwayat "Peruntukan").
- **Biaya tanpa lampiran**: komponen baru `ExtraCosts.tsx` (uraian, jumlah, catatan alasan, pilihan cepat Biaya Admin Bank/Transfer/Admin) dipakai di form Unggah (bagian 6, field `extra_rows`, divalidasi `validate_layout`, galat 422 bila formatnya salah) dan di dialog baru `SubmitReview.tsx` ("Periksa sebelum diajukan": Peruntukan, biaya tanpa lampiran, ringkasan, Kembali / Ajukan sekarang). Catatan alasan disimpan di baris tambahan (`reason`), tampil di layar Reviewer bersama penanda "tanpa lampiran", tidak dicetak di PDF.
- **Test**: `backend/tests/test_tahap23.py` 12 test lulus. Seluruh backend 501 lulus; 18 gagal sama seperti sebelum perubahan karena butuh AWS Bedrock asli (`test_extraction_integration`, `test_bedrock_client`, `test_ask_end_to_end_with_real_bedrock`). `tsc --noEmit` dan `vite build` lulus.
- **Test layar**: `frontend/cypress/e2e/tahap23.cy.ts` (T23-01..04) ditulis, tetapi Cypress belum bisa dijalankan di lingkungan eksekusi (unduhan binary diblokir). Skenario yang sama dicek dengan Playwright + Chrome: label Pajak, H1 di layar (PPh 23 → PPh 21 dihitung ulang), dialog sebelum Ajukan (Kembali tidak mengajukan; Biaya Admin Bank 25.000 + catatan menaikkan total lalu status Siap Direview), penanda tanpa lampiran dan kolom Tanggal/Qty, biaya tanpa lampiran dari form Unggah; tanpa galat halaman dan dialog browser.
- **Belum dikerjakan**: U23.1 format nomor voucher (usulan desain terpisah untuk dibahas). `cypress/e2e/uat.cy.ts` dan `system.cy.ts` masih mencari tombol lama "Ajukan untuk Direview" sejak sebelum Tahap 23; tidak diubah.

## Tahap 25 — Lepas dari AWS: deploy di VPS klien, AI pindah ke OpenAI (8 Des 2026)

Status: **dieksekusi 8 Des 2026, commit `6e8792d`.** Rencana dan jawaban Naufal atas Q25.1–Q25.7 dan U25.1–U25.6 di 25.H–25.I, catatan eksekusi di 25.J. Wireframe: https://claude.ai/artifact/AMsLzQdF8S5TdoZHN2JZec (3 papan).

### 25.A Pemahaman permintaan (Langkah 1)

1. **Daftar produk AWS yang dipakai** (25.B), karena sulit dirawat.
2. **Aplikasi dipasang di VPS milik klien, tanpa AWS.** Panduan E2E dari VPS kosong, satu skrip `.sh`, dan daftar semua konfigurasi. Klien mulai dari data kosong; server EC2 dimatikan.
3. **AI pindah ke OpenAI** dengan model setara yang dipakai sekarang sebagai bawaan, bisa diganti lewat `.env`, dan **tidak galat saat model diganti-ganti**. Bedrock tetap ada sebagai alternatif.
4. Panduan tambahan: cara mendapatkan kunci OpenAI dari nol, cara membeli domain dan mengatur DNS dari nol, pencegahan bila OpenAI diblokir jaringan klien, Docker beserta untung-ruginya, dan cara mengganti model ke depan.

### 25.B Produk AWS yang dipakai sebelum Tahap 25

| Produk AWS | Wajib? | Dipakai untuk | Pengganti |
| --- | --- | --- | --- |
| Amazon Bedrock: **Nova Lite** | Wajib bila AI menyala | Baca invoice (PDF/foto, pindai per 5 halaman, pisah invoice gabungan), saran pajak, Asisten `/ask` dan `/ask-agent` | OpenAI `gpt-6-luna` |
| Amazon Bedrock: **Titan Text Embeddings V2** (hanya `us-east-1`) | Wajib untuk Asisten | Indeks SOP (FAISS), memori tanya-jawab | OpenAI `text-embedding-3-small`, 1024 dimensi |
| **Amazon S3** | Opsional (bawaan mati) | File unggahan bila `STORAGE_BACKEND=s3`; dokumen SOP bila `AWS_BUCKET` diisi | Folder `storage/` + backup harian; atau S3-compatible lewat `S3_ENDPOINT_URL` |
| **Amazon EC2** (Amazon Linux 2023) | Wajib di deploy lama | Web, API, bot, PostgreSQL, nginx | VPS Ubuntu/Debian (`scripts/deploy_vps.sh`) atau Docker |
| **IAM role** (instance profile) | Wajib di EC2 | Izin Bedrock/S3 tanpa access key | `OPENAI_API_KEY` |
| **IMDSv2**, **Session Manager**, **Security Group** | Pendukung | IP publik di skrip, terminal, port | `DOMAIN`/`PUBLIC_URL`, SSH, firewall VPS/`ufw` |

Tidak dipakai: RDS, Textract, SES, Lambda, CloudWatch, ECR/ECS, Route 53, Secrets Manager.

### 25.C Library (Langkah 2)

| Kebutuhan | Dipakai | Alasan |
| --- | --- | --- |
| Memanggil OpenAI | **`openai==3.66.0` (satu-satunya library baru)** | SDK resmi: retry 429/5xx, timeout, `base_url` untuk Azure/gateway |
| Test tanpa internet | `httpx2.MockTransport` (ikut terpasang bersama `openai`) | Request dan response diperiksa persis tanpa library mock baru |
| Bedrock dan S3 | `boto3` (tetap) | `AI_PROVIDER=bedrock`, `STORAGE_BACKEND=s3`, S3-compatible |
| Docker | `postgres:16-alpine`, `caddy:2-alpine`, `python:3.12-slim`, `node:22-alpine` | Image resmi; Caddy mengurus HTTPS otomatis |
| Backup di luar VPS | `rclone` (paket distro, hanya bila `BACKUP_REMOTE` diisi) | Satu alat untuk Google Drive, OneDrive, NAS, object storage |
| Frontend | Tidak ada library/komponen baru. Kartu biaya memakai `components/AiCostCard.tsx` yang sudah ada | |

### 25.D Langkah perubahan (Langkah 3)

- `app/config.py`: `AI_PROVIDER` (bawaan `openai`), `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_REASONING_EFFORT`, `OPENAI_TIMEOUT_SECONDS`, `OPENAI_MAX_RETRIES`, `AI_FALLBACK_MODEL`, `S3_ENDPOINT_URL`. `LLM_MODEL`/`EMBED_MODEL` kosong = bawaan penyedia; `AI_PRICE_*` kosong = harga dari tabel. Validator menolak nama model penyedia lain dan `AI_PROVIDER` tak dikenal. Properti `reader_model`.
- `app/services/ai_models.py` (baru): bawaan per penyedia, pemeriksaan nama model, tabel harga per 1 juta token (cocok awalan terpanjang, abaikan awalan region Bedrock).
- `app/services/ai_client.py` (baru): `AIError`, `make_ai_client()`, harga dan biaya model pembaca, `status()`.
- `app/services/openai_client.py` (baru): `embed`, `generate`, `read_pdf`, `read_pdf_usage` (PDF sebagai bagian `file` base64). Parameter yang ditolak model (`temperature`, `reasoning_effort`, `max_completion_tokens`→`max_tokens`, `dimensions`) dibuang/diganti lalu dicoba ulang, diingat per model. Galat dibungkus `AIError` dengan penyebab dalam bahasa sederhana.
- `bedrock_client.py`: melempar `AIError`, menerima `model=` untuk model cadangan.
- **Ganti nama (Q25.6)**: `BedrockError` → `AIError`, `app.state.bedrock` → `app.state.ai`, parameter/atribut `bedrock` → `ai` di `extraction_service`, `tax_service`, `document_processing`, `indexing_service`, router `ask`, `ask_agent`, `documents`, `reindex`, dan 9 file test. Perilaku tidak berubah.
- `extraction_service.InvoiceExtractor._read`: model cadangan `AI_FALLBACK_MODEL` bila model utama melempar `AIError`.
- `indexing_service.build_index`: indeks SOP dibangun ulang bila `embed_model` atau `embed_dimension` di meta berbeda; klien S3 tidak dibuat bila `AWS_BUCKET` kosong (VPS tanpa kredensial AWS).
- `qa_memory_service.search`: memori dengan panjang vektor berbeda dilewati.
- **U25.4**: kolom `extractions.ai_model` dan `extractions.ai_cost_usd` (migrasi `b8e3f1a6c205`), diisi `document_processing` saat AI membaca. `metrics_service.ai_usage` memakai biaya tersimpan (pengajuan lama: token × harga sekarang), menambah `ai` (penyedia, model, sumber harga) dan `models` (rincian per model).
- **U25.3**: `AiCostCard.tsx` menampilkan "Model: OpenAI · gpt-6-luna (cadangan …) · embedding …", rincian per model bila lebih dari satu, peringatan bila harga model belum diketahui. Perkiraan rupiah di dialog "Pisahkan invoice" (`DocumentPage.tsx`) mengikuti harga model dari `/health`, bukan angka Nova Lite tetap.
- `/api/health`: `ai_provider`, `reader_model`, `ai_input_idr_per_1k`.
- **U25.2**: `storage.s3_client()` (dulu `_s3`) memakai `S3_ENDPOINT_URL`; dipakai juga oleh indeks SOP.
- `scripts/deploy_vps.sh` (baru), `scripts/deploy_ec2.sh` (menulis `AI_PROVIDER=bedrock`), `Dockerfile`, `docker-compose.yml`, `docker/entrypoint.sh`, `docker/Caddyfile`, `.env.docker.example`, `.dockerignore`.
- Dokumen: `docs/vps_deployment_guide.md`, `docs/panduan_kunci_openai.md`, `docs/panduan_domain_dns.md`, `docs/panduan_ganti_model_ai.md`, `docs/panduan_docker.md`; README, `.env.example`, `ec2_deployment_guide.md` (catatan alternatif), `pytest.ini`.

### 25.E Daftar tugas (Langkah 4)

| ID | Tugas | Status | Commit |
| --- | --- | --- | --- |
| T25.1 | `config.py`: `AI_PROVIDER` (OpenAI bawaan), `OPENAI_*`, bawaan model & harga per penyedia, tolak nama model penyedia lain | [x] | `6e8792d` |
| T25.2 | `ai_models.py`, `ai_client.py`, `openai_client.py`; Bedrock jadi alternatif dengan antarmuka sama | [x] | `6e8792d` |
| T25.3 | Ganti nama `BedrockError`/`app.state.bedrock` → `AIError`/`app.state.ai` (Q25.6) | [x] | `6e8792d` |
| T25.4 | `openai` di `requirements.txt`/`pyproject.toml`; `.env.example` | [x] | `6e8792d` |
| T25.5 | Tahan ganti model: parameter yang ditolak, embedding tanpa `dimensions`, indeks SOP dibangun ulang, memori beda panjang dilewati, model cadangan (U25.5) | [x] | `6e8792d` |
| T25.6 | Model dan biaya per pengajuan (U25.4, migrasi) + kartu biaya AI menyebut model (U25.3) + `/health` | [x] | `6e8792d` |
| T25.7 | Penyimpanan S3-compatible `S3_ENDPOINT_URL` (U25.2) | [x] | `6e8792d` |
| T25.8 | `scripts/deploy_vps.sh`: cek blokir OpenAI di awal, `HTTPS_PROXY`, backup harian + rclone (U25.6), IPv6 opsional; diuji jalan penuh | [x] | `6e8792d` |
| T25.9 | Docker Compose + Caddy (U25.1) dan panduan untung-rugi | [x] | `6e8792d` (belum diuji build, lihat 25.J) |
| T25.10 | Panduan: VPS E2E, kunci OpenAI dari nol, domain & DNS dari nol, ganti model, Docker | [x] | `6e8792d` |
| T25.11 | Test otomatis (25.F), `tsc`, `vite build` | [x] | `6e8792d` |
| T25.12 | Uji setara Nova Lite vs `gpt-6-luna` dengan invoice `samples/` dan kunci OpenAI asli; kalibrasi `QA_MEMORY_MIN_SCORE` | [ ] | butuh kunci OpenAI (25.J) |
| T25.13 | Catat di Tahap 8: BRD/PRD/buku panduan menyebut OpenAI dan VPS (T8.9) | [x] | `6e8792d` |

### 25.F Test (Langkah 6)

- `backend/tests/test_openai_client.py` (18 test, tanpa internet): body embedding (`model`, `dimensions`), embedding tanpa `dimensions` diulang dan diingat, pemetaan pesan sistem/riwayat, `reasoning_effort` kosong tidak dikirim, `temperature`/`reasoning_effort` ditolak lalu diulang tanpa parameter itu, `max_completion_tokens` → `max_tokens`, 400 lain tidak diulang, PDF base64 + token terpakai + `EXTRACTION_MODEL_ID`, model eksplisit, 401/429/404/500 dan putus jaringan jadi `AIError` dengan penyebab, jawaban kosong, kunci kosong gagal saat dipanggil (bukan saat start), `OPENAI_BASE_URL`.
- `backend/tests/test_tahap25.py` (26 test): bawaan OpenAI dan Bedrock, model kustom, nama model penyedia lain ditolak (4 kasus), harga kosong = tabel, `.env.example` bisa dimuat, `AI_PROVIDER` tak dikenal, `make_ai_client`, tabel harga (snapshot, awalan region, awalan terpanjang), harga `.env` menimpa tabel, model cadangan dipakai / tanpa cadangan jatuh ke manual, indeks dipakai ulang bila model sama dan dibangun ulang bila model atau dimensi berubah, memori beda panjang dilewati, model + biaya tersimpan per pengajuan dan tidak berubah saat model diganti, `/health`, `S3_ENDPOINT_URL`; review: biaya model cadangan dihitung dengan harganya sendiri, indeks gagal cepat bila AI tidak terjangkau, panduan server tidak jadi pengetahuan Asisten.
- Skrip: `bash -n` dan `shellcheck -S warning` untuk `deploy_vps.sh` dan `deploy_ec2.sh`; `docker compose config`.


### 25.G Wireframe (Langkah 5)

Artifact 3 papan: https://claude.ai/artifact/AMsLzQdF8S5TdoZHN2JZec. (1) Kartu Biaya AI di Dashboard dengan baris "Model: OpenAI · gpt-6-luna · embedding text-embedding-3-small", rincian per model bila pernah ganti model, dan peringatan bila harga model belum ada di tabel. (2) Keluaran `deploy_vps.sh` langkah demi langkah, termasuk peringatan bila OpenAI diblokir. (3) Alur ganti model: ubah `.env` → restart → indeks SOP dibangun ulang otomatis → pengajuan lama tetap mencatat model lamanya.

### 25.H Open questions (dijawab Naufal, 8 Des 2026)

| ID | Pertanyaan | Jawaban |
| --- | --- | --- |
| Q25.1 | OS VPS klien? | Anggap Ubuntu. Tulis juga pencegahan bila OpenAI diblokir jaringan (vps_deployment_guide §7) |
| Q25.2 | Model bawaan `gpt-6-luna`? | Ya |
| Q25.3 | Kunci OpenAI milik siapa? | Akun klien; buat panduan dapat kunci dari nol (`panduan_kunci_openai.md`) |
| Q25.4 | Pindah data dari server lama? | Tidak, klien mulai kosong |
| Q25.5 | Sudah punya domain? | Belum; buat panduan beli domain dan DNS E2E (`panduan_domain_dns.md`) |
| Q25.6 | Ganti nama `BedrockError`/`app.state.bedrock`? | Ganti; yang penting tidak error saat ganti-ganti model |
| Q25.7 | Nasib EC2/Bedrock? | EC2 dimatikan; OpenAI bawaan, Bedrock alternatif dengan dokumen yang kuat |

### 25.I Usulan (keputusan Naufal)

| ID | Usulan | Keputusan |
| --- | --- | --- |
| U25.1 | Docker Compose + Caddy sebagai jalur kedua | Masuk, dengan panduan untung-rugi (`panduan_docker.md`) |
| U25.2 | Penyimpanan S3-compatible lewat `S3_ENDPOINT_URL` | Masuk |
| U25.3 | Kartu Biaya AI menyebut model | Masuk, dengan catatan model bisa diganti (`panduan_ganti_model_ai.md`) |
| U25.4 | Simpan model dan biaya per pengajuan | Masuk |
| U25.5 | Model cadangan `AI_FALLBACK_MODEL` | Masuk, kosong secara bawaan |
| U25.6 | Backup harian + salinan di luar server (rclone) | Masuk |

### 25.J Catatan eksekusi

- Suite backend `pytest -m "not integration"`: **545 lulus** (501 lama + 44 baru), 18 integrasi dilewati. `npm run build` lulus. `shellcheck` bersih.
- `deploy_vps.sh` diuji jalan penuh di Ubuntu 24.04 (sandbox, systemd distub). Tiga bug ditemukan lalu diperbaiki: paket `openai` belum ada di `requirements.txt`, nginx gagal di server tanpa IPv6 (`listen [::]:80` kini opsional), `nginx reload` saat nginx belum aktif (kini restart). Backup harian jalan; rclone gagal seperti seharusnya karena remote belum diatur.
- Sandbox memblokir `api.openai.com`, jadi jalur "OpenAI diblokir" ikut teruji: skrip memberi peringatan di awal dan `/health` berstatus degraded. Panggilan OpenAI sungguhan **belum** pernah dicoba.
- Docker: `docker compose config` lulus, tetapi `docker build`/`up` **belum diuji** (tidak ada daemon Docker di sandbox).
- Review ulang sebelum serah terima (8 Des 2026), 5 temuan diperbaiki:
  1. Model cadangan: token dan biaya dihitung dengan harga model utama, dan nama model tercatat salah. Kini token model cadangan dicatat terpisah (`USAGE_KEYS`) dan `ai_client.reading_cost()` menghitung tiap bagian dengan harga modelnya sendiri.
  2. Indeks SOP saat OpenAI tidak terjangkau: semua chunk dicoba (masing-masing dengan retry) sehingga server bisa lama sekali belum melayani. Kini satu embedding dicoba dulu dan gagal cepat.
  3. Batas waktu sambungan OpenAI ikut 120 detik; firewall yang membuang paket membuat tiap panggilan menunggu lama. Kini sambungan dibatasi 15 detik (`openai.Timeout`), baca tetap `OPENAI_TIMEOUT_SECONDS`.
  4. Daftar parameter yang ditolak model diubah thread lain saat sedang dibaca (bisa `RuntimeError`); kini dibaca dari salinan.
  5. Lima panduan server baru ikut terindeks sebagai pengetahuan Asisten; kini dikecualikan seperti `TASKS.md` (`NOT_KNOWLEDGE`). Catatan: `ec2_deployment_guide.md` sudah terindeks sejak sebelum Tahap 25 dan tidak diubah.
- Serah terima: `docs/HANDOVER.md` (ringkasan untuk tim IT klien), tautan di README.
- T25.12 terbuka: uji akurasi `gpt-6-luna` dibanding Nova Lite dengan invoice `samples/`, dan kalibrasi `QA_MEMORY_MIN_SCORE` untuk embedding OpenAI, butuh kunci OpenAI asli.

## Tahap 26 — Kotak tanda tangan voucher tidak terpisah dari tabel, ukuran huruf bisa diatur dari pratinjau (8 Des 2026)

Status: **selesai (belum di-commit).** Open questions sudah dijawab Naufal (26.H), usulan U26.1–U26.3 diterima dan dikerjakan. Hasil eksekusi di 26.J. Wireframe: https://claude.ai/artifact/PrAVRDDmv8Uw6unj39TuWK (2 papan).

### 26.A Pemahaman permintaan (Langkah 1)

1. Kotak tanda tangan di voucher sering terpisah: makin banyak baris, kotak bergeser ke halaman berikutnya dan berdiri sendiri.
2. Kotak tanda tangan harus rapi dan menyatu dengan tabel.
3. Usulan Naufal: pengaturan ukuran huruf (angka) di pratinjau sebelum cetak, supaya PIC bisa melihat hasilnya dan merapikan sendiri.

**Penyebab (dicek di sandbox, `voucher_service.render_voucher`):** kotak tanda tangan butuh ±53 mm (kotak 49,4 mm untuk profil pengaju 4 baris + jarak 4 mm), ditambah jarak 14 mm setelah tabel. `_signature_blocks` memindah kotak ke halaman baru bila tidak muat, tetapi tabel tetap di halaman sebelumnya. Dengan pengaju berprofil dan satu penyetuju, voucher **12–17 baris** selalu menghasilkan halaman 2 yang isinya hanya kotak tanda tangan (contoh klien: 13 baris). Di bawah 12 baris semuanya muat; di atas 17 baris total ikut pindah ke halaman 2 sehingga kotak tidak sendirian.

### 26.B Library dan komponen yang dipakai (Langkah 2)

Tidak ada library baru. `fpdf2` (sudah dipakai; render ulang di memori hanya beberapa milidetik), `pypdf` untuk test. Frontend: `SimulationButton`, `Modal`, `PdfFrame`, dan gaya `.btn` yang sudah ada di `DocumentPage.tsx`.

### 26.C Rancangan

**Mode Otomatis (bawaan, tanpa PIC melakukan apa pun).** Sebelum PDF jadi, voucher dirender di memori dan dicek: apakah TOTAL dan kotak tanda tangan ada di halaman yang sama? Bila tidak, dicoba berurutan:
1. Tata letak biasa (huruf tabel 9 pt).
2. Ringkas: jarak tabel ke kotak 14 → 6 mm, tinggi kotak 49 → 40 mm (ruang tanda tangan 18 mm, baris keterangan 4,2 mm).
3. Huruf tabel turun 0,5 pt per langkah: 8,5 → 8 → 7,5 pt (batas bawah, masih terbaca saat dicetak).
4. Masih tidak muat: **2 baris terakhir + TOTAL ikut pindah** ke halaman berikutnya bersama kotak tanda tangan (header tabel diulang). Kotak tidak pernah sendirian.

Yang tidak berubah: kop voucher, huruf di dalam kotak tanda tangan, lampiran bukti, dan voucher yang sudah terbit.

**Pengaturan manual (usulan Naufal).** Di dialog "Simulasi voucher" ditambah baris "Ukuran huruf tabel": tombol **Otomatis** dan angka 7,5–11 pt (tombol − / +, langkah 0,5). Pratinjau dirender ulang setiap kali angka berubah. Di sebelahnya ada penanda "Tanda tangan satu halaman dengan total" (hijau) atau "Tanda tangan terpisah dari tabel" (merah), serta jumlah halaman voucher. Tombol **Simpan untuk voucher ini** menyimpan pilihan per pengajuan, supaya voucher resmi saat disetujui memakai ukuran yang sama. Bila angka manual membuat kotak terpisah, langkah 4 (baris terakhir ikut pindah) tetap berlaku.

### 26.D Langkah perubahan (Langkah 3), masing-masing dengan test singkat

1. `voucher_service`: pisahkan gaya cetak (`VoucherStyle`: ukuran huruf tabel, ringkas, jumlah baris yang ikut pindah) dari `render_voucher`. Render mencatat halaman TOTAL dan halaman kotak tanda tangan. Test: tanpa gaya baru, hasil sama persis dengan sekarang.
2. `render_voucher(..., font_pt=None)`: `None` = Otomatis (langkah 1–4 di 26.C), angka = ukuran manual. Test: 1–30 baris dengan profil pengaju 4 baris → kotak selalu satu halaman dengan TOTAL, dan tidak ada halaman yang isinya hanya kotak.
3. Kolom `documents.voucher_font_pt` (Numeric 3,1, kosong = Otomatis) + migrasi; disimpan lewat endpoint pengaturan voucher yang sudah ada. Test: nilai di luar 7,5–11 ditolak (422), hanya PIC/Intake saat draf yang boleh mengubah.
4. `GET /voucher-preview?font_pt=`: pratinjau dengan angka sementara (belum disimpan). Header `X-Voucher-Layout` berisi `font=8.5; pages=1; signature_with_total=1`. Test: header sesuai isi PDF.
5. `create_voucher` memakai `doc.voucher_font_pt`. Test: voucher resmi sama dengan pratinjau yang disimpan.
6. Frontend `SimulationButton`: baris "Ukuran huruf tabel", penanda dari header, pratinjau dimuat ulang 400 ms setelah angka berhenti berubah, tombol Simpan. Reviewer melihat ukuran yang dipilih tanpa bisa mengubahnya. Test: `tsc`, `vite build`.
7. Panduan dalam aplikasi (langkah simulasi) dan SOP: satu kalimat tentang ukuran huruf.

### 26.E Daftar tugas (Langkah 4)

| ID | Tugas | Status | Commit |
| --- | --- | --- | --- |
| T26.1 | Render voucher mencatat halaman TOTAL dan kotak tanda tangan; gaya cetak dipisah | [x] | belum di-commit |
| T26.2 | Mode Otomatis: ringkas → huruf turun sampai 7,5 pt → 2 baris terakhir ikut pindah | [x] | belum di-commit |
| T26.3 | `documents.voucher_font_pt` + migrasi + validasi 7,5–11 dan hak ubah | [x] | belum di-commit |
| T26.4 | `voucher-preview?font_pt=` + header `X-Voucher-Layout`; voucher resmi memakai pilihan tersimpan | [x] | belum di-commit |
| T26.5 | Dialog Simulasi: Otomatis / angka − +, penanda satu halaman, jumlah halaman, Simpan | [x] | belum di-commit |
| T26.6 | Panduan dalam aplikasi + SOP (`POST /reindex`) | [x] | belum di-commit |
| T26.7 | Test otomatis (26.F), `tsc`, `vite build` | [x] | belum di-commit |
| T26.8 | Usulan U26.1–U26.3: nomor halaman di kaki voucher, penanda "Voucher N hlm" di daftar draf, pratinjau tanpa lampiran saat mengatur huruf | [x] | belum di-commit |
| T26.9 | Test menyeluruh aplikasi (backend, build, E2E 15 skenario di browser, AI tidak terjangkau) + perbaikan yang ditemukan | [x] | belum di-commit |
| T26.10 | Docs serah terima disatukan di `docs/catatan-instalasi-untuk-amiga/` (+ panduan menjalankan lokal Windows/macOS/Linux), README diperbarui | [x] | belum di-commit |

### 26.F Test (Langkah 6)

- `tests/test_voucher_pdf.py`: parametrize 1–30 baris × (1 pengaju; pengaju berprofil 4 baris + 1 penyetuju; 2 pengaju + 2 penyetuju) → kotak tanda tangan selalu satu halaman dengan TOTAL dan tidak ada halaman berisi kotak saja. Mengganti test lama `test_many_lines_continue_on_next_page_with_total`, yang sekarang justru membolehkan kotak terpisah.
- Otomatis memilih ukuran terbesar yang muat (13 baris contoh klien → muat tanpa turun huruf atau dengan 8,5 pt). Manual 11 pt pada 13 baris → baris terakhir + TOTAL ikut pindah.
- Uraian panjang tetap dibungkus, tidak dipotong (test lama tetap lulus).
- API: `font_pt` di luar rentang ditolak; Reviewer tidak bisa menyimpan; voucher resmi memakai `voucher_font_pt`.

### 26.G Wireframe (Langkah 5)

https://claude.ai/artifact/PrAVRDDmv8Uw6unj39TuWK. (1) Kondisi sekarang 13 baris vs mode Otomatis. (2) Dialog Simulasi dengan Otomatis / angka − +, penanda, dan Simpan (bisa dicoba: naikkan ke 9 pt untuk melihat kotak terpisah).

### 26.H Open questions

| ID | Pertanyaan | Usulan |
| --- | --- | --- |
| Q26.1 | Pilihan ukuran huruf disimpan per pengajuan, atau juga jadi bawaan per klien? | Per pengajuan; Otomatis sudah menangani sebagian besar kasus |
| Q26.2 | Siapa yang boleh mengubah? | PIC dan Intake Support selama draf; Reviewer hanya melihat |
| Q26.3 | Batas bawah 7,5 pt cukup terbaca untuk klien? | 7,5 pt (setara keterangan kecil di faktur pajak) |
| Q26.4 | Yang diatur hanya huruf tabel, atau kop dan kotak tanda tangan juga? | Tabel saja; kop dan kotak tetap supaya seragam |
| Q26.5 | Bila tetap tidak muat: pindahkan 2 baris terakhir + TOTAL bersama kotak (usulan), atau biarkan kotak di halaman baru dengan catatan "lanjutan"? | Pindahkan 2 baris + TOTAL |

**Jawaban Naufal (8 Des 2026):** Q26.1 per pengajuan. Q26.2 sesuai usulan. Q26.3 7,5 pt cukup. Q26.4 kop dan kotak tetap; bila kotak harus pindah, pastikan kasus baris penuh dan kotak penanda tangan penuh tetap rapi. Q26.5 sesuai usulan, adaptif harus robust saat huruf diatur. U26.1–U26.3 diterima.

### 26.I Usulan tambahan

| ID | Usulan | Alasan |
| --- | --- | --- |
| U26.1 | Nomor halaman "Halaman 1 dari 2" dan nomor voucher kecil di kaki setiap halaman voucher | Halaman lepas tetap bisa dikenali saat dicetak |
| U26.2 | Penanda di daftar draf: "Voucher 2 halaman" bila tidak muat satu halaman | PIC tahu sebelum membuka simulasi |
| U26.3 | Pratinjau cepat tanpa lampiran saat mengatur huruf (`attachments=false`, sudah ada) lalu lampiran penuh saat Unduh | Pratinjau terasa instan walau bukti banyak |

### 26.J Hasil eksekusi (8 Des 2026)

- **Voucher** (`voucher_service.layout_voucher`): kandidat dicoba berurutan sampai semua baris kotak tanda tangan satu halaman dengan TOTAL. Otomatis: biasa 9 pt → ringkas 9 → 8,5 → 8 → 7,5 pt → ringkas 9 pt + 2 baris terakhir pindah. Manual: angka pilihan → ringkas → ringkas + 2 baris pindah. Kaki setiap halaman: "Halaman 1 dari 2 - VCH/…" (U26.1). Kop dan huruf kotak tidak berubah (Q26.4).
- **Beda dari rancangan 26.D:** tata letak dikirim lewat `GET /documents/{id}/voucher-layout?font=` (JSON: ukuran, halaman, satu halaman atau tidak, baris pindah) sebagai ganti header `X-Voucher-Layout`, supaya frontend tidak perlu membaca header PDF. Simpan lewat `PUT /documents/{id}/voucher-font` (hak sama dengan ubah lampiran: PIC/Intake selama draf; Reviewer 403; setelah diajukan 409), dicatat di log audit. `documents.voucher_pages` diisi untuk penanda daftar draf (U26.2).
- **Uji ketahanan:** 480 kombinasi (1–40 baris × tanpa penanda tangan / 1+1 berprofil / 4 pengaju + 4 penyetuju × Otomatis, 7,5, 9, 11 pt) → 0 kotak terpisah. `tests/test_tahap26.py` (25 test) memakai 14 jumlah baris × 3 susunan × 4 ukuran.
- **Test menyeluruh:** 572 test backend lulus (`-m "not integration"`), `npm run build` lulus, E2E browser 15/15 skenario (login semua peran, unggah dan baca AI tiruan, draf, simulasi + ukuran huruf, ajukan, setujui, voucher resmi, tanya asisten, isolasi klien, dashboard). Cypress tidak bisa dijalankan di sandbox (unduhan biner diblokir), diganti Playwright.
- **Perbaikan dari test:** (1) biaya AI saat model cadangan dipakai tercatat ke model utama → token cadangan dicatat terpisah, label "utama + cadangan"; (2) bangun indeks saat AI tidak terjangkau mencoba setiap potongan → berhenti di potongan pertama; (3) timeout koneksi OpenAI 15 detik terpisah dari timeout baca; (4) iterasi set yang diubah saat jalan di klien OpenAI; (5) unggah saat AI tidak terjangkau ±50 detik → jeda 60 detik setelah gagal koneksi, sekarang ±17 detik; (6) panduan server ikut terbaca asisten → folder `catatan-instalasi-untuk-amiga` tidak diindeks.
- **Docs:** `HANDOVER.md` dan panduan VPS, kunci OpenAI, domain, ganti model, Docker, EC2 dipindah ke `docs/catatan-instalasi-untuk-amiga/` (01–07 + README), ditambah `06-menjalankan-lokal.md`. Tautan di README, skrip, Dockerfile, compose, `.env.example`, dan buku panduan disesuaikan.

---

## Riwayat pembaruan

| Tanggal | Perubahan |
| --- | --- |
| 20 Okt 2026 | Dibuat dari Ringkasan Feedback Owner (18 Okt) dan commit Tahap 1–5 |
| 20 Okt 2026 | T6.3 selesai (`5305fec`); T6.4 ditambahkan dan selesai (`ecfdf59`) |
| 20 Okt 2026 | Tahap 9 ditambahkan dan selesai (T9.1–T9.8): PPN per invoice, PPh per baris, navigasi cepat, sample pajak; T8.2–T8.4 mencakup Tahap 9 |
| 20 Okt 2026 | Tahap 10 ditambahkan dan selesai (T10.1–T10.6): isi manual saat AI bermasalah, subtotal otomatis, beberapa vendor per voucher, rekening per invoice, pintasan rekening vendor; T8.2–T8.4 mencakup Tahap 10 |
| 20 Okt 2026 | Hash `a31dd37` diisi untuk Tahap 9–10; Tahap 11 ditambahkan dari contoh voucher owner (No. 1702 & 1944) |
| 20 Okt 2026 | Tahap 12 ditambahkan dan selesai (T12.1–T12.2, `4d95069`): batas halaman per file dihapus, AI membaca 5 halaman pertama, label "Jumlah PPN" dikenali; `docs/sop.md` ikut diperbarui (perlu `POST /reindex` agar Asisten memakai isi baru) |
| 21 Okt 2026 | T8.6 ditambahkan dan selesai: buku panduan pengguna PDF v3.0 di `readme/` |
| 21 Okt 2026 | T8.7 ditambahkan (deploy publik): backend FastAPI Cloud + Neon AS sudah berjalan, Vercel menyusul |
| 21 Okt 2026 | T8.7 selesai: frontend Vercel tersambung ke backend FastAPI Cloud (CORS) |
| 21 Okt 2026 | Tahap 13 ditambahkan dan selesai (T13.1–T13.2): rekening opsional, tombol Simpan lebih jelas; `docs/sop.md` ikut diperbarui |
| 21 Okt 2026 | T13.3 ditambahkan dan selesai: dashboard nyaman dipakai di HP |
| 22 Okt 2026 | T13.4 ditambahkan dan selesai: pencarian tersedia di laci menu HP |
| 22 Okt 2026 | Tahap 14 ditambahkan dan selesai (T14.1–T14.10, belum di-commit); T1.6, T2.5 (bagian rekening), T10.4, T10.5, T11.4, T13.1 ditandai diganti oleh T14.x |
| 22 Okt 2026 | T13.5–T13.6 ditambahkan dan selesai: tampilan dashboard full fit ke kanan (hapus max-width 1440px) dan fitur minimizing sidebar desktop (ikon di header sidebar, transisi halus, mode mini 68px dengan hover tooltip berpanah) serta persistensi localStorage |
| 22 Okt 2026 | Hash `3bed3ea` diisi untuk Tahap 14. Tahap 15 ditambahkan dan selesai (T15.1–T15.8, belum di-commit): toggle Diajukan oleh, banyak invoice per PDF, tanda tangan mode gelap; T14.6 ditandai diganti oleh T15.1–T15.2 |
| 22 Okt 2026 | T15.9 ditambahkan dan selesai (belum di-commit): PPN "harga belum termasuk PPN (ditambahkan PPN)" menggantikan "PPN terpisah" |
| 24 Okt 2026 | Hash `4d0cf04` diisi untuk Tahap 15 |
| 24 Okt 2026 | Tahap 16 ditambahkan dan selesai (T16.1–T16.8): penggabungan branch `feat/pisah-invoice-gabungan` ke `main` (tombol AI split on-demand di draf, proteksi serial Faktur Pajak `_is_tax_serial`, saran PPh 23 imbalan jasa dicocokkan PPN 11%/12%, pratinjau lokal file upload, label audit log, alembic Windows fix, 52/52 backend test lulus, frontend build lulus) |
| 24 Okt 2026 | Tahap 17 ditambahkan dan selesai (T17.1–T17.7): perbaikan multi-invoice DSS (filter Faktur Pajak & format uraian transaksi), deteksi total gambar dengan desimal `,-`, serta implementasi toggle & tombol cepat "Atur pajak secara otomatis" di Upload dan Editor Draf |
| 24 Okt 2026 | Tahap 18 ditambahkan dan selesai (T18.1–T18.6): penggabungan terpadu commit `b89472b` dengan penambahan kolom "Terakhir Diubah" & sorting interaktif semua kolom Tabel Riwayat/Dokumen, penyempurnaan `confirm_front_pages` & `fee_from_amounts`, pemetaan acuan kontrak fee DSS (`DSS_KNOWN_FEES`), eliminasi ekstraksi kode driver (`DD00002`/`DD00003`), petunjuk UI PPh 23 pada TaxPanel, 76/76 unit test backend lulus 100%, frontend build sukses |
| 24 Okt 2026 | T18.7 ditambahkan dan selesai: koreksi commit `031e60f` (tabel fee DSS hafalan dan tebakan dari rasio PPN dicabut, urutan tabel bawaan dari server); batasan DPP PPh 23 dikembalikan ke penjelasan Tahap 18. BRD/PRD/SOP perlu mencatat batasan ini (T8.2–T8.4) |
| 24 Okt 2026 | Tahap 19 ditambahkan (feedback tim, 4 poin); T19.1 selesai: saran PPN dari PPN tercetak dan format baris potongan PPh sesuai contoh owner |
| 24 Okt 2026 | T19.2 selesai: alur bot Telegram dengan ringkasan dan pengaturan pajak per bukti, uraian, simulasi voucher PDF |
| 26 Okt 2026 | T19.3 selesai: tutorial di dalam aplikasi (tombol ? dengan sorotan langkah demi langkah) |
| 26 Okt 2026 | T19.5 ditambahkan dan selesai: perbaikan pemisahan invoice dan DPP PPh 23 dari uji nyata berkas DSS |
| 26 Okt 2026 | T19.4 selesai: User Guide Book v4.0 (PDF, pengumpulan tugas MAIN) dan SOP v1.3; Tahap 19 selesai. Buku panduan v3.0 digantikan v4.0 |
| 26 Okt 2026 | User Guide Book v4.0 dan SOP: alamat login utama http://13.212.201.121/login (server EC2) dan bot @amiga_online_ro_bot |
| 26 Okt 2026 | T19.6 ditambahkan dan selesai: galeri dokumentasi visual untuk pengumpulan tugas MAIN |
| 26 Okt 2026 | T19.7 ditambahkan dan selesai: data asli owner dikeluarkan dari repo publik, contoh DSS sintetis |
| 26 Okt 2026 | Riwayat git ditulis ulang (git filter-repo) untuk mengeluarkan dokumen asli owner dari repo publik; semua hash commit di file ini disesuaikan dengan riwayat baru. README: bagian Coba aplikasi dan Mulai cepat |
| 27 Okt 2026 | T8.2 selesai: BRD v3.0 (DOCX dan PDF) di `readme/` |
| 6 Nov 2026 | Tahap 20 ditambahkan (rencana, belum dieksekusi): layar pengisian ala Accurate, PPN dihapus, cara hitung PPh ditambahkan; open questions Q1–Q7 |
| 6 Nov 2026 | Tahap 20 direvisi dengan jawaban Q1–Q7 dan U1–U4; ditambah tabel voucher bisa diubah, lampiran bisa diatur, tata letak lampiran per bukti; wireframe 8 papan |
| 6 Nov 2026 | Tahap 20 dieksekusi (T20.1–T20.10 selesai, belum di-commit): PPN dihapus, cara hitung PPh per bukti, Terapkan saran sistem per bukti, tabel voucher dan lampiran bisa diatur, layar pengisian ala Accurate dengan penanda kelengkapan, layar penuh, pop up dan jendela bukti terpisah, pintasan keyboard. T20.11 sebagian, T20.12 dicatat sebagai T8.8 |
| 6 Nov 2026 | Tahap 21 ditambahkan (rencana, belum dieksekusi): 10 poin review Tahap 20, penyebab perbaikan, langkah, test, open questions Q21.1–Q21.8, usulan U21.1–U21.5 |
| 6 Nov 2026 | Tahap 21 dieksekusi (T21.1–T21.12 selesai, belum di-commit): Terapkan saran sistem diperbaiki, PPh per voucher (web dan bot), tabel voucher bebas diubah dengan baris tambahan, unggah bukti di draf, dialog konfirmasi, lampiran global 1–10 dan halaman sama sekali saja |
| 6 Nov 2026 | Hash `08ed446` diisi untuk Tahap 20 dan 21 (satu commit) |
| 6 Nov 2026 | Tahap 22 ditambahkan (rencana, belum dieksekusi): panduan dalam aplikasi per peran, Pusat Panduan, open questions Q22.1–Q22.5, usulan U22.1–U22.5 |
| 6 Nov 2026 | Tahap 22 dieksekusi (T22.1–T22.7 selesai, belum di-commit): panduan per peran yang bisa diputar ulang, Pusat Panduan, kartu sambutan, Langkah pertama, Perlu tindakan Anda, keadaan kosong, arti status, tombol ⓘ |
| 6 Nov 2026 | Hash `845ebb5` diisi untuk Tahap 22 |
| 6 Des 2026 | Tahap 23 ditambahkan (rencana, belum dieksekusi): feedback klien 5 poin, dugaan penyebab H1–H3, langkah, test, open questions Q23.1–Q23.5, usulan U23.1–U23.5, wireframe 3 papan |
| 6 Des 2026 | Tahap 23 dieksekusi (T23.1–T23.8 selesai, belum di-commit): H1–H3 terbukti dan diperbaiki, label Pajak di web dan bot, kop voucher Nomor/Nama/Peruntukan/Nominal, kolom Tanggal dan Qty, dialog Periksa sebelum diajukan, biaya tanpa lampiran di Unggah dan dialog dengan catatan untuk Reviewer, panduan diperbarui; U23.1 masih dibahas |
| 8 Des 2026 | Tahap 25 ditambahkan (rencana): daftar produk AWS, rencana VPS + OpenAI, open questions Q25.1–Q25.7, usulan U25.1–U25.6, wireframe 3 papan |
| 8 Des 2026 | Tahap 25 dieksekusi (T25.1–T25.11, T25.13 selesai, belum di-commit): OpenAI bawaan dan Bedrock alternatif, tahan ganti model, model dan biaya per pengajuan, S3-compatible, `deploy_vps.sh` diuji penuh, Docker Compose, 5 panduan baru, review ulang (5 perbaikan), `docs/HANDOVER.md`; 545 test lulus. T25.12 menunggu kunci OpenAI |
| 8 Des 2026 | Hash `6e8792d` diisi untuk Tahap 25 |
| 8 Des 2026 | Tahap 26 ditambahkan (rencana): penyebab kotak tanda tangan terpisah (12–17 baris), mode Otomatis, pengaturan ukuran huruf di simulasi, open questions Q26.1–Q26.5, usulan U26.1–U26.3, wireframe 2 papan |
| 8 Des 2026 | Tahap 26 dieksekusi (T26.1–T26.10, belum di-commit): mode Otomatis dan ukuran huruf per pengajuan, U26.1–U26.3, test menyeluruh (572 backend, E2E 15/15), 6 perbaikan, docs serah terima disatukan di `docs/catatan-instalasi-untuk-amiga/` |
