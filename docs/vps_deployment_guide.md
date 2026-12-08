# Panduan Deploy AMIGA Robot Admin ke VPS Klien (tanpa AWS)

> Cara deploy utama sejak Tahap 25 (8 Des 2026). Skrip: `scripts/deploy_vps.sh`. Alternatif Docker: [panduan_docker.md](panduan_docker.md). Server AWS EC2 + Bedrock tetap didukung sebagai alternatif ([ec2_deployment_guide.md](ec2_deployment_guide.md)).
>
> Panduan pendamping: [kunci OpenAI dari nol](panduan_kunci_openai.md) · [domain dan DNS dari nol](panduan_domain_dns.md) · [mengganti model AI](panduan_ganti_model_ai.md).

Panduan ini membawa aplikasi dari VPS kosong sampai bisa dipakai: dashboard, API, bot Telegram, AI pembaca invoice (OpenAI), HTTPS, dan backup harian. Semua berjalan di **satu VPS**; satu-satunya layanan luar yang wajib adalah **API OpenAI** (bisa diganti penyedia lain lewat `.env`).

## Daftar isi

1. [Gambaran arsitektur](#1-gambaran-arsitektur)
2. [Yang perlu disiapkan klien](#2-yang-perlu-disiapkan-klien)
3. [Cara cepat: satu skrip](#3-cara-cepat-satu-skrip)
4. [Yang dikerjakan skrip, langkah demi langkah](#4-yang-dikerjakan-skrip-langkah-demi-langkah)
5. [Daftar lengkap konfigurasi `backend/.env`](#5-daftar-lengkap-konfigurasi-backendenv)
6. [Mengganti model atau penyedia AI](#6-mengganti-model-atau-penyedia-ai)
7. [Bila OpenAI diblokir jaringan klien](#7-bila-openai-diblokir-jaringan-klien)
8. [Cek hasil deploy](#8-cek-hasil-deploy)
9. [Update, backup, dan restore](#9-update-backup-dan-restore)
10. [Troubleshooting](#10-troubleshooting)
11. [Lembar contek](#11-lembar-contek)

---

## 1. Gambaran arsitektur

```
Pengguna (browser / HP)            Telegram
        │ https://domain-klien           ▲
        ▼                                │ (keluar, polling)
 ┌──────────────────────── VPS klien (Ubuntu 24.04) ────────────────────────┐
 │  nginx :80/:443  (HTTPS Let's Encrypt, batas unggah 210 MB)               │
 │        │                                                                 │
 │        ▼                                                                 │
 │  amiga-web  (uvicorn app.serve:app, 127.0.0.1:3000, user "amiga")        │
 │   ├─ dashboard React (frontend/dist)                                     │
 │   ├─ API /api                                                            │
 │   └─ indeks SOP (FAISS, backend/data/faiss_index)                        │
 │  amiga-bot  (bot Telegram, opsional) ── memanggil 127.0.0.1:3000/api     │
 │  PostgreSQL (127.0.0.1:5432)      storage/ (file unggahan & voucher PDF) │
 │  cron 01:30 → /var/backups/amiga (pg_dump + storage, 14 hari)            │
 └──────────────────────────────────────┬───────────────────────────────────┘
                                        │ HTTPS keluar
                                        ▼
                         API OpenAI (baca invoice, saran pajak,
                         Asisten AI, embedding SOP)
```

Perbandingan dengan server AWS sekarang:

| Bagian | Sekarang (AWS) | VPS klien |
| --- | --- | --- |
| Server | Amazon EC2 (Amazon Linux 2023), Session Manager | VPS apa saja dengan Ubuntu 22.04/24.04 atau Debian 12, SSH (atau Docker di OS apa pun) |
| Akses AI | Amazon Bedrock lewat IAM role (instance profile) | Kunci API OpenAI di `backend/.env` |
| Model baca invoice & jawaban | Amazon Nova Lite | `gpt-6-luna` (bawaan, bisa diganti) |
| Embedding SOP & memori Asisten | Amazon Titan Text Embeddings V2 (1024 dimensi) | `text-embedding-3-small` dipotong ke 1024 dimensi |
| File unggahan | folder `storage/` (opsional Amazon S3) | folder `storage/` + backup harian |
| Database | PostgreSQL 15 lokal | PostgreSQL bawaan distro, lokal |
| HTTPS | opsional, manual | otomatis bila `DOMAIN` diisi |

## 2. Yang perlu disiapkan klien

**VPS**

| | Minimum | Disarankan |
| --- | --- | --- |
| CPU / RAM | 1 vCPU / 1 GB (+ swap 2 GB, dibuat skrip) | 2 vCPU / 4 GB |
| Disk | 20 GB | 40 GB SSD (file invoice + backup 14 hari) |
| OS | Ubuntu 22.04, Ubuntu 24.04, Debian 12 (64-bit) | Ubuntu 24.04 LTS |
| Jaringan | IP publik; port 22, 80, 443 terbuka masuk; HTTPS keluar ke `api.openai.com`, `github.com`, `registry.npmjs.org`, `pypi.org`, `api.telegram.org` | |
| Akses | user dengan `sudo` (atau root) lewat SSH | |

**Akun dan data**

1. **Kunci API OpenAI** dari akun OpenAI milik klien, dengan saldo (prepaid credit) dan batas biaya bulanan. Langkah dari nol sampai kunci siap: [panduan_kunci_openai.md](panduan_kunci_openai.md).
2. **Domain** (sangat disarankan, untuk HTTPS), mis. `amiga.namaklien.com`, dengan **A record** mengarah ke IP VPS, plus email untuk sertifikat Let's Encrypt. Cara membeli domain dan mengatur DNS dari nol: [panduan_domain_dns.md](panduan_domain_dns.md).
3. **Token bot Telegram** (opsional): bot baru dari @BotFather, atau token bot lama bila bot lama dimatikan.
4. Akses ke repo GitHub (atau salinan kode dalam bentuk zip).

## 3. Cara cepat: satu skrip

Di VPS, sebagai user dengan sudo:

```bash
sudo apt-get update && sudo apt-get install -y git
sudo git clone https://github.com/halvrenvaire/AMIGA-ADMIN-ROBOT-TIM11-.git /opt/amiga
cd /opt/amiga

# Dengan domain + HTTPS + kunci OpenAI sekaligus (disarankan)
sudo DOMAIN=amiga.klien.co.id LETSENCRYPT_EMAIL=it@klien.co.id ENABLE_UFW=1 bash scripts/deploy_vps.sh

# Atau tanpa domain (akses lewat http://IP-PUBLIK); skrip menanyakan kunci OpenAI
sudo PUBLIC_URL=http://203.0.113.10 bash scripts/deploy_vps.sh
```

Skrip aman dijalankan ulang. Isi `backend/.env` yang sudah ada dipertahankan; yang kosong dilengkapi.

Variabel yang bisa diberikan ke skrip:

| Variabel | Bawaan | Fungsi |
| --- | --- | --- |
| `APP_USER` | `amiga` | User Linux tanpa hak root yang menjalankan aplikasi dan bot |
| `DOMAIN` | kosong | Nama domain. Kosong = akses lewat IP |
| `LETSENCRYPT_EMAIL` | kosong | Diisi bersama `DOMAIN` untuk HTTPS otomatis |
| `PUBLIC_URL` | IP pertama server | Alamat publik bila tanpa domain (VPS ber-NAT wajib mengisi ini) |
| `OPENAI_API_KEY` | kosong (ditanyakan) | Disimpan ke `backend/.env` |
| `APP_PORT` | `3000` | Port aplikasi di 127.0.0.1 |
| `ENABLE_UFW` | `0` | `1` = nyalakan firewall ufw, hanya SSH/80/443 terbuka |
| `BACKUP` | `1` | `0` = jangan pasang backup harian |
| `BACKUP_DIR` / `BACKUP_KEEP_DAYS` | `/var/backups/amiga` / `14` | Lokasi dan masa simpan backup |
| `MAX_BODY` | `210m` | Batas unggahan nginx (20 bukti × 10 MB) |
| `BACKUP_REMOTE` | kosong | Remote rclone untuk salinan backup di luar VPS, mis. `gdrive:amiga-backup` (bagian 9) |
| `HTTPS_PROXY` | kosong | Proxy kantor bila VPS tidak boleh langsung ke internet; ikut dipasang di layanan aplikasi (bagian 7) |

## 4. Yang dikerjakan skrip, langkah demi langkah

Bila skrip gagal di satu langkah, perintah manual di bawah bisa dijalankan sendiri.

1. **Swap 2 GB** bila RAM < 2 GB, supaya `pip install` dan `npm run build` tidak `Killed`.
2. **Paket**: `git curl postgresql nginx python3 python3-venv`. Python minimal 3.11; di Ubuntu 22.04 skrip memasang Python 3.12 dari PPA deadsnakes. `certbot` hanya bila `DOMAIN` + email diisi. Lalu **cek koneksi keluar ke `api.openai.com:443`**: bila diblokir, skrip memberi peringatan di awal (bukan setelah semua terpasang), lihat bagian 7.
3. **User aplikasi** `amiga` dibuat dan menjadi pemilik folder repo. PostgreSQL dinyalakan, hanya mendengarkan `127.0.0.1`.
4. **`backend/.env`** dibuat dengan rahasia acak (`JWT_SECRET`, password database, `SEED_DEFAULT_PASSWORD`, `REINDEX_API_KEY`), `AI_PROVIDER=openai`, model bawaan, dan alamat publik untuk `FRONTEND_URL`/`CORS_ORIGINS`. Izin file `600`.
5. **Database**: user dan database dibuat dari `DATABASE_URL` (aman diulang).
6. **Backend**: `.venv`, `pip install -r requirements.txt`, `alembic upgrade head`, `python seed.py`.
7. **Cek AI**: satu panggilan embedding + satu jawaban pendek. Bila gagal, pesan singkat menyebut penyebabnya (kunci salah, kuota habis, model tidak dikenal, atau jaringan diblokir), deploy tetap lanjut, dan aplikasi berjalan tanpa AI (unggahan jadi draf manual).
8. **Frontend**: Node 22 lewat nvm di home user `amiga`, `npm ci && npm run build` → `frontend/dist`.
9. **Layanan**: systemd `amiga-web` (dan `amiga-bot` bila token Telegram diisi) sebagai user `amiga`, menyala sendiri setelah reboot. nginx di `/etc/nginx/sites-available/amiga` (IPv6 hanya bila server mendukungnya). Bila `DOMAIN` + email: `certbot --nginx --redirect`.
10. **Firewall** (bila `ENABLE_UFW=1`) dan **backup harian** `/usr/local/bin/amiga-backup` lewat `/etc/cron.d/amiga-backup`, plus salinan ke luar VPS bila `BACKUP_REMOTE` diisi.

Skrip ini sudah diuji jalan penuh di Ubuntu 24.04 (jalan pertama dan jalan ulang), termasuk jaringan yang memblokir OpenAI.

## 5. Daftar lengkap konfigurasi `backend/.env`

Hanya baris bertanda **Wajib** yang harus ada; sisanya punya bawaan di `backend/app/config.py`. Setelah mengubah `.env`: `sudo systemctl restart amiga-web amiga-bot`.

### Inti

| Variabel | Wajib | Bawaan / contoh | Keterangan |
| --- | --- | --- | --- |
| `DATABASE_URL` | **Wajib** | `postgresql+psycopg://amiga:<acak>@127.0.0.1:5432/amiga_robot_admin` | Dibuat skrip |
| `JWT_SECRET` | **Wajib** | acak ≥ 32 karakter | Server menolak menyala bila lemah. Mengganti = semua pengguna login ulang |
| `JWT_EXPIRE_MINUTES` | | `480` | Lama sesi login |
| `SEED_DEFAULT_PASSWORD` | | acak | Password akun awal dari `seed.py` |
| `REINDEX_API_KEY` | | acak | Header `X-API-Key` untuk `POST /api/reindex` |
| `CORS_ORIGINS` | **Wajib** | `https://amiga.klien.co.id` | Alamat dashboard, dipisah koma |
| `FRONTEND_URL` | **Wajib** | sama dengan di atas | Untuk tautan di pesan bot |

### Penyimpanan file

| Variabel | Bawaan | Keterangan |
| --- | --- | --- |
| `STORAGE_BACKEND` | `local` | Di VPS selalu `local` |
| `LOCAL_STORAGE_DIR` | `../storage` | Relatif ke `backend/` |
| `AWS_BUCKET`, `AWS_REGION`, `AWS_ACCESS_KEY`, `AWS_SECRET_ACCESS_KEY` | kosong | Hanya bila `STORAGE_BACKEND=s3` |
| `S3_ENDPOINT_URL` | kosong | Penyimpanan S3-compatible selain AWS: MinIO, Cloudflare R2, Wasabi, IDCloudHost Object Storage. Isi dengan endpoint penyedia, `AWS_BUCKET` dengan nama bucket, dan `AWS_ACCESS_KEY`/`AWS_SECRET_ACCESS_KEY` dengan kunci dari penyedia itu |

### AI (Tahap 25)

Semua baris model boleh **dikosongkan**: aplikasi memakai bawaan penyedia. Detail dan contoh: [panduan_ganti_model_ai.md](panduan_ganti_model_ai.md).

| Variabel | Bawaan | Keterangan |
| --- | --- | --- |
| `AI_PROVIDER` | `openai` | `openai` atau `bedrock` (alternatif, server AWS) |
| `OPENAI_API_KEY` | — | **Wajib** bila `AI_PROVIDER=openai` dan AI dipakai |
| `OPENAI_BASE_URL` | kosong (`https://api.openai.com/v1`) | Untuk Azure OpenAI, gateway/proxy kantor, atau server kompatibel OpenAI |
| `LLM_MODEL` | `gpt-6-luna` | Model jawaban Asisten, saran pajak, dan (bila `EXTRACTION_MODEL_ID` kosong) pembaca invoice |
| `EXTRACTION_MODEL_ID` | kosong = `LLM_MODEL` | Model khusus membaca PDF/foto invoice. Wajib model yang menerima gambar |
| `AI_FALLBACK_MODEL` | kosong | Model cadangan pembaca invoice bila model utama gagal dipanggil (nama salah, model dihentikan, gangguan) |
| `EXTRACTION_MAX_TOKENS` | `4096` | Batas jawaban saat membaca invoice |
| `EMBED_MODEL` | `text-embedding-3-small` | Embedding SOP dan memori Asisten |
| `EMBED_DIMENSION` | `1024` | Panjang vektor. Mengganti model/dimensi aman: indeks SOP dibangun ulang otomatis saat restart |
| `OPENAI_REASONING_EFFORT` | `none` | `none` = cepat dan hemat (setara Nova Lite). `low`/`medium` = lebih teliti, lebih lambat dan mahal. Kosong = tidak dikirim |
| `OPENAI_TIMEOUT_SECONDS` | `120` | Batas waktu satu panggilan |
| `OPENAI_MAX_RETRIES` | `5` | Ulang otomatis saat 429/5xx |
| `AI_PRICE_INPUT_PER_1K_USD` / `AI_PRICE_OUTPUT_PER_1K_USD` | kosong = harga publik model | Isi bila tagihan berbeda atau model belum ada di tabel harga aplikasi |
| `USD_TO_IDR` | `16500` | Kurs estimasi biaya |
| `LLM_REGION`, `EMBED_REGION` | `ap-southeast-1`, `us-east-1` | Hanya untuk `AI_PROVIDER=bedrock` |

### Perilaku AI (sudah ada, tidak berubah)

| Variabel | Bawaan | Keterangan |
| --- | --- | --- |
| `AI_EXTRACTION_ENABLED` | `true` | `false` = tanpa AI, setiap unggahan jadi draf yang diisi PIC |
| `AI_MAX_PAGES` / `AI_MAX_SCAN_PAGES` | `5` / `40` | Halaman yang dibaca per bagian / per file |
| `MAX_INVOICES_PER_VOUCHER` | `30` | |
| `AI_SPLIT_ENABLED`, `AI_SPLIT_AUTO`, `AI_SPLIT_MIN_PAGES`, `AI_SPLIT_MAX_PAGES`, `AI_SPLIT_MAX_INVOICES`, `AI_SPLIT_WORKERS` | `true`, `false`, `2`, `40`, `30`, `4` | Pemisahan invoice gabungan |
| `RAG_TOP_K`, `RAG_HISTORY_TURNS`, `RAG_MAX_ANSWER_TOKENS` | `8`, `3`, `1024` | Asisten AI |
| `QA_MEMORY_MIN_SCORE`, `QA_MEMORY_TOP_K` | `0.70`, `3` | Ambang memori Asisten; **dikalibrasi ulang untuk embedding OpenAI (T25.6)** |

### Unggahan, antrean, voucher

| Variabel | Bawaan |
| --- | --- |
| `MAX_UPLOAD_MB` / `MAX_UPLOAD_FILES` / `MAX_REIMBURSE_FILES` | `10` / `10` / `20` |
| `REVIEWER_OVERLOAD_THRESHOLD` / `DUE_SOON_DAYS` | `5` / `2` |
| `VOUCHER_PREFIX` | `VCH` |

### Bot Telegram

| Variabel | Bawaan | Keterangan |
| --- | --- | --- |
| `TELEGRAM_BOT_TOKEN` | kosong | Kosong = bot tidak dijalankan |
| `TELEGRAM_BOT_USERNAME` | `amiga_ro_bot` | Tanpa `@` |
| `BOT_API_BASE_URL` | `http://127.0.0.1:3000/api` | Diisi skrip |
| `TELEGRAM_LINK_CODE_MINUTES` | `10` | |

### Frontend (saat build)

| Variabel | Keterangan |
| --- | --- |
| `VITE_API_URL` | **Harus kosong** saat build di VPS: dashboard memanggil `/api` di server yang sama |

## 6. Mengganti model atau penyedia AI

Cukup ubah `backend/.env`, lalu `sudo systemctl restart amiga-web`. Contoh cepat:

| Kebutuhan | Ubah |
| --- | --- |
| Lebih teliti membaca invoice | `EXTRACTION_MODEL_ID=gpt-5.4-mini`; `LLM_MODEL` tetap |
| Lebih hemat | `LLM_MODEL=gpt-5.4-nano` |
| Jaga-jaga model utama bermasalah | `AI_FALLBACK_MODEL=gpt-5.4-mini` |
| Azure OpenAI / gateway | `OPENAI_BASE_URL=...`, `OPENAI_API_KEY=...`, nama deployment di `LLM_MODEL` |
| Pakai Bedrock (server AWS) | `AI_PROVIDER=bedrock` dan kosongkan baris model |

Langkah lengkap, cara memilih model baru di masa depan, dan apa yang terjadi pada biaya serta indeks SOP: [panduan_ganti_model_ai.md](panduan_ganti_model_ai.md).

## 7. Bila OpenAI diblokir jaringan klien

Banyak jaringan kantor atau VPS di data center klien hanya membolehkan koneksi keluar ke alamat tertentu. Bila `api.openai.com` diblokir, aplikasi **tetap berjalan**: unggahan menjadi draf yang diisi PIC manual dan Asisten menjawab "AI tidak tersedia". Supaya tidak terjadi:

**Cegah sebelum deploy**

1. Minta tim IT klien membuka **koneksi keluar (egress) HTTPS port 443** dari IP VPS ke:

   | Host | Untuk | Kapan |
   | --- | --- | --- |
   | `api.openai.com` | AI (wajib) | selalu |
   | `api.telegram.org` | bot Telegram | bila bot dipakai |
   | `acme-v02.api.letsencrypt.org` | sertifikat HTTPS | saat pasang & perpanjang (tiap ±60 hari) |
   | `github.com`, `pypi.org`, `files.pythonhosted.org`, `registry.npmjs.org`, `nodejs.org`, `raw.githubusercontent.com` | instalasi & update | saat deploy/update saja |
   | mirror apt Ubuntu/Debian | paket sistem | saat deploy/update saja |

   OpenAI tidak menerbitkan daftar IP tetap, jadi aturan firewall sebaiknya berbasis **nama host (FQDN)**, bukan IP.
2. Uji dari VPS sebelum menjalankan skrip:
   ```bash
   curl -s -o /dev/null -w '%{http_code}\n' https://api.openai.com/v1/models
   ```
   `401` = terbuka (belum pakai kunci, wajar). `000`/timeout = diblokir. Skrip deploy juga melakukan cek ini di langkah 2 dan memperingatkan lebih awal.
3. Pastikan inspeksi SSL kantor (SSL inspection/MITM) tidak memotong `api.openai.com`, atau CA kantor dipasang di VPS (`/usr/local/share/ca-certificates/` lalu `sudo update-ca-certificates`).

**Bila koneksi langsung memang tidak diizinkan**

| Pilihan | Cara | Catatan |
| --- | --- | --- |
| Lewat proxy kantor | Jalankan skrip dengan `HTTPS_PROXY=http://proxy.kantor:3128`. Skrip memakainya untuk instalasi dan memasangnya di layanan `amiga-web`/`amiga-bot` (`NO_PROXY=127.0.0.1,localhost`) | Paling umum. Proxy harus mengizinkan `api.openai.com` |
| Lewat gateway/Azure OpenAI | `OPENAI_BASE_URL=https://<gateway-atau-azure>/...` dan kunci dari gateway itu | Untuk kantor yang mewajibkan Azure atau gateway AI internal |
| Tanpa AI sementara | `AI_EXTRACTION_ENABLED=false` | Semua unggahan diisi PIC manual; fitur lain normal |

**Memeriksa saat sudah berjalan**: `journalctl -u amiga-web | grep -i "gagal ("` menampilkan penyebab dalam bahasa sederhana, mis. "server tidak bisa menghubungi API OpenAI (firewall/proxy/jaringan)". `curl -s http://127.0.0.1:3000/api/health` berstatus `degraded` bila indeks SOP belum bisa dibangun karena AI tidak terjangkau.

## 8. Cek hasil deploy

```bash
curl -s http://127.0.0.1:3000/api/health          # "database":"ok", "status":"ok", "ai":{...} (T25.7)
systemctl status amiga-web amiga-bot --no-pager
curl -sI https://amiga.klien.co.id | head -1       # HTTP/2 200
```

Uji di browser (urut):

1. Login `admin@amiga.test` → ganti password, buat akun asli klien, nonaktifkan akun dummy. (Klien mulai dari data kosong; tidak ada data yang dipindah dari server lama.)
2. Login sebagai PIC → unggah satu invoice PDF dan satu foto invoice → data vendor, total, dan tanggal terisi AI.
3. Tab pajak → tombol saran pajak AI mengisi jenis pajak.
4. Ajukan → login Reviewer → setujui → PDF voucher terunduh.
5. Asisten AI → tanya "Apa SOP pengajuan reimburse?" → menjawab dengan sumber.
6. Dasbor System Admin → kartu "Estimasi biaya AI" menyebut **Model: OpenAI · gpt-6-luna** dan biayanya.
7. Telegram (bila dipakai) → `/start`, hubungkan akun, kirim foto invoice.
8. `sudo reboot` → setelah menyala, dashboard kembali bisa dibuka tanpa tindakan manual.

## 9. Update, backup, dan restore

**Update kode**

```bash
cd /opt/amiga
sudo -u amiga git pull
sudo bash scripts/deploy_vps.sh
```

**Backup**: otomatis setiap 01:30 ke `/var/backups/amiga` (`db-*.dump`, `storage-*.tar.gz`, disimpan 14 hari). Uji manual: `sudo -u amiga /usr/local/bin/amiga-backup`.

**Salinan di luar VPS (disarankan)**: backup di disk yang sama tidak menolong bila VPS hilang. Dengan [rclone](https://rclone.org) backup ikut disalin ke Google Drive, OneDrive, NAS, atau object storage klien:

1. Siapkan remote sekali, sebagai user aplikasi: `sudo -u amiga rclone config` → `n` (remote baru) → nama mis. `gdrive` → pilih jenis (mis. `drive` untuk Google Drive) → ikuti petunjuknya. Di VPS tanpa browser pilih *"Use auto config? n"* lalu jalankan perintah `rclone authorize` yang ditampilkan di laptop.
2. Jalankan ulang skrip dengan `BACKUP_REMOTE=gdrive:amiga-backup`. Setiap malam folder backup disinkronkan ke remote itu.
3. Uji: `sudo -u amiga /usr/local/bin/amiga-backup && sudo -u amiga rclone ls gdrive:amiga-backup`.

**Restore** (mis. pindah VPS):

```bash
sudo systemctl stop amiga-web amiga-bot
DB_URL="$(sudo grep ^DATABASE_URL= /opt/amiga/backend/.env | cut -d= -f2- | sed 's/+psycopg//')"
sudo -u amiga pg_restore --clean --if-exists --no-owner -d "$DB_URL" /var/backups/amiga/db-YYYYMMDD-HHMM.dump
sudo tar -xzf /var/backups/amiga/storage-YYYYMMDD-HHMM.tar.gz -C /opt/amiga && sudo chown -R amiga:amiga /opt/amiga/storage
sudo bash /opt/amiga/scripts/deploy_vps.sh
```

## 10. Troubleshooting

| Gejala | Penyebab dan solusi |
| --- | --- |
| `Killed` saat `pip install` / `npm run build` | RAM kurang. Pastikan swap aktif (`free -h`), jalankan ulang skrip |
| `502 Bad Gateway` | `amiga-web` mati. `journalctl -u amiga-web -n 80 --no-pager` |
| `JWT_SECRET di .env wajib diisi` | Isi `JWT_SECRET` ≥ 32 karakter atau jalankan ulang skrip |
| `413 Request Entity Too Large` | Naikkan `MAX_BODY`, jalankan ulang skrip |
| Semua unggahan jadi draf manual | AI gagal. `journalctl -u amiga-web \| grep -i "gagal ("` menyebut penyebabnya: kunci salah (`401`), kuota/billing habis (`429`), nama model tidak dikenal (`404`), atau jaringan diblokir (bagian 7) |
| `/api/health` `degraded` | Indeks SOP gagal dibangun karena embedding gagal (lihat baris di atas). Setelah diperbaiki: `curl -X POST -H "X-API-Key: $(sudo grep ^REINDEX_API_KEY= /opt/amiga/backend/.env | cut -d= -f2-)" http://127.0.0.1:3000/api/reindex` |
| Server menolak menyala: "adalah nama model Bedrock" | `.env` disalin dari server AWS lama. Kosongkan `LLM_MODEL`/`EXTRACTION_MODEL_ID`/`EMBED_MODEL` (pakai bawaan) atau isi model OpenAI |
| Kartu biaya AI: "Harga model ... belum diketahui" | Model baru belum ada di tabel harga aplikasi. Isi `AI_PRICE_INPUT_PER_1K_USD`/`AI_PRICE_OUTPUT_PER_1K_USD` |
| `nginx: socket() [::]:80 failed` | Versi skrip lama; skrip sekarang hanya menulis IPv6 bila server mendukungnya. Jalankan ulang skrip |
| certbot gagal | A record domain belum mengarah ke IP VPS, atau port 80 tertutup di firewall penyedia VPS |
| Bot `409 Conflict` | Bot dengan token sama masih berjalan di server lain |
| Tampilan lama setelah update | Muat ulang paksa (Ctrl+Shift+R) |

## 11. Lembar contek

| Tujuan | Perintah |
| --- | --- |
| Log aplikasi / bot | `journalctl -u amiga-web -f` / `journalctl -u amiga-bot -f` |
| Restart | `sudo systemctl restart amiga-web amiga-bot` |
| Ubah konfigurasi | `sudo -u amiga nano /opt/amiga/backend/.env` lalu restart |
| Update | `sudo -u amiga git -C /opt/amiga pull && sudo bash /opt/amiga/scripts/deploy_vps.sh` |
| Backup sekarang | `sudo -u amiga /usr/local/bin/amiga-backup` |
| Password akun awal | `sudo grep SEED_DEFAULT_PASSWORD /opt/amiga/backend/.env` |
