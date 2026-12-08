# Serah terima AMIGA Robot Admin

_Versi serah terima: 8 Des 2026 (Tahap 25). Untuk tim IT klien yang memasang dan merawat aplikasi._

## 1. Yang diserahkan

| Bagian | Isi |
| --- | --- |
| Aplikasi web | Dashboard (React) dan API (FastAPI) dalam satu proses, port 3000 di belakang nginx/Caddy |
| Database | PostgreSQL 16 (skema dibuat otomatis lewat `alembic upgrade head`) |
| AI | OpenAI (bawaan): `gpt-6-luna` membaca invoice dan menjawab Asisten, `text-embedding-3-small` untuk indeks SOP. Amazon Bedrock tetap bisa dipakai sebagai alternatif (`AI_PROVIDER=bedrock`) |
| Bot Telegram | Opsional, layanan `amiga-bot` |
| Skrip pasang | `scripts/deploy_vps.sh` (Ubuntu 22.04/24.04, Debian 12) atau Docker Compose (`docker-compose.yml`) |
| Dokumen | Lihat bagian 6 |

Aplikasi **tidak lagi membutuhkan AWS**. Semua berjalan di satu VPS milik klien; yang dipanggil keluar hanya API OpenAI
(dan Telegram bila bot dipakai).

## 2. Kebutuhan minimum

- VPS Ubuntu 22.04/24.04 atau Debian 12 dengan akses root/sudo. Disarankan 2 vCPU / 4 GB RAM (minimum 1 vCPU / 1 GB;
  skrip menambah swap 2 GB).
- Domain (opsional, wajib untuk HTTPS): [panduan_domain_dns.md](panduan_domain_dns.md).
- Kunci API OpenAI dari akun klien dengan billing aktif: [panduan_kunci_openai.md](panduan_kunci_openai.md).
- Server boleh menghubungi `api.openai.com:443`. Bila jaringan memblokir, lihat
  [vps_deployment_guide.md §7](vps_deployment_guide.md#7-bila-openai-diblokir-jaringan-klien).

## 3. Memasang (ringkas)

```bash
sudo apt-get update && sudo apt-get install -y git
git clone <repo> /opt/amiga && cd /opt/amiga
sudo DOMAIN=amiga.contoh.co.id LETSENCRYPT_EMAIL=it@contoh.co.id OPENAI_API_KEY=sk-... bash scripts/deploy_vps.sh
```

Skrip aman dijalankan ulang dan mengerjakan semuanya: paket, PostgreSQL, `backend/.env` dengan rahasia acak,
migrasi, build dashboard, systemd, nginx, HTTPS, firewall (opsional), dan backup harian. Langkah lengkap dan arti tiap
pesan: [vps_deployment_guide.md](vps_deployment_guide.md). Jalur Docker dan perbandingannya: [panduan_docker.md](panduan_docker.md).

## 4. Setelah terpasang

1. Buka `https://<domain>/api/health`: `status` harus `ok`, `ai_provider` = `openai`.
2. Login `admin@amiga.test` dengan password `SEED_DEFAULT_PASSWORD` di `backend/.env`, lalu **ganti password**.
3. Akun dan klien contoh dari `seed.py` (PT Klien Alpha/Beta, `*@amiga.test`) dibuat otomatis untuk uji coba.
   Buat klien dan pengguna sebenarnya lewat menu System Admin, lalu nonaktifkan akun contoh yang tidak dipakai.
4. Uji satu unggahan invoice dari folder `samples/` dan satu pertanyaan di Asisten.
5. Cek kartu **Biaya AI** di Dasbor: baris "Model" menunjukkan model yang aktif.

## 5. Perawatan rutin

| Kegiatan | Cara |
| --- | --- |
| Update aplikasi | `sudo -u amiga git -C /opt/amiga pull && sudo bash scripts/deploy_vps.sh` |
| Ganti model AI | Ubah `LLM_MODEL` / `EMBED_MODEL` di `backend/.env`, `sudo systemctl restart amiga-web`. Indeks SOP dibangun ulang otomatis; biaya pengajuan lama tidak berubah. Detail: [panduan_ganti_model_ai.md](panduan_ganti_model_ai.md) |
| Ganti kunci OpenAI | Ubah `OPENAI_API_KEY`, restart `amiga-web` (dan `amiga-bot`) |
| Backup | Harian 01:30 ke `/var/backups/amiga` (database + file), disimpan 14 hari; salinan luar server lewat `BACKUP_REMOTE` (rclone) |
| Restore | [vps_deployment_guide.md §9](vps_deployment_guide.md#9-update-backup-dan-restore) |
| Log | `journalctl -u amiga-web -f`, `journalctl -u amiga-bot -f` |
| SOP Asisten berubah | Ubah `docs/sop.md`, lalu `POST /api/reindex` dengan `REINDEX_API_KEY` |
| Biaya AI | Kartu Biaya AI di Dasbor (System Admin, Service Lead) dan tagihan di platform.openai.com |

## 6. Peta dokumen

| Dokumen | Untuk |
| --- | --- |
| [vps_deployment_guide.md](vps_deployment_guide.md) | Pasang di VPS dari nol, daftar semua konfigurasi `.env`, troubleshooting |
| [panduan_kunci_openai.md](panduan_kunci_openai.md) | Membuat akun OpenAI, billing, kunci API, batas pemakaian |
| [panduan_domain_dns.md](panduan_domain_dns.md) | Membeli domain, A record, HTTPS |
| [panduan_ganti_model_ai.md](panduan_ganti_model_ai.md) | Mengganti model atau penyedia AI dengan aman |
| [panduan_docker.md](panduan_docker.md) | Jalur Docker Compose, untung-rugi dibanding skrip |
| [ec2_deployment_guide.md](ec2_deployment_guide.md) | Alternatif lama di AWS (Bedrock) |
| [sop.md](sop.md) | SOP yang dijawab Asisten AI |
| [final-docs/](final-docs/) | Buku panduan pengguna dan galeri tangkapan layar |
| [TASKS.md](TASKS.md) | Riwayat pengerjaan per tahap |

## 7. Batasan yang perlu diketahui

- Akurasi `gpt-6-luna` membaca invoice belum diuji dengan kunci OpenAI asli (TASKS T25.12). Uji dengan `samples/`
  sebelum dipakai penuh; bila kurang teliti, naikkan `OPENAI_REASONING_EFFORT` atau ganti model.
- Jalur Docker sudah tervalidasi konfigurasinya, tetapi build image belum pernah dijalankan.
- Buku panduan pengguna (PDF) masih menyebut Amazon Bedrock dan server EC2 (TASKS T8.9).
- Format nomor voucher menunggu keputusan tim Keuangan (TASKS U23.1).
