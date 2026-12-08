#!/usr/bin/env bash
# Deploy AMIGA Robot Admin ke EC2 (Amazon Linux 2023), AI lewat Amazon Bedrock. Panduan lengkap: docs/catatan-instalasi-untuk-amiga/07-alternatif-ec2-bedrock.md
# Server klien tanpa AWS (cara utama sejak Tahap 25): scripts/deploy_vps.sh
#
# Jalankan dari terminal Session Manager, sebagai ec2-user, di root repo hasil git clone:
#     bash scripts/deploy_ec2.sh            # web app di port 80 (nginx -> aplikasi di 127.0.0.1:3000)
#     PORT=3000 bash scripts/deploy_ec2.sh  # tanpa nginx: aplikasi langsung di 0.0.0.0:3000
# Update setelah ada kode baru:  git pull && bash scripts/deploy_ec2.sh
# Aman dijalankan ulang: langkah yang sudah selesai dilewati, isi backend/.env yang sudah ada dipertahankan.
#
# Yang dilakukan:
#   1. Swap 2 GB (server 1 GB RAM)          5. Backend: venv, pip install, migrasi, data dummy
#   2. Paket: git, Python, PostgreSQL 15     6. Cek akses Bedrock lewat IAM role server
#   3. PostgreSQL di 127.0.0.1               7. Frontend: Node 22, npm run build
#   4. backend/.env + database               8. Layanan systemd amiga-web (+ amiga-bot) dan nginx, lalu tes
#
# Aplikasi dan bot berjalan sebagai layanan systemd (amiga-web, amiga-bot): menyala lagi sendiri
# setelah server reboot dan restart sendiri bila crash. Log: journalctl -u amiga-web -f
set -euo pipefail

PORT="${PORT:-80}"
APP_PORT="${APP_PORT:-3000}"
case "$PORT" in ''|*[!0-9]*) printf 'PORT harus angka, mis. 80 atau 3000\n' >&2; exit 1 ;; esac
# Port di bawah 1024 hanya boleh dibuka root. Aplikasi TIDAK dijalankan sebagai root: nginx yang
# menerima pengunjung di port itu lalu meneruskan ke aplikasi di 127.0.0.1:$APP_PORT.
if [ "$PORT" -lt 1024 ]; then USE_NGINX=1; else USE_NGINX=0; APP_PORT="$PORT"; fi
if [ "$PORT" = 80 ]; then PUBLIC_SUFFIX=""; else PUBLIC_SUFFIX=":$PORT"; fi
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BACKEND="$ROOT/backend"
ENV_FILE="$BACKEND/.env"
DB_NAME="amiga_robot_admin"
DB_USER="amiga"
RUN_USER="$(id -un)"
# Reimburse: sampai 20 bukti x 10 MB dalam satu unggahan (MAX_REIMBURSE_FILES x MAX_UPLOAD_MB)
MAX_BODY="${MAX_BODY:-210m}"

step() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
ok() { printf '    \033[32m✓\033[0m %s\n' "$*"; }
warn() { printf '    \033[33m!\033[0m %s\n' "$*"; }
fail() { printf '\n\033[1;31m✗ %s\033[0m\n' "$*" >&2; exit 1; }
rand() { "$PY" -c "import secrets; print(secrets.token_urlsafe(${1:-24}))"; }
# Nilai terakhir KEY=... di .env (tanpa \r bila file pernah disunting di Windows)
env_get() { grep -E "^$1=" "$ENV_FILE" 2>/dev/null | tail -1 | cut -d= -f2- | tr -d '\r' || true; }
# Ganti atau tambah KEY=VALUE di .env. Lewat Python, bukan sed: nilai boleh berisi | & / \ tanpa merusak file.
env_set() {
  "$PY" - "$ENV_FILE" "$1" "$2" <<'PY'
import sys
path, key, value = sys.argv[1:4]
with open(path, encoding="utf-8") as f:
    lines = f.read().replace("\r\n", "\n").split("\n")
found = False
for i, line in enumerate(lines):
    if line.startswith(key + "="):
        lines[i] = f"{key}={value}"
        found = True
if not found:
    if lines and lines[-1] == "":
        lines.insert(len(lines) - 1, f"{key}={value}")
    else:
        lines.append(f"{key}={value}")
with open(path, "w", encoding="utf-8") as f:
    f.write("\n".join(lines))
PY
}
env_default() { if [ -z "$(env_get "$1")" ]; then env_set "$1" "$2"; fi; }

