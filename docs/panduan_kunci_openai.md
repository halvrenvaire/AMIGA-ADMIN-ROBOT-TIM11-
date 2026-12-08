# Panduan Kunci API OpenAI untuk AMIGA Robot Admin (dari nol)

Untuk tim IT atau admin klien. Hasil akhirnya: satu **kunci API** (`sk-...`) milik akun OpenAI klien, dengan saldo, batas biaya bulanan, dan akses hanya ke model yang dipakai AMIGA. Kunci itu diisi ke `backend/.env` di server (`OPENAI_API_KEY=`).

> Nama menu di dashboard OpenAI bisa sedikit berubah. Bila tidak menemukan menu yang disebut di sini, cari menu dengan nama yang mirip di halaman pengaturan (ikon roda gigi).

## Ringkasan

| Langkah | Yang dilakukan | Waktu |
| --- | --- | --- |
| 1 | Buat akun di platform.openai.com dengan email kantor | 5 menit |
| 2 | Isi profil organisasi (nama perusahaan klien) | 2 menit |
| 3 | Tambah kartu pembayaran dan beli saldo awal | 5 menit (+ hingga beberapa jam sampai aktif) |
| 4 | Buat project "AMIGA Robot Admin" dan batas biaya bulanan | 5 menit |
| 5 | Batasi model yang boleh dipakai project | 3 menit |
| 6 | Buat kunci API project | 2 menit |
| 7 | Uji kunci dari server dan pasang di `.env` | 5 menit |
| 8 | Pantau pemakaian, ganti kunci bila bocor | rutin |

## 1. Buat akun

1. Buka **https://platform.openai.com** → **Sign up**.
2. Pakai **email kantor yang dipegang jangka panjang** (mis. `it@namaklien.co.id` atau email grup), bukan email pribadi karyawan. Akun ini akan menerima tagihan dan peringatan biaya.
3. Verifikasi email dan nomor HP.

Akun API **terpisah** dari langganan ChatGPT. Punya ChatGPT Plus/Team tidak otomatis memberi saldo API.

## 2. Isi profil organisasi

**Settings → Organization → General**: isi nama organisasi dengan nama perusahaan klien. Organisasi adalah "pemilik" tagihan; anggota tim bisa diundang di **Members** (beri peran *Reader* untuk yang hanya perlu melihat pemakaian).

## 3. Pembayaran dan saldo awal

API OpenAI memakai **saldo prabayar (prepaid credits)**: saldo dibeli dulu, lalu terpotong sesuai pemakaian.

1. **Settings → Billing → Payment methods → Add payment method**. Kartu kredit atau debit bank (kartu virtual/prabayar sering ditolak). Tagihan dalam USD; transaksi dengan kartu Indonesia bisa dikenai biaya kurs oleh bank.
2. **Add to credit balance** (atau **Buy credits**): beli saldo awal. Untuk uji coba dan bulan pertama AMIGA, **USD 10–20** sudah cukup (lihat perkiraan di bawah). Saldo bisa butuh beberapa menit sampai beberapa jam sampai bisa dipakai.
3. **Auto recharge** (opsional): isi ulang otomatis bila saldo di bawah batas tertentu. Disarankan **aktif** dengan nilai kecil, supaya AI tidak tiba-tiba berhenti di tengah bulan saat saldo habis.

Catatan:
- Saldo prabayar punya masa berlaku (biasanya 1 tahun) dan tidak bisa dikembalikan, jadi beli secukupnya.
- Akun baru mulai di **Usage tier 1** dengan batas kecepatan rendah. Tier naik otomatis setelah total pembayaran dan umur akun bertambah. Untuk volume AMIGA (puluhan sampai ratusan invoice per hari) tier awal sudah cukup.
- Beberapa model terbaru kadang mensyaratkan **verifikasi organisasi** (foto KTP/paspor + selfie lewat pihak ketiga) di **Settings → Organization → General → Verify**. Model bawaan AMIGA tidak memerlukannya pada saat panduan ini ditulis; lakukan hanya bila dashboard memintanya.

### Perkiraan biaya

Biaya AMIGA terutama dari membaca invoice. Rumusnya: token masuk × harga masuk + token keluar × harga keluar. Harga bawaan `gpt-6-luna`: **USD 0,10 per 1 juta token masuk, USD 0,50 per 1 juta token keluar**. Embedding SOP (`text-embedding-3-small`) USD 0,02 per 1 juta token, hampir nol untuk pemakaian AMIGA.

Angka per invoice tergantung jumlah halaman dan mode baca. Setelah beberapa hari dipakai, angka sebenarnya terlihat di **Dasbor AMIGA → kartu "Estimasi biaya AI"** (per pengajuan dan per invoice, dalam rupiah). Pakai angka itu untuk menentukan batas biaya bulanan di langkah 4.

