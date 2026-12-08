# Panduan Deploy dengan Docker Compose (alternatif skrip VPS)

AMIGA bisa dipasang dengan dua cara yang hasilnya sama (dashboard + API + bot Telegram + PostgreSQL + HTTPS):

1. **Skrip** `scripts/deploy_vps.sh`: memasang semuanya langsung di Ubuntu/Debian ([vps_deployment_guide.md](vps_deployment_guide.md)).
2. **Docker Compose**: semuanya berjalan sebagai container dari `docker-compose.yml` (panduan ini).

## Mana yang dipilih?

| | Skrip `deploy_vps.sh` | Docker Compose |
| --- | --- | --- |
| OS server | Ubuntu 22.04/24.04, Debian 12 | Apa saja yang bisa menjalankan Docker (Ubuntu, Debian, RHEL/Rocky/Alma, server Windows dengan WSL2, NAS) |
| Yang perlu dipasang dulu | Tidak ada (skrip memasang semuanya) | Docker Engine + plugin Compose |
| Waktu deploy pertama | ±10–15 menit | ±10 menit (build image), lebih cepat bila image sudah jadi |
| Update | `git pull` + jalankan ulang skrip | `git pull` + `docker compose up -d --build` |
| Kembali ke versi sebelumnya | `git checkout <versi>` + jalankan ulang skrip | Sama, atau pakai image versi lama bila disimpan |
| Isolasi | Python, Node, PostgreSQL terpasang di OS server | Semua di dalam container; OS server tetap bersih |
| Bentrok dengan aplikasi lain di server | Mungkin (nginx/PostgreSQL bersama, versi Python) | Jarang; hanya port 80/443 yang dipakai |
| HTTPS | nginx + certbot | Caddy (otomatis, termasuk perpanjangan) |
| Backup | Otomatis (cron 01:30 + rclone opsional) | **Manual / perlu diatur** (perintah di bawah) |
| Melihat log dan masalah | `journalctl -u amiga-web` (familiar untuk admin Linux) | `docker compose logs app` (perlu paham Docker) |
| Pemakaian RAM | Paling hemat (cocok VPS 1–2 GB) | ±200–300 MB lebih banyak (cocok VPS ≥ 2 GB) |
| Data | Folder `storage/` dan PostgreSQL di OS | Docker volume (`storage`, `db-data`); perlu hati-hati saat `docker compose down -v` (menghapus data) |
| Cocok bila | Tim IT klien terbiasa Linux biasa, VPS kecil, ingin backup otomatis | Tim IT klien sudah memakai Docker, server bersama dengan aplikasi lain, atau OS bukan Ubuntu/Debian |

**Rekomendasi:** pakai **skrip** sebagai jalur utama (paling sedikit prasyarat, backup otomatis, sudah diuji jalan penuh). Pakai **Docker** bila klien sudah standar Docker atau OS-nya bukan Ubuntu/Debian.

## Langkah Docker

### 1. Pasang Docker

Ikuti panduan resmi untuk OS server: https://docs.docker.com/engine/install/ . Cek: `docker compose version`.

### 2. Ambil kode dan isi konfigurasi

```bash
sudo git clone https://github.com/halvrenvaire/AMIGA-ADMIN-ROBOT-TIM11-.git /opt/amiga
cd /opt/amiga

# Variabel Compose: password database dan alamat situs
cp .env.docker.example .env
sed -i "s|^DB_PASSWORD=.*|DB_PASSWORD=$(openssl rand -hex 24)|" .env
nano .env        # SITE_ADDRESS=amiga.namaklien.co.id (domain, HTTPS otomatis) atau :80 (tanpa domain)

# Konfigurasi aplikasi
cp backend/.env.example backend/.env
nano backend/.env
```

Di `backend/.env`, isi minimal:

| Variabel | Isi |
| --- | --- |
| `JWT_SECRET` | `openssl rand -base64 48` |
| `SEED_DEFAULT_PASSWORD` | password akun awal |
| `OPENAI_API_KEY` | kunci dari [panduan_kunci_openai.md](panduan_kunci_openai.md) |
| `CORS_ORIGINS`, `FRONTEND_URL` | `https://amiga.namaklien.co.id` (atau `http://IP-SERVER`) |
| `TELEGRAM_BOT_TOKEN` | bila bot dipakai |

`DATABASE_URL` dan `BOT_API_BASE_URL` **tidak perlu diisi**: Compose mengisinya sendiri. Daftar lengkap variabel: [vps_deployment_guide.md](vps_deployment_guide.md) bagian 5.

### 3. Jalankan

```bash
docker compose up -d --build                       # tanpa bot Telegram
docker compose --profile telegram up -d --build    # dengan bot Telegram
docker compose ps                                  # semua "running"/"healthy"
curl -s http://127.0.0.1/api/health                # atau https://domain/api/health
```

Saat menyala, container `app` menjalankan migrasi database dan `seed.py` (aman diulang), lalu membangun indeks SOP.

### 4. Update

```bash
cd /opt/amiga && git pull
docker compose up -d --build        # tambahkan --profile telegram bila bot dipakai
docker image prune -f               # hapus image lama
```

### 5. Backup dan restore

Jadwalkan perintah ini di cron server (mis. `crontab -e`, setiap 01:30), lalu salin folder backup ke luar server:

```bash
mkdir -p /var/backups/amiga && cd /opt/amiga
docker compose exec -T db pg_dump -U amiga -Fc amiga_robot_admin > /var/backups/amiga/db-$(date +%Y%m%d).dump
docker compose run --rm --no-deps -v /var/backups/amiga:/backup --entrypoint tar app \
  -czf /backup/storage-$(date +%Y%m%d).tar.gz -C /app storage
find /var/backups/amiga -type f -mtime +14 -delete
```

Restore:

```bash
docker compose stop app bot
docker compose exec -T db pg_restore -U amiga -d amiga_robot_admin --clean --if-exists < /var/backups/amiga/db-YYYYMMDD.dump
docker compose run --rm --no-deps -v /var/backups/amiga:/backup --entrypoint tar app \
  -xzf /backup/storage-YYYYMMDD.tar.gz -C /app
docker compose up -d
```

### 6. Perintah sehari-hari

| Tujuan | Perintah |
| --- | --- |
| Log aplikasi / bot | `docker compose logs -f app` / `docker compose logs -f bot` |
| Restart setelah ubah `backend/.env` | `docker compose up -d` |
| Masuk ke database | `docker compose exec db psql -U amiga amiga_robot_admin` |
| Hentikan (data tetap) | `docker compose down` |
| **Hapus semua termasuk data** | `docker compose down -v` (hati-hati) |

## Isi berkas Docker

| Berkas | Isi |
| --- | --- |
| `Dockerfile` | Build frontend (Node 22) lalu image Python 3.12 berisi backend + `frontend/dist` + `docs/` (sumber Asisten). Berjalan sebagai user non-root |
| `docker/entrypoint.sh` | `alembic upgrade head` + `seed.py` sebelum aplikasi menyala (dilewati untuk bot) |
| `docker-compose.yml` | Layanan `db` (PostgreSQL 16), `app` (port 3000 internal), `bot` (profil `telegram`), `caddy` (port 80/443) |
| `docker/Caddyfile` | HTTPS otomatis untuk `SITE_ADDRESS`, batas unggah 210 MB, timeout 180 detik |
| `.env.docker.example` | Contoh `.env` Compose (`DB_PASSWORD`, `SITE_ADDRESS`) |

Bila jaringan klien memblokir OpenAI atau perlu proxy, tambahkan `HTTPS_PROXY` dan `NO_PROXY=127.0.0.1,localhost,db,app` ke `backend/.env` ([vps_deployment_guide.md](vps_deployment_guide.md) bagian 7).