if [ "$RUN_USER" = "root" ]; then fail "Jangan jalankan sebagai root. Jalankan dulu: sudo su - ec2-user"; fi
if [ ! -w "$ROOT" ]; then fail "User $RUN_USER tidak bisa menulis ke $ROOT. Jalankan sebagai pemilik repo: sudo su - ec2-user"; fi
command -v dnf >/dev/null || fail "Skrip ini untuk server Amazon Linux 2023 (dnf)."
command -v systemctl >/dev/null || fail "systemd tidak ditemukan."
if grep -q $'\r' "$0"; then fail "Skrip ini berakhiran baris Windows (CRLF). Perbaiki: sed -i 's/\r\$//' scripts/deploy_ec2.sh"; fi
if command -v cloud-init >/dev/null; then cloud-init status --wait >/dev/null 2>&1 || true; fi

# --- 1. Swap -----------------------------------------------------------------
step "1/8 Swap 2 GB (supaya pip install dan npm run build tidak 'Killed')"
if [ "$(awk '/SwapTotal/ {print $2}' /proc/meminfo)" -lt 1000000 ]; then
  if [ ! -f /swapfile ]; then
    sudo dd if=/dev/zero of=/swapfile bs=1M count=2048 status=none
    sudo chmod 600 /swapfile
    sudo mkswap /swapfile >/dev/null
  fi
  sudo swapon /swapfile 2>/dev/null || true
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi
ok "Swap: $(free -h | awk '/Swap/ {print $2}')"

# --- 2. Paket ----------------------------------------------------------------
step "2/8 Paket: git, Python 3.12/3.11, PostgreSQL 15, nginx"
sudo dnf install -y -q git postgresql15-server postgresql15 >/dev/null
if [ "$USE_NGINX" = 1 ]; then sudo dnf install -y -q nginx >/dev/null; fi
if ! command -v python3.12 >/dev/null && ! command -v python3.11 >/dev/null; then
  sudo dnf install -y -q python3.12 python3.12-pip >/dev/null 2>&1 \
    || sudo dnf install -y -q python3.11 python3.11-pip >/dev/null
fi
PY="$(command -v python3.12 || command -v python3.11)" || fail "Python 3.11/3.12 tidak bisa dipasang."
ok "$($PY --version) di $(uname -m)"

# --- 3. PostgreSQL -----------------------------------------------------------
step "3/8 PostgreSQL (hanya 127.0.0.1, port 5432 tidak dibuka ke internet)"
if ! sudo test -f /var/lib/pgsql/data/PG_VERSION; then
  sudo postgresql-setup --initdb >/dev/null
fi
# Bawaan Amazon Linux memakai "ident" untuk 127.0.0.1, sehingga aplikasi tidak bisa login dengan password
HBA=/var/lib/pgsql/data/pg_hba.conf
NEED_RESTART=0
if sudo grep -qE '^host\s.*\s(ident|trust)\s*$' "$HBA"; then
  sudo sed -i -E 's/^(host\s.*\s)(ident|trust)\s*$/\1scram-sha-256/' "$HBA"
  NEED_RESTART=1
fi
sudo systemctl enable --now postgresql >/dev/null 2>&1
if [ "$NEED_RESTART" = 1 ]; then sudo systemctl restart postgresql; fi
ok "PostgreSQL $(cd /tmp && sudo -u postgres psql -tAc 'show server_version') berjalan"

