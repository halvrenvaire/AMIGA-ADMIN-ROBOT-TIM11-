# Panduan Mengganti Model dan Penyedia AI

Sejak Tahap 25, model AI AMIGA diatur sepenuhnya lewat `backend/.env`. Tidak ada nama model yang perlu diubah di kode. Panduan ini untuk admin server yang ingin mengganti model (lebih murah, lebih teliti, atau model baru di masa depan).

## 1. Peran setiap model

| Peran | Dipakai untuk | Pengaturan | Bawaan OpenAI | Syarat model |
| --- | --- | --- | --- | --- |
| Model jawaban | Asisten AI, saran jenis pajak per bukti dan per baris | `LLM_MODEL` | `gpt-6-luna` | Model chat (teks) |
| Model pembaca invoice | Membaca PDF/foto invoice, memindai invoice gabungan, mencari halaman depan | `EXTRACTION_MODEL_ID` (kosong = `LLM_MODEL`) | `gpt-6-luna` | **Wajib menerima gambar/PDF** |
| Model cadangan | Dipakai otomatis bila model pembaca gagal dipanggil | `AI_FALLBACK_MODEL` (kosong = tanpa cadangan) | — | Sama dengan model pembaca |
| Model embedding | Pencarian SOP dan memori tanya-jawab Asisten | `EMBED_MODEL`, `EMBED_DIMENSION` | `text-embedding-3-small`, 1024 | Model embedding |

Penyedia dipilih dengan `AI_PROVIDER`: `openai` (bawaan) atau `bedrock` (alternatif, server AWS).

## 2. Cara mengganti

1. Ubah baris yang diperlukan di `backend/.env` (`sudo -u amiga nano /opt/amiga/backend/.env`, atau `backend/.env` untuk Docker).
2. **Izinkan model baru di project OpenAI** bila daftar model dibatasi ([panduan_kunci_openai.md](panduan_kunci_openai.md) langkah 5).
3. Restart: `sudo systemctl restart amiga-web` (Docker: `docker compose up -d`).
4. Cek: `curl -s http://127.0.0.1:3000/api/health` menyebut model baru (`llm_model`, `reader_model`, `embed_model`), lalu unggah satu invoice uji dan lihat hasilnya.
5. Lihat **Dasbor → kartu "Estimasi biaya AI"**: baris *Model* menyebut model baru. Bila muncul "Harga model ... belum diketahui", isi harga (bagian 4).

Baris yang dikosongkan kembali ke bawaan aplikasi, jadi cara paling aman untuk "kembali seperti semula" adalah mengosongkan baris model.

## 3. Contoh

| Kebutuhan | Isi `.env` |
| --- | --- |
| Bawaan (setara Amazon Nova Lite) | semua baris model kosong |
| Baca invoice lebih teliti, jawaban tetap hemat | `EXTRACTION_MODEL_ID=gpt-5.4-mini` |
| Paling hemat | `LLM_MODEL=gpt-5.4-nano` |
| Jaga-jaga bila model utama bermasalah | `AI_FALLBACK_MODEL=gpt-5.4-mini` |
| Model lebih teliti tanpa ganti model | `OPENAI_REASONING_EFFORT=low` (lebih lambat dan lebih banyak token) |
| Azure OpenAI | `OPENAI_BASE_URL=https://<resource>.openai.azure.com/openai/v1`, `OPENAI_API_KEY=<kunci Azure>`, `LLM_MODEL=<nama deployment>`, `EMBED_MODEL=<nama deployment embedding>` |
| Gateway/server kompatibel OpenAI | `OPENAI_BASE_URL=https://gateway.kantor/v1`, `OPENAI_REASONING_EFFORT=` (kosong) |
| Amazon Bedrock (server EC2) | `AI_PROVIDER=bedrock`, baris model kosong (Nova Lite + Titan V2), `LLM_REGION`, `EMBED_REGION`; kredensial dari IAM role ([ec2_deployment_guide.md](ec2_deployment_guide.md)) |

Harga per 1 juta token (masuk / keluar) saat panduan ini ditulis (8 Des 2026): `gpt-6-luna` $0,10 / $0,50 · `gpt-5.4-nano` $0,20 / $1,25 · `gpt-5.4-mini` $0,75 / $4,50 · Nova Lite $0,06 / $0,24. Cek harga terbaru di https://platform.openai.com/docs/pricing.