## 4. Project dan batas biaya bulanan

Project memisahkan kunci, pemakaian, dan batas biaya AMIGA dari pemakaian lain di organisasi yang sama.

1. Pojok kiri atas (pemilih project) → **Create project** → nama **AMIGA Robot Admin**.
2. Di project itu: **Settings → Limits** (atau **Project → Limits**) → **Set budget**:
   - **Monthly budget**: mis. USD 20. Saat tercapai, panggilan API project ditolak sampai bulan berikutnya atau sampai budget dinaikkan. Di AMIGA, artinya unggahan menjadi draf manual (tidak ada data hilang).
   - **Email alerts**: tambahkan peringatan di 80% dan 95% ke email IT dan pemilik bisnis.

## 5. Batasi model yang boleh dipakai

Masih di **Limits** project, bagian **Model usage / Allowed models** (bila tersedia): pilih *allow list* dan izinkan hanya model yang dipakai AMIGA:

- `gpt-6-luna` (bawaan: baca invoice, saran pajak, Asisten)
- `text-embedding-3-small` (pencarian SOP Asisten)
- model lain yang sengaja diisi di `.env` (`EXTRACTION_MODEL_ID`, `AI_FALLBACK_MODEL`)

Ini mencegah biaya tak terduga bila kunci bocor dan dipakai untuk model mahal. **Ingat** menambahkan model baru ke daftar ini setiap kali model di `.env` diganti ([panduan_ganti_model_ai.md](panduan_ganti_model_ai.md)); bila lupa, AMIGA menampilkan galat "nama model tidak dikenal atau akun belum punya akses".

## 6. Buat kunci API

1. Di project **AMIGA Robot Admin** → **API keys** → **Create new secret key**.
2. **Owned by**: pilih **Service account** bila tersedia (kunci tidak ikut hilang saat karyawan yang membuatnya keluar). Nama: `amiga-server-produksi`.
3. **Permissions**: *All* paling sederhana. Bila ingin ketat, pilih *Restricted* dan beri izin **Write** untuk **Model capabilities** (Chat completions, Embeddings) saja.
4. **Salin kunci saat itu juga** (diawali `sk-`). Kunci hanya ditampilkan sekali. Simpan di password manager kantor, jangan di chat grup, email, atau dokumen bersama.

## 7. Uji dari server dan pasang

Di VPS (ganti `sk-...` dengan kunci Anda; spasi di awal perintah membuatnya tidak tersimpan di riwayat shell bash):

```bash
 export OPENAI_API_KEY='sk-...'
curl -s https://api.openai.com/v1/models -H "Authorization: Bearer $OPENAI_API_KEY" | head -c 200; echo
```

| Hasil | Arti |
| --- | --- |
| Daftar model (`"object": "list"`) | Kunci valid dan jaringan terbuka |
| `401` / `invalid_api_key` | Kunci salah ketik atau sudah dicabut |
| `429` / `insufficient_quota` | Saldo belum masuk atau habis, atau budget project tercapai |
| Timeout / `000` | Jaringan memblokir `api.openai.com` ([vps_deployment_guide.md](vps_deployment_guide.md) bagian 7) |

Pasang di AMIGA:

- **Deploy baru**: `sudo OPENAI_API_KEY='sk-...' bash scripts/deploy_vps.sh`, atau jalankan skrip tanpa variabel itu dan tempel kunci saat ditanya.
- **Server yang sudah jalan**: `sudo -u amiga nano /opt/amiga/backend/.env` → isi `OPENAI_API_KEY=sk-...` → `sudo systemctl restart amiga-web`.
- **Docker**: isi di `backend/.env`, lalu `docker compose up -d`.

Cek: `curl -s http://127.0.0.1:3000/api/health` menyebut `"ai_provider":"openai"`, lalu unggah satu invoice uji.

## 8. Perawatan

- **Pantau pemakaian**: dashboard OpenAI → **Usage** (per project, per model, per hari), dan kartu "Estimasi biaya AI" di Dasbor AMIGA.
- **Kunci bocor atau karyawan pemegang kunci keluar**: buat kunci baru (langkah 6), ganti di `.env`, restart, lalu **Revoke** kunci lama di **API keys**. AMIGA tidak menyimpan kunci di tempat lain.
- **Rotasi berkala**: ganti kunci tiap 6–12 bulan dengan cara yang sama.
- **Data**: secara bawaan, data yang dikirim lewat API tidak dipakai OpenAI untuk melatih model. Kebijakan retensi terbaru ada di halaman *Data controls* dashboard; sampaikan ke klien bila invoice dianggap data sensitif.

## Referensi

- Dashboard: https://platform.openai.com
- Harga model: https://platform.openai.com/docs/pricing
- Model bawaan AMIGA: https://developers.openai.com/api/docs/models/gpt-6-luna