# --- 4. backend/.env dan database ---------------------------------------------
step "4/8 Konfigurasi backend/.env (tanpa access key AWS: server memakai IAM role)"
if [ ! -s "$ENV_FILE" ]; then
  (
    umask 077
    cat > "$ENV_FILE" <<EOF
# Dibuat oleh scripts/deploy_ec2.sh. Jangan commit file ini.
DATABASE_URL=postgresql+psycopg://$DB_USER:$(rand 24)@127.0.0.1:5432/$DB_NAME
JWT_SECRET=$(rand 48)
SEED_DEFAULT_PASSWORD=$(rand 12)
REINDEX_API_KEY=$(rand 24)

# File unggahan: folder storage/ di server ("s3" + AWS_BUCKET untuk Amazon S3)
STORAGE_BACKEND=local
LOCAL_STORAGE_DIR=../storage

# AWS: kredensial dari IAM role server (JANGAN isi access key di sini). Server EC2 memakai Bedrock;
# penyedia bawaan aplikasi sejak Tahap 25 adalah OpenAI (lihat docs/catatan-instalasi-untuk-amiga/01-pasang-di-vps.md)
AI_PROVIDER=bedrock
AWS_REGION=us-east-1
AWS_BUCKET=
# Nova Lite (bisa membaca PDF/foto invoice). Nova Micro hanya teks, tidak bisa membaca invoice.
LLM_MODEL=us.amazon.nova-lite-v1:0
LLM_REGION=us-east-1
EMBED_MODEL=amazon.titan-embed-text-v2:0
EMBED_REGION=us-east-1
# false = AI tidak membaca invoice; setiap unggahan jadi draf yang diisi PIC manual (mis. akses AWS dicabut)
AI_EXTRACTION_ENABLED=true

# Bot Telegram (opsional): isi token lalu jalankan ulang skrip ini. Matikan dulu bot di laptop.
TELEGRAM_BOT_TOKEN=
TELEGRAM_BOT_USERNAME=amiga_ro_bot
EOF
  )
  ok "backend/.env dibuat dengan rahasia acak"
else
  # Ubah akhiran baris Windows (CRLF) bila .env pernah disunting di Windows
  sed -i 's/\r$//' "$ENV_FILE"
  ok "backend/.env sudah ada, dipakai ulang (yang kosong dilengkapi)"
fi

# Lengkapi nilai wajib yang kosong atau lemah
env_default DATABASE_URL "postgresql+psycopg://$DB_USER:$(rand 24)@127.0.0.1:5432/$DB_NAME"
CURRENT_JWT="$(env_get JWT_SECRET)"
case "$CURRENT_JWT" in dev-secret-ganti|ganti-dengan-string-acak-panjang) CURRENT_JWT="" ;; esac
if [ "${#CURRENT_JWT}" -lt 32 ]; then
  env_set JWT_SECRET "$(rand 48)"
  ok "JWT_SECRET diisi string acak (>= 32 karakter). Semua pengguna perlu login ulang."
fi
env_default SEED_DEFAULT_PASSWORD "$(rand 12)"
env_default REINDEX_API_KEY "$(rand 24)"
env_default STORAGE_BACKEND local
env_default LOCAL_STORAGE_DIR ../storage
env_default AI_PROVIDER bedrock
env_default AWS_REGION us-east-1
env_default LLM_MODEL us.amazon.nova-lite-v1:0
env_default LLM_REGION us-east-1
env_default EMBED_MODEL amazon.titan-embed-text-v2:0
env_default EMBED_REGION us-east-1
chmod 600 "$ENV_FILE"

for key in AWS_ACCESS_KEY AWS_SECRET_ACCESS_KEY AWS_ACCESS_KEY_ID AWS_SESSION_TOKEN AWS_PROFILE; do
  if [ -n "$(env_get "$key")" ]; then
    fail "$key terisi di backend/.env. Hapus nilainya: server harus memakai IAM role, bukan access key."
  fi
done
if [ "$(env_get STORAGE_BACKEND)" = s3 ] && [ -z "$(env_get AWS_BUCKET)" ]; then
  fail "STORAGE_BACKEND=s3 tetapi AWS_BUCKET kosong di backend/.env."
fi