## 4. Apa yang aplikasi tangani sendiri saat model diganti

Supaya mengganti model tidak membuat aplikasi galat:

| Situasi | Yang terjadi |
| --- | --- |
| Model tidak mendukung `temperature`, `reasoning_effort`, atau `max_completion_tokens` (umum pada model penalaran, model lama, atau server kompatibel) | Parameter itu dibuang atau diganti (`max_tokens`) lalu dicoba lagi otomatis; diingat sampai restart. Tercatat di log: "Model ... menolak parameter ..." |
| Model embedding tidak bisa memilih dimensi (mis. `text-embedding-ada-002`) | Dicoba lagi tanpa `dimensions`; panjang vektor mengikuti model |
| Model embedding atau `EMBED_DIMENSION` diganti | Saat restart, indeks SOP **dibangun ulang otomatis** (log: "Model embedding berubah ... dibangun ulang"). Memori tanya-jawab lama diabaikan, bukan dihapus |
| Nama model salah, model dihentikan penyedia, atau sedang gangguan | Bila `AI_FALLBACK_MODEL` diisi, pembacaan invoice diulang dengan model cadangan. Bila tidak, unggahan jatuh ke isi manual seperti biasa, dengan pesan penyebab di log |
| `.env` disalin dari server lain dengan nama model penyedia lain (mis. `amazon.nova-lite` padahal `AI_PROVIDER=openai`) | Server **menolak menyala** dengan pesan yang menyebut baris yang salah, supaya tidak diam-diam gagal di setiap unggahan |
| Harga model baru belum ada di tabel aplikasi | Dasbor menampilkan peringatan dan biaya Rp 0 sampai `AI_PRICE_*` diisi |
| Biaya pengajuan lama | Disimpan per pengajuan bersama nama modelnya saat dibaca, jadi **tidak berubah** walau model/harga diganti. Kartu biaya menampilkan rincian per model bila periode berisi lebih dari satu model |

Harga diisi lewat `.env` (USD per **1.000** token):

```
AI_PRICE_INPUT_PER_1K_USD=0.0002     # = $0,20 per 1 juta token masuk
AI_PRICE_OUTPUT_PER_1K_USD=0.00125   # = $1,25 per 1 juta token keluar
```

Pengembang bisa juga menambah model ke tabel `PRICES_PER_1M` di `backend/app/services/ai_models.py` (harga per 1 juta token), supaya tidak perlu mengisi `.env`.

## 5. Memilih model baru di masa depan

Model AI cepat berganti. Saat ada model baru:

1. **Syarat**: untuk pembaca invoice, model harus menerima input gambar/PDF lewat Chat Completions (lihat halaman model di dokumentasi penyedia: *Input: Text, Image*).
2. **Uji dulu di server uji atau laptop** dengan contoh invoice nyata (`samples/`). Bandingkan nama vendor, nomor, tanggal, total, dan jenis pajak dengan hasil model sekarang. Test integrasi siap pakai: `cd backend && .venv/bin/python -m pytest -m integration tests/test_extraction_integration.py` (butuh `OPENAI_API_KEY`).
3. **Pasang sebagai cadangan dulu** (`AI_FALLBACK_MODEL=model-baru`) atau khusus pembaca (`EXTRACTION_MODEL_ID=model-baru`), pantau satu-dua minggu lewat kartu biaya dan jumlah koreksi PIC, baru jadikan `LLM_MODEL`.
4. Perbarui harga (bagian 4) dan izin model di project OpenAI.

## 6. Pertanyaan umum

**Apakah mengganti model menghapus data?** Tidak. Data pengajuan, voucher, dan riwayat tetap. Hanya indeks pencarian SOP yang dibangun ulang bila model embedding diganti (otomatis, beberapa detik sampai menit).

**Bisakah model jawaban dan pembaca berbeda penyedia?** Tidak dalam satu server: `AI_PROVIDER` berlaku untuk semua peran. Gateway kompatibel OpenAI (`OPENAI_BASE_URL`) bisa dipakai bila perlu mencampur.

**Apa bedanya dengan `AI_EXTRACTION_ENABLED=false`?** Itu mematikan pembacaan invoice oleh AI sama sekali (semua unggahan diisi manual). Asisten dan saran pajak tetap memakai AI bila tersedia.
