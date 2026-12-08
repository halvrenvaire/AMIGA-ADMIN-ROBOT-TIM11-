# Panduan Deploy AMIGA Robot Admin ke Amazon EC2

Panduan ini menjelaskan cara memasang **AMIGA Robot Admin** (dashboard web, API, database, dan bot Telegram) di satu server **Amazon EC2 dengan Amazon Linux 2023**, dari server kosong sampai bisa dibuka di browser.

Terakhir diperbarui: 6 Desember 2026 (sesuai kode sampai Tahap 22, commit `64aa261`).

> **Sejak Tahap 25 (8 Des 2026) ini jalur alternatif.** Cara utama untuk server klien adalah VPS tanpa AWS dengan AI OpenAI: [vps_deployment_guide.md](vps_deployment_guide.md). Server EC2 tetap didukung dengan `AI_PROVIDER=bedrock` di `backend/.env` (ditulis otomatis oleh `scripts/deploy_ec2.sh`). Tanpa baris itu aplikasi memakai OpenAI dan menolak menyala karena nama model Nova/Titan tidak cocok.

---

## Daftar Isi

0. [Apa yang berubah dari panduan lama](#0-apa-yang-berubah-dari-panduan-lama)
1. [Gambaran arsitektur](#1-gambaran-arsitektur)
2. [Persiapan di AWS Console](#2-persiapan-di-aws-console)
3. [Menyiapkan server](#3-menyiapkan-server)
4. [Mengambil kode](#4-mengambil-kode)
5. [Database PostgreSQL](#5-database-postgresql)
6. [Mengisi `backend/.env`](#6-mengisi-backendenv)
7. [Backend: dependensi, migrasi, data awal](#7-backend-dependensi-migrasi-data-awal)
8. [Frontend: build](#8-frontend-build)
9. [Menjalankan aplikasi sebagai layanan systemd](#9-menjalankan-aplikasi-sebagai-layanan-systemd)
10. [Nginx di port 80](#10-nginx-di-port-80)
11. [Cek hasil deploy](#11-cek-hasil-deploy)
12. [Update setelah ada kode baru](#12-update-setelah-ada-kode-baru)
13. [Bot Telegram](#13-bot-telegram)
14. [Opsional: HTTPS dengan domain, dan penyimpanan S3](#14-opsional-https-dengan-domain-dan-penyimpanan-s3)
15. [Backup](#15-backup)
16. [Troubleshooting](#16-troubleshooting)
17. [Lembar contek](#17-lembar-contek)

---

## 0. Apa yang berubah dari panduan lama

| Di panduan lama | Kenyataan sekarang |
| --- | --- |
| Langkah utama: `bash scripts/deploy_ec2.sh` setelah `git clone`. | Skrip sempat dikeluarkan dari repo (`.gitignore`, commit `3fc70ea`), sehingga tidak ikut `git clone`. Sekarang **dikembalikan ke repo** dan diperbarui. Cara cepat tetap `bash scripts/deploy_ec2.sh`; bagian 3 sampai 10 menjelaskan langkah yang sama secara manual. |
| Aplikasi dan bot dijalankan dengan `nohup ... &` dan file `~/app.pid`. | Proses `nohup` **mati saat server restart** dan tidak hidup lagi sendiri. Skrip dan panduan sekarang memakai **systemd** (`amiga-web`, `amiga-bot`) supaya otomatis menyala setelah reboot dan restart sendiri bila crash. |
| Batas unggahan nginx `110m`. | Voucher Reimburse sekarang boleh sampai **20 bukti × 10 MB** dalam satu unggahan (`MAX_REIMBURSE_FILES=20`). Batas nginx dinaikkan ke `210m`. |
| Kendala 1 dan 2 (layar hitam `crypto.randomUUID`, patch dengan `sed`/Python). | Sudah diperbaiki di kode (`frontend/src/components/Assistant.tsx` memakai `genUUID()` dengan cadangan untuk HTTP). Tidak perlu patch lagi. |
| Env yang dibahas hanya DB, JWT, AWS, Telegram. | Ada pengaturan baru: `AI_EXTRACTION_ENABLED` (matikan AI bila akses AWS dicabut), `AI_MAX_SCAN_PAGES`, `MAX_INVOICES_PER_VOUCHER`, `AI_SPLIT_*`, `BOT_API_BASE_URL`, `FRONTEND_URL`. |
| Tidak ada catatan soal `VITE_API_URL`. | Frontend memanggil `import.meta.env.VITE_API_URL ?? "/api"`. Di EC2 **jangan** set `VITE_API_URL` saat build, supaya frontend memanggil `/api` di server yang sama. |
| Tidak ada backup. | Ditambah cara backup database dan folder `storage/`. |

Yang **tetap sama**: Amazon Linux 2023, PostgreSQL 15 lokal di `127.0.0.1`, satu proses `uvicorn app.serve:app` di `127.0.0.1:3000` yang menyajikan dashboard dan API (`/api`), nginx di port 80, Bedrock lewat **IAM role** (tanpa access key), Node 22 untuk build frontend.

---

## 1. Gambaran arsitektur

```
              Browser pengguna
                     │  http://IP-PUBLIK  (port 80)
                     ▼
            ┌──────────────────┐
            │      nginx       │  gzip, batas unggah 210 MB, timeout 180 dtk
            └────────┬─────────┘
                     │ proxy ke 127.0.0.1:3000
                     ▼
     ┌──────────────────────────────────┐
     │ systemd: amiga-web               │
     │ uvicorn app.serve:app            │
     │  ├─ /api/*  → FastAPI (app.main) │
     │  └─ lainnya → frontend/dist      │
     └───────┬──────────────┬───────────┘
             │              │
             ▼              ▼
   PostgreSQL 15      Amazon Bedrock (IAM role server)
   127.0.0.1:5432     Nova Lite (baca invoice, asisten) + Titan Embed (indeks SOP)
             ▲
             │ (lewat API di 127.0.0.1:3000/api)
   ┌─────────┴──────────┐
   │ systemd: amiga-bot │  long polling keluar ke api.telegram.org
   └────────────────────┘

   File unggahan & voucher PDF: folder storage/ (atau S3 bila STORAGE_BACKEND=s3)
```

- Hanya **port 80** (dan 443 bila memakai HTTPS) yang dibuka ke internet. Port 3000 dan 5432 hanya bisa diakses dari dalam server.
- Bot Telegram tidak butuh port masuk karena memakai long polling.
- Saat menyala, API membangun indeks SOP dari folder `docs/` memakai Bedrock. Bila Bedrock gagal, aplikasi tetap jalan dan `/api/health` melaporkan `degraded`.

---

## 2. Persiapan di AWS Console

### A. Instance

| Item | Rekomendasi |
| --- | --- |
| AMI | Amazon Linux 2023 (x86_64 atau arm64 sama-sama bisa) |
| Tipe | Minimal `t3.small` (2 GB RAM). `t3.micro`/`t2.micro` (1 GB) masih bisa, tetapi wajib swap dan build frontend akan lambat. |
| Disk | Minimal 20 GB gp3 |
| Akses terminal | **Session Manager** (tanpa key pair), atau SSH dengan key pair |

Bila memakai launch template dari mentor, ikuti aturannya (misalnya tag `Owner` diisi username AWS persis). Tunggu status **Running** dan **2/2 checks passed**, lalu catat **Public IPv4**.

> IP publik berubah setiap kali instance di-*stop* lalu di-*start*. Bila butuh alamat tetap, pasang **Elastic IP**.

### B. Security Group (inbound)

| Type | Port | Source | Keterangan |
| --- | --- | --- | --- |
| HTTP | 80 | `0.0.0.0/0` | Wajib |
| HTTPS | 443 | `0.0.0.0/0` | Hanya bila memasang domain + sertifikat (bagian 14) |
| SSH | 22 | IP Anda saja (`x.x.x.x/32`) | Hanya bila tidak memakai Session Manager |

Jangan buka port 3000 atau 5432.

### C. IAM role untuk server

Server memanggil Bedrock memakai **IAM role (instance profile)**, bukan access key. **Jangan pernah** mengisi `AWS_ACCESS_KEY`, `AWS_SECRET_ACCESS_KEY`, atau `AWS_ACCESS_KEY_ID` di `.env` server.

Role yang terpasang di instance butuh:

- `AmazonSSMManagedInstanceCore` (bila memakai Session Manager).
- Izin Bedrock, contoh policy minimal:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream"],
      "Resource": [
        "arn:aws:bedrock:*::foundation-model/amazon.nova-lite-v1:0",
        "arn:aws:bedrock:*::foundation-model/amazon.titan-embed-text-v2:0",
        "arn:aws:bedrock:*:*:inference-profile/us.amazon.nova-lite-v1:0"
      ]
    }
  ]
}
```

- Bila memakai S3 untuk file (bagian 14), tambahkan `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject` untuk bucket tersebut.

Pastikan juga **model access** untuk *Amazon Nova Lite* dan *Titan Text Embeddings V2* sudah aktif di Bedrock Console region `us-east-1`.

Bila akses Bedrock belum ada atau dicabut, aplikasi tetap bisa dipakai dengan `AI_EXTRACTION_ENABLED=false` (lihat bagian 6): setiap unggahan menjadi draf yang diisi PIC secara manual, dan Asisten AI tidak berfungsi.

---

## Cara cepat: satu skrip

Setelah bagian 2 beres, cukup jalankan:

```bash
sudo su - ec2-user
cloud-init status --wait
git clone https://github.com/halvrenvaire/AMIGA-ADMIN-ROBOT-TIM11-.git
cd AMIGA-ADMIN-ROBOT-TIM11-
bash scripts/deploy_ec2.sh            # port 80 lewat nginx
# atau tanpa nginx: PORT=3000 bash scripts/deploy_ec2.sh
```

Skrip `scripts/deploy_ec2.sh` mengerjakan bagian 3 sampai 11 secara otomatis dan aman dijalankan ulang. Di akhir, skrip menampilkan alamat aplikasi dan perintah untuk melihat password akun dummy (password tidak dicetak langsung supaya tidak tersimpan di log sesi). Bila skrip berhenti di satu langkah, baca pesan errornya lalu lihat bagian yang sesuai di bawah atau di [Troubleshooting](#16-troubleshooting).

Bagian 3 sampai 10 berikut adalah langkah yang sama secara manual, berguna untuk memahami isinya atau memperbaiki satu bagian saja.

---

## 3. Menyiapkan server

Buka terminal (EC2 Console → instance → **Connect** → **Session Manager**). Anda masuk sebagai `ssm-user`; pindah ke `ec2-user`:

```bash
sudo su - ec2-user
cloud-init status --wait
```

Semua perintah di bawah dijalankan sebagai `ec2-user`, **bukan root**.

### Swap 2 GB

Mencegah `pip install` dan `npm run build` berhenti dengan pesan `Killed` karena RAM habis:

```bash
if [ ! -f /swapfile ]; then
  sudo dd if=/dev/zero of=/swapfile bs=1M count=2048 status=progress
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
fi
sudo swapon /swapfile 2>/dev/null || true
grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h
```

### Paket sistem

```bash
sudo dnf install -y git nginx postgresql15-server postgresql15 python3.12 python3.12-pip
python3.12 --version
```

> Bila `python3.12` tidak tersedia, pakai `python3.11 python3.11-pip` dan ganti `python3.12` dengan `python3.11` di langkah berikutnya. `requirements.txt` sudah menyesuaikan versi `numpy` untuk Python 3.11.

### Node.js 22 (hanya untuk build frontend)

```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
export NVM_DIR="$HOME/.nvm"; . "$NVM_DIR/nvm.sh"
nvm install 22
node --version   # v22.x
```

Vite 8 butuh Node 20.19+ atau 22.12+, jadi jangan memakai Node 18.

---

## 4. Mengambil kode

```bash
cd ~
git clone https://github.com/halvrenvaire/AMIGA-ADMIN-ROBOT-TIM11-.git
cd AMIGA-ADMIN-ROBOT-TIM11-
git log --oneline -1
```

Repo privat: saat diminta, isi username GitHub dan **Personal Access Token** (fine-grained, read-only untuk repo ini), bukan password akun. Jangan simpan token di file mana pun di repo.

Semua path di panduan ini memakai `~/AMIGA-ADMIN-ROBOT-TIM11-`.

---

## 5. Database PostgreSQL

### Inisialisasi dan ganti autentikasi ke password

Bawaan Amazon Linux memakai `ident`, sehingga aplikasi tidak bisa login dengan password. Ubah ke `scram-sha-256`:

```bash
sudo postgresql-setup --initdb
sudo sed -i -E 's/^(host\s.*\s)(ident|trust)\s*$/\1scram-sha-256/' /var/lib/pgsql/data/pg_hba.conf
sudo systemctl enable --now postgresql
sudo systemctl restart postgresql
```

PostgreSQL bawaan hanya mendengar di `localhost`, jadi port 5432 tidak terbuka ke luar.

### Buat user dan database

Buat password acak, lalu simpan untuk langkah berikutnya:

```bash
DB_PASS="$(python3.12 -c 'import secrets; print(secrets.token_urlsafe(24))')"
cd /tmp   # menghindari peringatan "could not change directory" dari user postgres
sudo -u postgres psql -v ON_ERROR_STOP=1 <<SQL
CREATE ROLE amiga LOGIN PASSWORD '$DB_PASS';
CREATE DATABASE amiga_robot_admin OWNER amiga;
SQL
cd ~/AMIGA-ADMIN-ROBOT-TIM11-
```

---

## 6. Mengisi `backend/.env`

`backend/.env` berisi rahasia, **tidak pernah di-commit**, dan **dibuat langsung di server** (jangan menyalin `.env` dari laptop, karena isinya berbeda: user DB, alamat, dan kunci rahasia).

Masih di terminal yang sama (variabel `$DB_PASS` dari langkah 5), jalankan:

```bash
cd ~/AMIGA-ADMIN-ROBOT-TIM11-/backend
rand() { python3.12 -c "import secrets; print(secrets.token_urlsafe($1))"; }
TOKEN="$(curl -s -X PUT http://169.254.169.254/latest/api/token -H 'X-aws-ec2-metadata-token-ttl-seconds: 60')"
PUBLIC_IP="$(curl -s -H "X-aws-ec2-metadata-token: $TOKEN" http://169.254.169.254/latest/meta-data/public-ipv4)"

umask 077
cat > .env <<EOF
# Dibuat di server. Jangan commit file ini.
DATABASE_URL=postgresql+psycopg://amiga:${DB_PASS}@127.0.0.1:5432/amiga_robot_admin
JWT_SECRET=$(rand 48)
JWT_EXPIRE_MINUTES=480
SEED_DEFAULT_PASSWORD=$(rand 12)
REINDEX_API_KEY=$(rand 24)

# File unggahan: folder storage/ di server
STORAGE_BACKEND=local
LOCAL_STORAGE_DIR=../storage

# AWS: kredensial dari IAM role server. JANGAN isi access key di sini.
AWS_REGION=us-east-1
AWS_BUCKET=
LLM_MODEL=us.amazon.nova-lite-v1:0
LLM_REGION=us-east-1
EMBED_MODEL=amazon.titan-embed-text-v2:0
EMBED_REGION=us-east-1

# false = AI tidak membaca invoice; setiap unggahan jadi draf yang diisi PIC manual
AI_EXTRACTION_ENABLED=true
AI_MAX_SCAN_PAGES=40
MAX_INVOICES_PER_VOUCHER=30

# Dashboard dan API satu alamat, jadi CORS cukup alamat server sendiri
CORS_ORIGINS=http://${PUBLIC_IP}
FRONTEND_URL=http://${PUBLIC_IP}

# Bot Telegram (opsional, lihat bagian 13)
TELEGRAM_BOT_TOKEN=
TELEGRAM_BOT_USERNAME=amiga_ro_bot
BOT_API_BASE_URL=http://127.0.0.1:3000/api
EOF
chmod 600 .env
echo "Alamat aplikasi: http://${PUBLIC_IP}"
```

Catatan:

- Server **menolak menyala** bila `JWT_SECRET` kosong atau kurang dari 32 karakter.
- Daftar lengkap pengaturan beserta nilai bawaan ada di `backend/app/config.py` dan `backend/.env.example`.
- Bila nanti memakai domain, ganti `CORS_ORIGINS` dan `FRONTEND_URL` dengan `https://domain-anda`.

---

## 7. Backend: dependensi, migrasi, data awal

```bash
cd ~/AMIGA-ADMIN-ROBOT-TIM11-/backend
python3.12 -m venv .venv
.venv/bin/pip install --upgrade pip
.venv/bin/pip install -r requirements.txt

# Buat semua tabel (migrasi Alembic)
.venv/bin/alembic upgrade head
.venv/bin/alembic current

# Data awal: 2 klien dan akun dummy per peran (aman dijalankan ulang)
.venv/bin/python seed.py
```

Akun dummy (`pic.alpha@amiga.test`, `reviewer1@amiga.test`, `lead@amiga.test`, `admin@amiga.test`, dll.) memakai password dari `SEED_DEFAULT_PASSWORD`:

```bash
grep SEED_DEFAULT_PASSWORD .env
```

### Cek akses Bedrock (opsional, disarankan)

```bash
.venv/bin/python - <<'PY'
from app.config import settings
from app.services.bedrock_client import BedrockClient
b = BedrockClient()
assert len(b.embed("tes")) == settings.embed_dimension
print(b.generate("Jawab satu kata.", [{"role": "user", "content": "halo"}], max_tokens=5))
print("Bedrock OK:", settings.llm_model, settings.embed_model)
PY
```

Bila gagal dengan `AccessDeniedException`, periksa IAM role dan model access (bagian 2C). Aplikasi tetap bisa dijalankan; set `AI_EXTRACTION_ENABLED=false` bila AI memang belum bisa dipakai.

---

## 8. Frontend: build

```bash
cd ~/AMIGA-ADMIN-ROBOT-TIM11-/frontend
export NVM_DIR="$HOME/.nvm"; . "$NVM_DIR/nvm.sh"; nvm use 22
unset VITE_API_URL   # wajib kosong: frontend harus memanggil /api di server yang sama
npm ci --no-audit --no-fund
NODE_OPTIONS=--max-old-space-size=1536 npm run build
ls dist/index.html
```

Frontend tidak berjalan sebagai server Node. Hasil build di `frontend/dist` disajikan oleh backend (`app.serve`).

---

## 9. Menjalankan aplikasi sebagai layanan systemd

Bila sebelumnya aplikasi pernah dijalankan dengan `nohup` (cara lama), matikan dulu supaya port 3000 kosong:

```bash
kill $(cat ~/app.pid 2>/dev/null) 2>/dev/null; pkill -f "uvicorn app.serve:app"
kill $(cat ~/bot.pid 2>/dev/null) 2>/dev/null; pkill -f "bot.telegram_bot"
rm -f ~/app.pid ~/bot.pid
```

### Layanan web (dashboard + API)

```bash
sudo tee /etc/systemd/system/amiga-web.service >/dev/null <<'EOF'
[Unit]
Description=AMIGA Robot Admin (dashboard + API)
After=network-online.target postgresql.service
Wants=network-online.target
Requires=postgresql.service

[Service]
User=ec2-user
WorkingDirectory=/home/ec2-user/AMIGA-ADMIN-ROBOT-TIM11-/backend
ExecStart=/home/ec2-user/AMIGA-ADMIN-ROBOT-TIM11-/backend/.venv/bin/uvicorn app.serve:app --host 127.0.0.1 --port 3000 --proxy-headers --forwarded-allow-ips 127.0.0.1
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now amiga-web
sudo systemctl status amiga-web --no-pager
```

`--proxy-headers --forwarded-allow-ips 127.0.0.1` membuat aplikasi membaca IP asli pengunjung dari nginx, supaya batas percobaan login tetap per pengunjung.

### Layanan bot Telegram

Dibuat sekarang, tetapi baru dinyalakan setelah token diisi (bagian 13):

```bash
sudo tee /etc/systemd/system/amiga-bot.service >/dev/null <<'EOF'
[Unit]
Description=AMIGA Robot Admin - bot Telegram
After=amiga-web.service
Requires=amiga-web.service

[Service]
User=ec2-user
WorkingDirectory=/home/ec2-user/AMIGA-ADMIN-ROBOT-TIM11-/backend
ExecStart=/home/ec2-user/AMIGA-ADMIN-ROBOT-TIM11-/backend/.venv/bin/python -m bot.telegram_bot
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload
```

---

## 10. Nginx di port 80

```bash
[ -f /etc/nginx/nginx.conf.asli ] || sudo cp /etc/nginx/nginx.conf /etc/nginx/nginx.conf.asli
sudo tee /etc/nginx/nginx.conf >/dev/null <<'EOF'
user nginx;
worker_processes auto;
error_log /var/log/nginx/error.log notice;
pid /run/nginx.pid;
events { worker_connections 1024; }

http {
    include /etc/nginx/mime.types;
    default_type application/octet-stream;
    access_log /var/log/nginx/access.log;
    sendfile on;
    server_tokens off;

    gzip on;
    gzip_vary on;
    gzip_proxied any;
    gzip_comp_level 6;
    gzip_min_length 1024;
    gzip_types text/plain text/css application/json application/javascript text/javascript text/xml application/xml image/svg+xml;

    server {
        listen 80 default_server;
        server_name _;

        # Reimburse: sampai 20 bukti x 10 MB dalam satu unggahan
        client_max_body_size 210m;

        proxy_buffering on;
        proxy_buffer_size 128k;
        proxy_buffers 8 128k;
        proxy_busy_buffers_size 256k;

        location / {
            proxy_pass http://127.0.0.1:3000;
            proxy_http_version 1.1;
            proxy_set_header Host $host;
            proxy_set_header X-Forwarded-For $remote_addr;
            proxy_set_header X-Forwarded-Proto $scheme;
            # Pembacaan AI dan Asisten bisa butuh puluhan detik
            proxy_read_timeout 180s;
            proxy_send_timeout 180s;
        }
    }
}
EOF

sudo nginx -t && sudo systemctl enable --now nginx && sudo systemctl restart nginx
```

`X-Forwarded-For` sengaja diisi ulang dengan `$remote_addr` (bukan ditambahkan), supaya pengunjung tidak bisa memalsukan IP-nya.

---

## 11. Cek hasil deploy

Di server:

```bash
curl -s http://127.0.0.1:3000/api/health; echo
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1/
```

Hasil yang diharapkan: health berisi `"database":"ok"` (dan `"status":"ok"` bila Bedrock berhasil membangun indeks SOP), dan halaman utama `200`.

Di laptop, buka **`http://IP-PUBLIK`** (pastikan `http://`, bukan `https://`). Dokumentasi API ada di `http://IP-PUBLIK/api/docs`.

Login dengan salah satu akun dummy dan password dari `grep SEED_DEFAULT_PASSWORD ~/AMIGA-ADMIN-ROBOT-TIM11-/backend/.env`.

> **Keamanan:** server ini terbuka ke internet. Gunakan data dummy saja, jangan bagikan password di grup, dan ganti password akun dummy bila server dipakai lebih lama.

---

## 12. Update setelah ada kode baru

Cara paling mudah:

```bash
cd ~/AMIGA-ADMIN-ROBOT-TIM11-
git pull --ff-only
bash scripts/deploy_ec2.sh
```

Atau, bila server dipasang secara manual, simpan skrip update berikut sebagai `~/update-amiga.sh` sekali saja:

```bash
cat > ~/update-amiga.sh <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
cd ~/AMIGA-ADMIN-ROBOT-TIM11-
git pull --ff-only

cd backend
.venv/bin/pip install -q -r requirements.txt
.venv/bin/alembic upgrade head

cd ../frontend
export NVM_DIR="$HOME/.nvm"; . "$NVM_DIR/nvm.sh"; nvm use 22 >/dev/null
unset VITE_API_URL
npm ci --no-audit --no-fund --loglevel=error
NODE_OPTIONS=--max-old-space-size=1536 npm run build

sudo systemctl restart amiga-web
if systemctl is-enabled --quiet amiga-bot 2>/dev/null; then sudo systemctl restart amiga-bot; fi
sleep 3
curl -s http://127.0.0.1:3000/api/health; echo
EOF
chmod +x ~/update-amiga.sh
```

Setiap ada perubahan di GitHub:

```bash
~/update-amiga.sh
```

Lalu di browser tekan **Ctrl+F5** (Windows) atau **Cmd+Shift+R** (Mac) supaya aset lama tidak dipakai.

Sebaiknya backup database dulu sebelum update yang membawa migrasi baru (bagian 15).

### Pindah dari cara lama (`nohup`)

Server yang dulu dipasang dengan versi lama skrip (proses `nohup`, file `~/app.pid` dan `~/bot.pid`) cukup di-update lalu menjalankan `bash scripts/deploy_ec2.sh` versi baru. Skrip akan menghentikan proses lama dan memasang layanan systemd sendiri.

---

## 13. Bot Telegram

1. **Matikan bot di laptop dulu.** Telegram hanya mengizinkan satu proses memakai token yang sama; bila dua berjalan, keduanya mendapat error `409 Conflict`.
2. Isi token dari @BotFather di server:

   ```bash
   nano ~/AMIGA-ADMIN-ROBOT-TIM11-/backend/.env
   ```

   ```ini
   TELEGRAM_BOT_TOKEN=<token dari BotFather>
   TELEGRAM_BOT_USERNAME=<username bot tanpa @>
   BOT_API_BASE_URL=http://127.0.0.1:3000/api
   FRONTEND_URL=http://IP-PUBLIK
   ```

   Token adalah rahasia: siapa pun yang memegangnya bisa mengendalikan bot. Jangan menaruhnya di repo, chat, atau dokumen.

3. Restart web (supaya API membaca token untuk fitur tautan akun), lalu nyalakan bot:

   ```bash
   sudo systemctl restart amiga-web
   sudo systemctl enable --now amiga-bot
   journalctl -u amiga-bot -f
   ```

   Log yang benar berisi `Bot @... berjalan. API AMIGA: http://127.0.0.1:3000/api`.

**Mematikan bot:**

```bash
sudo systemctl disable --now amiga-bot
sed -i 's|^TELEGRAM_BOT_TOKEN=.*|TELEGRAM_BOT_TOKEN=|' ~/AMIGA-ADMIN-ROBOT-TIM11-/backend/.env
sudo systemctl restart amiga-web
```

---

## 14. Opsional: HTTPS dengan domain, dan penyimpanan S3

### HTTPS

Dibutuhkan bila aplikasi dipakai sungguhan. Syarat: punya domain, record DNS `A` mengarah ke Elastic IP server, dan port 443 dibuka di Security Group.

```bash
sudo dnf install -y certbot python3-certbot-nginx
# Ganti "server_name _;" di /etc/nginx/nginx.conf menjadi "server_name domain-anda;" lalu:
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d domain-anda
```

Setelah itu ubah di `backend/.env`: `CORS_ORIGINS=https://domain-anda` dan `FRONTEND_URL=https://domain-anda`, lalu `sudo systemctl restart amiga-web amiga-bot`.

> Bila paket `python3-certbot-nginx` tidak tersedia di versi Amazon Linux Anda, pasang certbot lewat `pip` di virtualenv tersendiri sesuai petunjuk resmi certbot.

### Penyimpanan file di S3

Bawaan: file unggahan dan voucher PDF disimpan di `~/AMIGA-ADMIN-ROBOT-TIM11-/storage`, yang ikut hilang bila instance di-*terminate*. Untuk menyimpannya di S3:

1. Buat bucket privat (region sama, misalnya `us-east-1`) dan beri IAM role server izin `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject` untuk bucket itu.
2. Di `backend/.env`: `STORAGE_BACKEND=s3` dan `AWS_BUCKET=nama-bucket`, lalu `sudo systemctl restart amiga-web`.

File lama di folder `storage/` tidak otomatis dipindah ke S3.

---

## 15. Backup

Yang perlu dibackup: **database** dan **folder `storage/`** (bila memakai penyimpanan lokal). Jangan simpan backup di dalam repo (`backups/` sudah diabaikan git).

```bash
mkdir -p ~/backups
cd /tmp && sudo -u postgres pg_dump -Fc amiga_robot_admin > ~/backups/amiga-$(date +%F-%H%M).dump
tar czf ~/backups/storage-$(date +%F-%H%M).tgz -C ~/AMIGA-ADMIN-ROBOT-TIM11- storage
ls -lh ~/backups
```

Pulihkan database dari backup:

```bash
sudo systemctl stop amiga-bot amiga-web
cd /tmp && sudo -u postgres pg_restore --clean --if-exists -d amiga_robot_admin < ~/backups/amiga-YYYY-MM-DD-HHMM.dump
sudo systemctl start amiga-web amiga-bot
```

Sebelum *terminate* instance, unduh backup ke tempat lain (misalnya `aws s3 cp` ke bucket privat).

---

## 16. Troubleshooting

### Browser loading terus lalu `ERR_CONNECTION_TIMED_OUT`

- Security Group belum membuka port 80 (bagian 2B).
- Browser memaksa `https://` (Brave Shields, atau "Always use secure connections" di Chrome/Edge). Ketik lengkap `http://IP-PUBLIK`, coba jendela Incognito, atau matikan opsi itu untuk alamat ini. Solusi permanen: pasang HTTPS (bagian 14).
- IP publik berubah setelah instance di-stop/start. Cek IP terbaru di EC2 Console.

### `502 Bad Gateway`

Aplikasi di port 3000 tidak berjalan.

```bash
sudo systemctl status amiga-web --no-pager
journalctl -u amiga-web -n 80 --no-pager
```

Penyebab yang sering muncul di log:

- `JWT_SECRET di .env wajib diisi minimal 32 karakter` → isi `JWT_SECRET` (bagian 6).
- `password authentication failed for user ...` atau tautan `sqlalche.me/e/20/e3q8` → `DATABASE_URL` tidak cocok dengan user/password PostgreSQL. Biasanya karena `.env` disalin dari laptop (user `postgres`). Samakan dengan user `amiga` dan password yang dibuat di bagian 5, atau ganti password role: `cd /tmp && sudo -u postgres psql -c "ALTER ROLE amiga PASSWORD 'password-baru';"`.
- `address already in use` → masih ada proses lama dari cara `nohup`. Jalankan perintah "matikan proses lama" di bagian 9.

### `503 Frontend belum di-build`

Folder `frontend/dist` belum ada. Jalankan bagian 8, lalu `sudo systemctl restart amiga-web`.

### `413 Request Entity Too Large` saat unggah

Batas `client_max_body_size` di nginx terlalu kecil. Pastikan `210m` (bagian 10), lalu `sudo nginx -t && sudo systemctl reload nginx`.

### `/api/health` berstatus `degraded`

- `"database":"unreachable"` → PostgreSQL mati: `sudo systemctl status postgresql`.
- Database `ok` tapi indeks RAG belum ada → Bedrock gagal dipanggil saat startup (IAM role, model access, atau region). Lihat `journalctl -u amiga-web | grep -i bedrock`. Setelah izin diperbaiki, restart `amiga-web`.

### Pembacaan invoice AI gagal, semua unggahan jadi draf manual

Bedrock tidak bisa dipanggil. Jalankan cek Bedrock di bagian 7. Bila akses AWS memang dicabut, set `AI_EXTRACTION_ENABLED=false` supaya alurnya jelas manual, lalu restart `amiga-web`.

### `pip install` atau `npm run build` berhenti dengan `Killed`

RAM habis. Pastikan swap aktif (`free -h`, bagian 3), atau pakai instance minimal `t3.small`.

### Bot Telegram `409 Conflict: terminated by other getUpdates request`

Ada dua proses bot memakai token yang sama (biasanya bot di laptop masih jalan, atau proses `nohup` lama masih hidup). Matikan bot di laptop, jalankan `pkill -f bot.telegram_bot`, lalu `sudo systemctl restart amiga-bot`.

### Bot berjalan tapi gagal memanggil API

Cek `BOT_API_BASE_URL=http://127.0.0.1:3000/api` (dengan `/api` di akhir) di `backend/.env`, lalu `sudo systemctl restart amiga-bot`.

### Peringatan `could not change directory to "/home/ec2-user/...": Permission denied`

Tidak berbahaya. Muncul karena `sudo -u postgres` dijalankan dari folder home `ec2-user`. Jalankan dari `/tmp` (`cd /tmp`) untuk menghilangkannya.

### Halaman memakai tampilan lama setelah update

Tekan Ctrl+F5 / Cmd+Shift+R. Pastikan `npm run build` selesai tanpa error di `~/update-amiga.sh`.

---

## 17. Lembar contek

| Kebutuhan | Perintah |
| --- | --- |
| Status semua layanan | `systemctl status amiga-web amiga-bot nginx postgresql --no-pager` |
| Restart web (setelah ubah `.env` atau kode Python) | `sudo systemctl restart amiga-web` |
| Restart bot | `sudo systemctl restart amiga-bot` |
| Restart nginx | `sudo nginx -t && sudo systemctl restart nginx` |
| Update dari GitHub | `cd ~/AMIGA-ADMIN-ROBOT-TIM11- && git pull --ff-only && bash scripts/deploy_ec2.sh` |
| Build ulang frontend saja | `cd ~/AMIGA-ADMIN-ROBOT-TIM11-/frontend && . ~/.nvm/nvm.sh && nvm use 22 && NODE_OPTIONS=--max-old-space-size=1536 npm run build` |
| Migrasi database | `cd ~/AMIGA-ADMIN-ROBOT-TIM11-/backend && .venv/bin/alembic upgrade head && sudo systemctl restart amiga-web` |
| Versi migrasi saat ini | `cd ~/AMIGA-ADMIN-ROBOT-TIM11-/backend && .venv/bin/alembic current` |
| Log web | `journalctl -u amiga-web -f` |
| Log bot | `journalctl -u amiga-bot -f` |
| Log nginx | `sudo tail -f /var/log/nginx/error.log` |
| Health check | `curl -s http://127.0.0.1:3000/api/health` |
| Password akun dummy | `grep SEED_DEFAULT_PASSWORD ~/AMIGA-ADMIN-ROBOT-TIM11-/backend/.env` |
| Tambah akun/klien dummy yang hilang | `cd ~/AMIGA-ADMIN-ROBOT-TIM11-/backend && .venv/bin/python seed.py` |
| Backup database | `cd /tmp && sudo -u postgres pg_dump -Fc amiga_robot_admin > ~/backups/amiga-$(date +%F).dump` |
| Cek IP publik | `curl -s -H "X-aws-ec2-metadata-token: $(curl -s -X PUT http://169.254.169.254/latest/api/token -H 'X-aws-ec2-metadata-token-ttl-seconds: 60')" http://169.254.169.254/latest/meta-data/public-ipv4` |