# Alamat publik: dipakai untuk tautan di pesan bot dan CORS. IP berubah setiap server di-stop/start.
IMDS_TOKEN="$(curl -s -m 3 -X PUT http://169.254.169.254/latest/api/token -H 'X-aws-ec2-metadata-token-ttl-seconds: 60' || true)"
PUBLIC_IP="$(curl -s -m 3 -H "X-aws-ec2-metadata-token: $IMDS_TOKEN" http://169.254.169.254/latest/meta-data/public-ipv4 || true)"
if [[ "$PUBLIC_IP" =~ ^[0-9]+(\.[0-9]+){3}$ ]]; then
  PUBLIC_URL="http://$PUBLIC_IP$PUBLIC_SUFFIX"
  # Alamat domain (https://... atau nama host) yang diisi manual tidak ditimpa; hanya alamat http://IP yang diperbarui
  for key in FRONTEND_URL CORS_ORIGINS; do
    current="$(env_get "$key")"
    if [ -z "$current" ] || [[ "$current" =~ ^http://[0-9.]+(:[0-9]+)?$ ]] || [[ "$current" == *localhost* ]]; then
      env_set "$key" "$PUBLIC_URL"
    fi
  done
else
  PUBLIC_IP="IP-PUBLIK"
  PUBLIC_URL="http://IP-PUBLIK$PUBLIC_SUFFIX"
  warn "IP publik tidak terbaca dari metadata EC2; FRONTEND_URL dan CORS_ORIGINS tidak diubah."
fi
env_set BOT_API_BASE_URL "http://127.0.0.1:$APP_PORT/api"
ok "Alamat aplikasi: $PUBLIC_URL"

# User, password, dan nama database dibaca dari DATABASE_URL (termasuk karakter yang di-encode, mis. %40)
mapfile -t DB_PARTS < <("$PY" - "$(env_get DATABASE_URL)" <<'PY'
import sys
from urllib.parse import unquote, urlparse
u = urlparse(sys.argv[1])
print(unquote(u.username or ""))
print(unquote(u.password or ""))
print(u.path.lstrip("/"))
print(u.hostname or "")
PY
)
DB_USER="${DB_PARTS[0]:-}"; DB_PASS="${DB_PARTS[1]:-}"; DB_NAME="${DB_PARTS[2]:-}"; DB_HOST="${DB_PARTS[3]:-}"
[ -n "$DB_USER" ] && [ -n "$DB_PASS" ] && [ -n "$DB_NAME" ] \
  || fail "DATABASE_URL di backend/.env tidak lengkap (butuh user, password, dan nama database)."
[ "$DB_USER" != postgres ] || fail "DATABASE_URL memakai user 'postgres' (mungkin .env disalin dari laptop). Ganti ke user aplikasi, mis. amiga, atau hapus baris DATABASE_URL lalu jalankan ulang."
case "$DB_HOST" in
  127.0.0.1|localhost|::1)
    (cd /tmp && sudo -u postgres psql -q -v ON_ERROR_STOP=1 -v u="$DB_USER" -v p="$DB_PASS" -v d="$DB_NAME" <<'SQL'
SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', :'u', :'p')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'u') \gexec
SELECT format('ALTER ROLE %I LOGIN PASSWORD %L', :'u', :'p') \gexec
SELECT format('CREATE DATABASE %I OWNER %I', :'d', :'u')
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'d') \gexec
SELECT format('GRANT ALL PRIVILEGES ON DATABASE %I TO %I', :'d', :'u') \gexec
SQL
    )
    ok "Database $DB_NAME dan user $DB_USER siap"
    ;;
  *) warn "DATABASE_URL menunjuk ke $DB_HOST (bukan PostgreSQL lokal): pembuatan user dan database dilewati." ;;
esac

# --- 5. Backend --------------------------------------------------------------
step "5/8 Backend: dependensi, migrasi database, data dummy"
cd "$BACKEND"
[ -x .venv/bin/python ] || "$PY" -m venv .venv
.venv/bin/pip install -q --upgrade pip
.venv/bin/pip install -q -r requirements.txt
LOG="$(mktemp)"
# Output lengkap ditampilkan bila gagal (versi lama memotongnya dengan tail -1 sehingga error tidak terbaca)
if ! .venv/bin/alembic upgrade head >"$LOG" 2>&1; then
  cat "$LOG"; rm -f "$LOG"
  fail "Migrasi database gagal. Periksa DATABASE_URL di backend/.env dan pesan di atas."
fi
ok "Migrasi: $(.venv/bin/alembic current 2>/dev/null | tail -1)"
if ! .venv/bin/python seed.py >"$LOG" 2>&1; then
  cat "$LOG"; rm -f "$LOG"
  fail "seed.py gagal. Lihat pesan di atas."
fi
ok "$(head -1 "$LOG")"
rm -f "$LOG"

# --- 6. Bedrock --------------------------------------------------------------
step "6/8 Cek akses Amazon Bedrock lewat IAM role server"
if [ "$(env_get AI_EXTRACTION_ENABLED)" = false ]; then
  warn "AI_EXTRACTION_ENABLED=false: pembacaan invoice oleh AI dimatikan, cek Bedrock tetap dijalankan untuk Asisten."
fi
if .venv/bin/python - <<'PY'
from app.config import settings
from app.services.bedrock_client import BedrockClient
b = BedrockClient()
assert len(b.embed("tes")) == settings.embed_dimension
assert b.generate("Jawab satu kata.", [{"role": "user", "content": "halo"}], max_tokens=5)
print(f"    LLM {settings.llm_model} di {settings.llm_region}, embedding {settings.embed_model} di {settings.embed_region}")
PY
then ok "Bedrock bisa dipanggil"
else warn "Bedrock GAGAL dipanggil. Aplikasi tetap jalan tanpa AI. Cek IAM role dan model access (docs/catatan-instalasi-untuk-amiga/07-alternatif-ec2-bedrock.md bagian 2C), atau set AI_EXTRACTION_ENABLED=false."
fi

# --- 7. Frontend -------------------------------------------------------------
step "7/8 Frontend: Node 22 dan npm run build"
export NVM_DIR="$HOME/.nvm"
if [ ! -s "$NVM_DIR/nvm.sh" ]; then
  curl -fsSL -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash >/dev/null
fi
# shellcheck disable=SC1091
set +u; . "$NVM_DIR/nvm.sh"; nvm install 22 >/dev/null 2>&1; nvm use 22 >/dev/null; set -u
cd "$ROOT/frontend"
# Wajib kosong: frontend harus memanggil /api di server yang sama, bukan alamat backend lain
unset VITE_API_URL
npm ci --no-audit --no-fund --loglevel=error
NODE_OPTIONS=--max-old-space-size=1536 npm run build >/dev/null
[ -f dist/index.html ] || fail "Build frontend tidak menghasilkan frontend/dist/index.html"
ok "Frontend di-build ke frontend/dist (Node $(node --version))"

# --- 8. Layanan --------------------------------------------------------------
if [ "$USE_NGINX" = 1 ]; then
  step "8/8 Layanan amiga-web di 127.0.0.1:$APP_PORT, dibuka lewat nginx di port $PORT"
  # Di belakang nginx semua pengunjung terlihat dari 127.0.0.1: baca IP asli dari X-Forwarded-For,
  # supaya batas percobaan login tetap per pengunjung (bukan satu IP untuk semua orang)
  UVICORN_ARGS="--host 127.0.0.1 --port $APP_PORT --proxy-headers --forwarded-allow-ips 127.0.0.1"
else
  step "8/8 Layanan amiga-web di 0.0.0.0:$APP_PORT (tanpa nginx)"
  UVICORN_ARGS="--host 0.0.0.0 --port $APP_PORT"
fi

# Hentikan proses lama dari versi skrip sebelumnya (nohup + ~/app.pid, ~/bot.pid) supaya port tidak bentrok
for pidfile in ~/app.pid ~/bot.pid; do
  if [ -f "$pidfile" ]; then kill "$(cat "$pidfile")" 2>/dev/null || true; rm -f "$pidfile"; fi
done
if ! systemctl is-active --quiet amiga-web; then pkill -f "uvicorn app.serve:app" 2>/dev/null || true; fi
if ! systemctl is-active --quiet amiga-bot; then pkill -f "bot.telegram_bot" 2>/dev/null || true; fi

sudo tee /etc/systemd/system/amiga-web.service >/dev/null <<EOF
# Dibuat oleh scripts/deploy_ec2.sh
[Unit]
Description=AMIGA Robot Admin (dashboard + API)
After=network-online.target postgresql.service
Wants=network-online.target

[Service]
User=$RUN_USER
WorkingDirectory=$BACKEND
ExecStart=$BACKEND/.venv/bin/uvicorn app.serve:app $UVICORN_ARGS
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

sudo tee /etc/systemd/system/amiga-bot.service >/dev/null <<EOF
# Dibuat oleh scripts/deploy_ec2.sh
[Unit]
Description=AMIGA Robot Admin - bot Telegram
After=amiga-web.service
Wants=amiga-web.service

[Service]
User=$RUN_USER
WorkingDirectory=$BACKEND
ExecStart=$BACKEND/.venv/bin/python -m bot.telegram_bot
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable amiga-web >/dev/null 2>&1
sudo systemctl restart amiga-web

for _ in $(seq 1 90); do
  curl -s -o /dev/null "http://127.0.0.1:$APP_PORT/api/health" && break
  sleep 1
done
CODE="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$APP_PORT/" || true)"
[ "$CODE" = 200 ] || fail "Aplikasi tidak merespons (HTTP $CODE). Lihat log: journalctl -u amiga-web -n 50 --no-pager"
ok "amiga-web berjalan (127.0.0.1:$APP_PORT → 200 OK, otomatis menyala setelah reboot)"

if [ "$USE_NGINX" = 1 ]; then
  [ -f /etc/nginx/nginx.conf.asli ] || sudo cp /etc/nginx/nginx.conf /etc/nginx/nginx.conf.asli
  # nginx.conf ditulis utuh: bawaan Amazon Linux sudah punya server default di port 80 (halaman sambutan)
  sudo tee /etc/nginx/nginx.conf >/dev/null <<NGINX
# Dibuat oleh scripts/deploy_ec2.sh (aslinya: /etc/nginx/nginx.conf.asli)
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
        listen $PORT default_server;
        server_name _;
        # Reimburse: sampai 20 bukti x 10 MB dalam satu unggahan
        client_max_body_size $MAX_BODY;

        # Buffer RAM cukup besar agar respons tidak ditulis ke file sementara di disk
        proxy_buffering on;
        proxy_buffer_size 128k;
        proxy_buffers 8 128k;
        proxy_busy_buffers_size 256k;

        location / {
            proxy_pass http://127.0.0.1:$APP_PORT;
            proxy_http_version 1.1;
            proxy_set_header Host \$host;
            # Diisi ulang (bukan ditambah) supaya pengunjung tidak bisa memalsukan IP
            proxy_set_header X-Forwarded-For \$remote_addr;
            proxy_set_header X-Forwarded-Proto \$scheme;
            # Pembacaan AI dan Asisten bisa butuh puluhan detik
            proxy_read_timeout 180s;
            proxy_send_timeout 180s;
        }
    }
}
NGINX
  if command -v getenforce >/dev/null && [ "$(getenforce)" = "Enforcing" ]; then
    sudo setsebool -P httpd_can_network_connect 1   # izinkan nginx meneruskan ke aplikasi
  fi
  sudo nginx -t -q || fail "Konfigurasi nginx tidak valid: sudo nginx -t"
  sudo systemctl enable nginx >/dev/null 2>&1
  sudo systemctl restart nginx
  CODE="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/" || true)"
  [ "$CODE" = 200 ] || fail "nginx di port $PORT tidak meneruskan ke aplikasi (HTTP $CODE). Lihat: sudo tail /var/log/nginx/error.log"
  ok "nginx: port $PORT → aplikasi (200 OK)"
fi
ok "Health: $(curl -s "http://127.0.0.1:$APP_PORT/api/health" || true)"

if [ -n "$(env_get TELEGRAM_BOT_TOKEN)" ]; then
  sudo systemctl enable amiga-bot >/dev/null 2>&1
  sudo systemctl restart amiga-bot
  ok "Bot Telegram berjalan (log: journalctl -u amiga-bot -f). Pastikan bot TIDAK sedang berjalan di laptop lain."
elif systemctl is-enabled --quiet amiga-bot 2>/dev/null || systemctl is-active --quiet amiga-bot; then
  sudo systemctl disable --now amiga-bot >/dev/null 2>&1 || true
  ok "TELEGRAM_BOT_TOKEN kosong: bot Telegram dimatikan"
fi

cat <<EOF

$(printf '\033[1;32m')Deploy selesai.$(printf '\033[0m')
  Buka di browser laptop : $PUBLIC_URL   (http, bukan https)
  Dokumentasi API        : $PUBLIC_URL/api/docs
  Login akun dummy       : pic.alpha@amiga.test, reviewer1@amiga.test, lead@amiga.test, admin@amiga.test, ...
  Password akun dummy    : grep SEED_DEFAULT_PASSWORD $ENV_FILE   (jangan dibagikan di grup)
  Log aplikasi           : journalctl -u amiga-web -f
  Restart aplikasi       : sudo systemctl restart amiga-web
  Update setelah git pull: bash scripts/deploy_ec2.sh
EOF
