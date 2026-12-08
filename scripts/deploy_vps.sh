#!/usr/bin/env bash
# Deploy AMIGA Robot Admin ke VPS milik klien (Ubuntu 22.04 / 24.04, Debian 12). Tanpa layanan AWS.
# Panduan lengkap: docs/catatan-instalasi-untuk-amiga/01-pasang-di-vps.md
# Alternatif berbasis Docker: docker compose up -d --build (docs/catatan-instalasi-untuk-amiga/05-docker.md).
#
# Jalankan sebagai root (atau dengan sudo) dari root repo hasil git clone:
#     sudo bash scripts/deploy_vps.sh
# Dengan domain + HTTPS (Let's Encrypt) dan kunci OpenAI sekaligus:
#     sudo DOMAIN=amiga.klien.co.id LETSENCRYPT_EMAIL=it@klien.co.id OPENAI_API_KEY=sk-... bash scripts/deploy_vps.sh
# Update setelah ada kode baru:
#     sudo -u amiga git pull && sudo bash scripts/deploy_vps.sh
# Aman dijalankan ulang: langkah yang sudah selesai dilewati, isi backend/.env yang sudah ada dipertahankan.
#
# Variabel opsional (semua punya bawaan):
#   APP_USER=amiga            user Linux tanpa hak root yang menjalankan aplikasi
#   DOMAIN=                   nama domain yang sudah diarahkan (A record) ke IP VPS; kosong = akses lewat IP
#   LETSENCRYPT_EMAIL=        diisi bersama DOMAIN untuk sertifikat HTTPS otomatis
#   PUBLIC_URL=               alamat publik bila tanpa domain, mis. http://203.0.113.10 (bawaan: IP pertama server)
#   OPENAI_API_KEY=           kunci OpenAI; bila kosong dan terminal interaktif, skrip menanyakannya
#   APP_PORT=3000             port aplikasi di 127.0.0.1 (nginx meneruskan ke sini)
#   ENABLE_UFW=0              1 = nyalakan firewall ufw (buka SSH, 80, 443 saja)
#   BACKUP=1                  0 = jangan pasang backup harian (pg_dump + folder storage)
#   BACKUP_DIR=/var/backups/amiga, BACKUP_KEEP_DAYS=14
#   BACKUP_REMOTE=            remote rclone untuk salinan backup di luar VPS, mis. gdrive:amiga-backup
#                             (siapkan sekali: sudo -u amiga rclone config; lihat docs/catatan-instalasi-untuk-amiga/01-pasang-di-vps.md)
#   HTTPS_PROXY=              proxy kantor bila VPS tidak boleh langsung ke internet (dipakai juga oleh aplikasi)
#   MAX_BODY=210m             batas ukuran unggahan nginx (20 bukti x 10 MB)
#
# Yang dilakukan:
#   1. Swap 2 GB bila RAM < 2 GB           6. Backend: venv, pip install, migrasi, data awal
#   2. Paket + cek koneksi ke OpenAI        7. Cek akses AI (OpenAI / penyedia lain)
#   3. User aplikasi + PostgreSQL lokal     8. Frontend: Node 22, npm run build
#   4. backend/.env (rahasia acak)          9. systemd amiga-web (+ amiga-bot), nginx, HTTPS
#   5. Database dan user database          10. Firewall (opsional) dan backup harian, lalu tes
set -euo pipefail

APP_USER="${APP_USER:-amiga}"
APP_PORT="${APP_PORT:-3000}"
DOMAIN="${DOMAIN:-}"
LETSENCRYPT_EMAIL="${LETSENCRYPT_EMAIL:-}"
PUBLIC_URL="${PUBLIC_URL:-}"
PUBLIC_URL_FROM_USER="$PUBLIC_URL"
ENABLE_UFW="${ENABLE_UFW:-0}"
BACKUP="${BACKUP:-1}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/amiga}"
BACKUP_KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
BACKUP_REMOTE="${BACKUP_REMOTE:-}"
HTTPS_PROXY="${HTTPS_PROXY:-${https_proxy:-}}"
MAX_BODY="${MAX_BODY:-210m}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BACKEND="$ROOT/backend"
ENV_FILE="$BACKEND/.env"
DEFAULT_DB_NAME="amiga_robot_admin"
DEFAULT_DB_USER="amiga"
export DEBIAN_FRONTEND=noninteractive

step() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
ok() { printf '    \033[32m✓\033[0m %s\n' "$*"; }
warn() { printf '    \033[33m!\033[0m %s\n' "$*"; }
fail() { printf '\n\033[1;31m✗ %s\033[0m\n' "$*" >&2; exit 1; }
# Variabel proxy ikut diteruskan (sudo membuangnya), supaya pip/npm tetap jalan di jaringan kantor ber-proxy
as_app() { sudo -u "$APP_USER" -H --preserve-env=HTTPS_PROXY,HTTP_PROXY,NO_PROXY,https_proxy,http_proxy,no_proxy "$@"; }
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

# --- 0. Pemeriksaan awal -------------------------------------------------------
[ "$(id -u)" = 0 ] || fail "Jalankan dengan sudo: sudo bash scripts/deploy_vps.sh (aplikasi tetap berjalan sebagai user $APP_USER, bukan root)."
command -v apt-get >/dev/null || fail "Skrip ini untuk Ubuntu/Debian (apt). Untuk Amazon Linux pakai scripts/deploy_ec2.sh."
command -v systemctl >/dev/null || fail "systemd tidak ditemukan."
if grep -q $'\r' "$0"; then fail "Skrip ini berakhiran baris Windows (CRLF). Perbaiki: sed -i 's/\r\$//' scripts/deploy_vps.sh"; fi
# shellcheck disable=SC1091
. /etc/os-release
case "${ID:-}" in
  ubuntu|debian) ok "OS: ${PRETTY_NAME:-$ID}" ;;
  *) warn "OS ${PRETTY_NAME:-tidak dikenal} belum diuji; dilanjutkan seperti Debian." ;;
esac
case "$APP_PORT" in ''|*[!0-9]*) fail "APP_PORT harus angka, mis. 3000" ;; esac
if [ -n "$LETSENCRYPT_EMAIL" ] && [ -z "$DOMAIN" ]; then fail "LETSENCRYPT_EMAIL diisi tanpa DOMAIN. HTTPS otomatis butuh nama domain."; fi

# --- 1. Swap -----------------------------------------------------------------
step "1/10 Swap (supaya pip install dan npm run build tidak 'Killed' di VPS kecil)"
MEM_KB="$(awk '/MemTotal/ {print $2}' /proc/meminfo)"
if [ "$MEM_KB" -lt 2000000 ] && [ "$(awk '/SwapTotal/ {print $2}' /proc/meminfo)" -lt 1000000 ]; then
  if [ ! -f /swapfile ]; then
    fallocate -l 2G /swapfile 2>/dev/null || dd if=/dev/zero of=/swapfile bs=1M count=2048 status=none
    chmod 600 /swapfile
    mkswap /swapfile >/dev/null
  fi
  swapon /swapfile 2>/dev/null || true
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
ok "RAM $(free -h | awk '/Mem/ {print $2}'), swap $(free -h | awk '/Swap/ {print $2}')"

# --- 2. Paket ----------------------------------------------------------------
step "2/10 Paket: git, Python 3.11+, PostgreSQL, nginx"
apt-get update -qq
apt-get install -y -qq git curl ca-certificates gnupg postgresql postgresql-contrib nginx \
  python3 python3-venv >/dev/null
# Butuh Python >= 3.11 (Ubuntu 24.04 = 3.12, Debian 12 = 3.11). Ubuntu 22.04 bawaan 3.10: pasang 3.12 dari PPA deadsnakes.
PY=""
for cand in python3.13 python3.12 python3.11 python3; do
  if command -v "$cand" >/dev/null && "$cand" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)'; then
    PY="$(command -v "$cand")"; break
  fi
done
if [ -z "$PY" ]; then
  [ "${ID:-}" = ubuntu ] || fail "Python 3.11+ tidak tersedia. Pasang Python 3.11 atau lebih baru, lalu jalankan ulang."
  apt-get install -y -qq software-properties-common >/dev/null
  add-apt-repository -y ppa:deadsnakes/ppa >/dev/null
  apt-get update -qq
  apt-get install -y -qq python3.12 python3.12-venv >/dev/null
  PY="$(command -v python3.12)"
fi
# Paket venv yang sesuai versi Python (Debian/Ubuntu memisahkannya per versi)
PYV="$("$PY" -c 'import sys; print(f"{sys.version_info[0]}.{sys.version_info[1]}")')"
apt-get install -y -qq "python${PYV}-venv" >/dev/null 2>&1 || true
if [ -n "$DOMAIN" ] && [ -n "$LETSENCRYPT_EMAIL" ]; then apt-get install -y -qq certbot python3-certbot-nginx >/dev/null; fi
ok "$("$PY" --version) di $(uname -m)"

# Cek koneksi keluar ke API OpenAI sebelum lanjut: banyak jaringan kantor memblokirnya
# (docs/catatan-instalasi-untuk-amiga/01-pasang-di-vps.md bagian "Bila OpenAI diblokir")
OPENAI_HOST="api.openai.com"
if [ -s "$ENV_FILE" ] && grep -qE '^OPENAI_BASE_URL=.+' "$ENV_FILE"; then
  OPENAI_HOST="$(grep -E '^OPENAI_BASE_URL=' "$ENV_FILE" | tail -1 | cut -d= -f2- | sed -E 's#^[a-z]+://##; s#[/:].*$##')"
fi
CODE="$(curl -s -m 15 -o /dev/null -w '%{http_code}' ${HTTPS_PROXY:+--proxy "$HTTPS_PROXY"} "https://$OPENAI_HOST/v1/models" || true)"
case "$CODE" in
  200|401|403|404) ok "Koneksi keluar ke $OPENAI_HOST:443 terbuka (HTTP $CODE)" ;;
  *) warn "TIDAK bisa menghubungi https://$OPENAI_HOST (HTTP ${CODE:-000}). AI tidak akan jalan sampai port 443 keluar ke host itu dibuka, atau isi HTTPS_PROXY / OPENAI_BASE_URL. Deploy tetap dilanjutkan." ;;
esac

# --- 3. User aplikasi dan PostgreSQL ------------------------------------------
step "3/10 User aplikasi '$APP_USER' dan PostgreSQL (hanya 127.0.0.1)"
if ! id "$APP_USER" >/dev/null 2>&1; then
  useradd --create-home --shell /bin/bash "$APP_USER"
  ok "User $APP_USER dibuat"
fi
chown -R "$APP_USER:$APP_USER" "$ROOT"
# git menolak repo milik user lain; izinkan root membaca status repo ini
git config --system --add safe.directory "$ROOT" 2>/dev/null || true
systemctl enable --now postgresql >/dev/null 2>&1
ok "PostgreSQL $(cd /tmp && sudo -u postgres psql -tAc 'show server_version' | awk '{print $1}') berjalan"

# --- 4. backend/.env -----------------------------------------------------------
step "4/10 Konfigurasi backend/.env"
if [ ! -s "$ENV_FILE" ]; then
  (
    umask 077
    cat > "$ENV_FILE" <<EOF
# Dibuat oleh scripts/deploy_vps.sh. Jangan commit file ini. Daftar lengkap: docs/catatan-instalasi-untuk-amiga/01-pasang-di-vps.md bagian 5.
DATABASE_URL=postgresql+psycopg://$DEFAULT_DB_USER:$(rand 24)@127.0.0.1:5432/$DEFAULT_DB_NAME
JWT_SECRET=$(rand 48)
JWT_EXPIRE_MINUTES=480
SEED_DEFAULT_PASSWORD=$(rand 12)
REINDEX_API_KEY=$(rand 24)

# File unggahan dan voucher PDF: folder storage/ di VPS (ikut dibackup harian)
STORAGE_BACKEND=local
LOCAL_STORAGE_DIR=../storage

# AI: penyedia "openai" (bawaan) atau "bedrock". Model bisa diganti tanpa ubah kode: docs/catatan-instalasi-untuk-amiga/04-ganti-model-ai.md
AI_PROVIDER=openai
OPENAI_API_KEY=
# Kosong = api.openai.com. Isi untuk gateway/endpoint kompatibel OpenAI (mis. Azure OpenAI, proxy kantor)
OPENAI_BASE_URL=
# Kosong = bawaan aplikasi (gpt-6-luna, text-embedding-3-small)
LLM_MODEL=
EXTRACTION_MODEL_ID=
EMBED_MODEL=
AI_FALLBACK_MODEL=
OPENAI_REASONING_EFFORT=none
# Estimasi biaya di Dasbor (USD per 1.000 token). Kosong = harga publik model
AI_PRICE_INPUT_PER_1K_USD=
AI_PRICE_OUTPUT_PER_1K_USD=
# false = AI tidak membaca invoice; setiap unggahan jadi draf yang diisi PIC manual
AI_EXTRACTION_ENABLED=true

# Bot Telegram (opsional): isi token lalu jalankan ulang skrip ini. Matikan dulu bot di server lama.
TELEGRAM_BOT_TOKEN=
TELEGRAM_BOT_USERNAME=amiga_ro_bot
EOF
  )
  ok "backend/.env dibuat dengan rahasia acak"
else
  sed -i 's/\r$//' "$ENV_FILE"
  ok "backend/.env sudah ada, dipakai ulang (yang kosong dilengkapi)"
fi

env_default DATABASE_URL "postgresql+psycopg://$DEFAULT_DB_USER:$(rand 24)@127.0.0.1:5432/$DEFAULT_DB_NAME"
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
env_default AI_PROVIDER openai

if [ "$(env_get AI_PROVIDER)" = openai ]; then
  case "$(env_get LLM_MODEL)$(env_get EXTRACTION_MODEL_ID)$(env_get EMBED_MODEL)" in
    *amazon.*|*nova*|*titan*) fail "AI_PROVIDER=openai tetapi LLM_MODEL/EXTRACTION_MODEL_ID/EMBED_MODEL masih nama model Bedrock (mungkin .env disalin dari EC2). Ganti ke model OpenAI, mis. LLM_MODEL=gpt-6-luna dan EMBED_MODEL=text-embedding-3-small." ;;
  esac
  if [ -n "${OPENAI_API_KEY:-}" ]; then
    env_set OPENAI_API_KEY "$OPENAI_API_KEY"
  elif [ -z "$(env_get OPENAI_API_KEY)" ] && [ -t 0 ]; then
    read -r -s -p "    Kunci OpenAI (sk-..., Enter untuk lewati): " KEY_INPUT; echo
    if [ -n "$KEY_INPUT" ]; then env_set OPENAI_API_KEY "$KEY_INPUT"; fi
    unset KEY_INPUT
  fi
  [ -n "$(env_get OPENAI_API_KEY)" ] || warn "OPENAI_API_KEY kosong: aplikasi jalan tanpa AI (unggahan jadi draf manual, Asisten tidak menjawab)."
fi
if [ "$(env_get STORAGE_BACKEND)" = s3 ] && [ -z "$(env_get AWS_BUCKET)" ]; then
  fail "STORAGE_BACKEND=s3 tetapi AWS_BUCKET kosong. Di VPS pakai STORAGE_BACKEND=local."
fi

# Alamat publik: dipakai untuk tautan di pesan bot dan CORS
HTTPS=0
if [ -n "$DOMAIN" ]; then
  if [ -n "$LETSENCRYPT_EMAIL" ]; then HTTPS=1; PUBLIC_URL="https://$DOMAIN"; else PUBLIC_URL="http://$DOMAIN"; fi
elif [ -z "$PUBLIC_URL" ]; then
  # Tanpa layanan luar: IP pertama di server. Di VPS ber-NAT ini bisa IP privat; isi PUBLIC_URL secara manual.
  PUBLIC_URL="http://$(hostname -I | awk '{print $1}')"
  warn "Alamat publik ditebak $PUBLIC_URL. Bila salah, jalankan ulang dengan PUBLIC_URL=http://IP-PUBLIK."
fi
PUBLIC_URL="${PUBLIC_URL%/}"
for key in FRONTEND_URL CORS_ORIGINS; do
  current="$(env_get "$key")"
  # Alamat domain yang diisi manual tidak ditimpa, kecuali skrip dijalankan dengan DOMAIN/PUBLIC_URL baru
  if [ -z "$current" ] || [[ "$current" == *localhost* ]] || [[ "$current" =~ ^http://[0-9.]+(:[0-9]+)?$ ]] \
     || [ -n "$DOMAIN" ] || [ -n "$PUBLIC_URL_FROM_USER" ]; then
    env_set "$key" "$PUBLIC_URL"
  fi
done
env_set BOT_API_BASE_URL "http://127.0.0.1:$APP_PORT/api"
chown "$APP_USER:$APP_USER" "$ENV_FILE"
chmod 600 "$ENV_FILE"
ok "Alamat aplikasi: $PUBLIC_URL"

# --- 5. Database ---------------------------------------------------------------
step "5/10 Database dan user database"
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
[ "$DB_USER" != postgres ] || fail "DATABASE_URL memakai user 'postgres'. Ganti ke user aplikasi, mis. amiga."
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

# --- 6. Backend ----------------------------------------------------------------
step "6/10 Backend: dependensi, migrasi database, data awal"
cd "$BACKEND"
[ -x .venv/bin/python ] || as_app "$PY" -m venv .venv
as_app .venv/bin/pip install -q --upgrade pip
as_app .venv/bin/pip install -q -r requirements.txt
LOG="$(mktemp)"
if ! as_app .venv/bin/alembic upgrade head >"$LOG" 2>&1; then
  cat "$LOG"; rm -f "$LOG"
  fail "Migrasi database gagal. Periksa DATABASE_URL di backend/.env dan pesan di atas."
fi
ok "Migrasi: $(as_app .venv/bin/alembic current 2>/dev/null | tail -1)"
if ! as_app .venv/bin/python seed.py >"$LOG" 2>&1; then
  cat "$LOG"; rm -f "$LOG"
  fail "seed.py gagal. Lihat pesan di atas."
fi
ok "$(head -1 "$LOG")"
rm -f "$LOG"

# --- 7. Cek AI -----------------------------------------------------------------
step "7/10 Cek akses AI ($(env_get AI_PROVIDER), model $(env_get LLM_MODEL | grep . || echo bawaan))"
if [ "$(env_get AI_EXTRACTION_ENABLED)" = false ]; then
  warn "AI_EXTRACTION_ENABLED=false: pembacaan invoice oleh AI dimatikan; cek tetap dijalankan untuk Asisten."
fi
if as_app .venv/bin/python - <<'PY'
from app.config import settings
import sys
from app.services.ai_client import AIError, make_ai_client
try:
    c = make_ai_client()
    assert len(c.embed("tes")) > 0
    assert c.generate("Jawab satu kata.", [{"role": "user", "content": "halo"}], max_tokens=16)
except AIError as e:
    print(f"    {e}")
    sys.exit(1)
print(f"    {settings.ai_provider}: LLM {settings.llm_model}, baca invoice {settings.reader_model}, embedding {settings.embed_model}")
PY
then ok "AI bisa dipanggil"
else warn "AI GAGAL dipanggil (pesan di atas). Aplikasi tetap jalan tanpa AI. Cek OPENAI_API_KEY, billing akun OpenAI, dan koneksi keluar ke api.openai.com:443 (docs/catatan-instalasi-untuk-amiga/01-pasang-di-vps.md bagian 10)."
fi

# --- 8. Frontend -----------------------------------------------------------------
step "8/10 Frontend: Node 22 dan npm run build"
# nvm dipasang di home user aplikasi (bukan sistem), sama seperti deploy_ec2.sh
as_app bash -c '
  set -euo pipefail
  export NVM_DIR="$HOME/.nvm"
  if [ ! -s "$NVM_DIR/nvm.sh" ]; then curl -fsSL -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash >/dev/null; fi
  set +u; . "$NVM_DIR/nvm.sh"; nvm install 22 >/dev/null 2>&1; nvm use 22 >/dev/null; set -u
  cd "'"$ROOT"'/frontend"
  unset VITE_API_URL   # wajib kosong: dashboard memanggil /api di server yang sama
  npm ci --no-audit --no-fund --loglevel=error
  NODE_OPTIONS=--max-old-space-size=1536 npm run build >/dev/null
'
[ -f "$ROOT/frontend/dist/index.html" ] || fail "Build frontend tidak menghasilkan frontend/dist/index.html"
ok "Frontend di-build ke frontend/dist"

# --- 9. Layanan, nginx, HTTPS ----------------------------------------------------
step "9/10 Layanan amiga-web di 127.0.0.1:$APP_PORT, nginx di port 80${DOMAIN:+, domain $DOMAIN}"
UVICORN_ARGS="--host 127.0.0.1 --port $APP_PORT --proxy-headers --forwarded-allow-ips 127.0.0.1"
# Proxy kantor (opsional): SDK OpenAI dan bot Telegram membaca HTTPS_PROXY dari lingkungan
PROXY_ENV=""
if [ -n "$HTTPS_PROXY" ]; then
  PROXY_ENV="Environment=HTTPS_PROXY=$HTTPS_PROXY
Environment=NO_PROXY=127.0.0.1,localhost"
fi
cat > /etc/systemd/system/amiga-web.service <<EOF
# Dibuat oleh scripts/deploy_vps.sh
[Unit]
Description=AMIGA Robot Admin (dashboard + API)
After=network-online.target postgresql.service
Wants=network-online.target

[Service]
User=$APP_USER
WorkingDirectory=$BACKEND
ExecStart=$BACKEND/.venv/bin/uvicorn app.serve:app $UVICORN_ARGS
Restart=always
RestartSec=5
$PROXY_ENV
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full

[Install]
WantedBy=multi-user.target
EOF
cat > /etc/systemd/system/amiga-bot.service <<EOF
# Dibuat oleh scripts/deploy_vps.sh
[Unit]
Description=AMIGA Robot Admin - bot Telegram
After=amiga-web.service
Wants=amiga-web.service

[Service]
User=$APP_USER
WorkingDirectory=$BACKEND
ExecStart=$BACKEND/.venv/bin/python -m bot.telegram_bot
Restart=always
RestartSec=10
$PROXY_ENV
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable amiga-web >/dev/null 2>&1
systemctl restart amiga-web
for _ in $(seq 1 90); do
  curl -s -o /dev/null "http://127.0.0.1:$APP_PORT/api/health" && break
  sleep 1
done
CODE="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$APP_PORT/" || true)"
[ "$CODE" = 200 ] || fail "Aplikasi tidak merespons (HTTP $CODE). Lihat log: journalctl -u amiga-web -n 50 --no-pager"
ok "amiga-web berjalan (otomatis menyala setelah reboot)"

SERVER_NAME="${DOMAIN:-_}"
# IPv6 hanya bila server mendukungnya (sebagian VPS mematikan IPv6; nginx gagal menyala bila tetap ditulis)
LISTEN_V6=""
if [ -s /proc/net/if_inet6 ]; then LISTEN_V6="listen [::]:80 default_server;"; fi
cat > /etc/nginx/sites-available/amiga <<NGINX
# Dibuat oleh scripts/deploy_vps.sh. certbot menambahkan blok HTTPS di file ini.
server {
    listen 80 default_server;
    $LISTEN_V6
    server_name $SERVER_NAME;
    server_tokens off;
    # Reimburse: sampai 20 bukti x 10 MB dalam satu unggahan
    client_max_body_size $MAX_BODY;

    gzip on;
    gzip_vary on;
    gzip_proxied any;
    gzip_types text/plain text/css application/json application/javascript text/javascript application/xml image/svg+xml;

    proxy_buffer_size 128k;
    proxy_buffers 8 128k;
    proxy_busy_buffers_size 256k;

    location / {
        proxy_pass http://127.0.0.1:$APP_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        # Diisi ulang (bukan ditambah) supaya pengunjung tidak bisa memalsukan IP (batas percobaan login)
        proxy_set_header X-Forwarded-For \$remote_addr;
        proxy_set_header X-Forwarded-Proto \$scheme;
        # Pembacaan AI dan Asisten bisa butuh puluhan detik
        proxy_read_timeout 180s;
        proxy_send_timeout 180s;
    }
}
NGINX
ln -sf /etc/nginx/sites-available/amiga /etc/nginx/sites-enabled/amiga
rm -f /etc/nginx/sites-enabled/default
nginx -t -q || fail "Konfigurasi nginx tidak valid: sudo nginx -t"
systemctl enable nginx >/dev/null 2>&1
if systemctl is-active --quiet nginx; then systemctl reload nginx; else systemctl restart nginx; fi
CODE="$(curl -s -o /dev/null -w '%{http_code}' -H "Host: ${DOMAIN:-localhost}" http://127.0.0.1/ || true)"
[ "$CODE" = 200 ] || [ "$CODE" = 301 ] || fail "nginx tidak meneruskan ke aplikasi (HTTP $CODE). Lihat: sudo tail /var/log/nginx/error.log"
ok "nginx: port 80 → aplikasi"

if [ "$HTTPS" = 1 ]; then
  if certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos -m "$LETSENCRYPT_EMAIL" --redirect >/dev/null 2>&1; then
    ok "HTTPS aktif untuk $DOMAIN (perpanjangan otomatis oleh certbot.timer)"
  else
    warn "certbot gagal. Pastikan A record $DOMAIN sudah mengarah ke IP VPS dan port 80 terbuka, lalu jalankan ulang skrip."
  fi
fi

if [ -n "$(env_get TELEGRAM_BOT_TOKEN)" ]; then
  systemctl enable amiga-bot >/dev/null 2>&1
  systemctl restart amiga-bot
  ok "Bot Telegram berjalan. Pastikan bot dengan token yang sama TIDAK berjalan di server lama."
elif systemctl is-enabled --quiet amiga-bot 2>/dev/null || systemctl is-active --quiet amiga-bot; then
  systemctl disable --now amiga-bot >/dev/null 2>&1 || true
  ok "TELEGRAM_BOT_TOKEN kosong: bot Telegram dimatikan"
fi

# --- 10. Firewall dan backup ------------------------------------------------------
step "10/10 Firewall dan backup harian"
if [ "$ENABLE_UFW" = 1 ]; then
  apt-get install -y -qq ufw >/dev/null
  ufw allow OpenSSH >/dev/null
  ufw allow 'Nginx Full' >/dev/null
  ufw --force enable >/dev/null
  ok "ufw aktif: hanya SSH, 80, dan 443 yang terbuka (PostgreSQL dan port $APP_PORT tertutup dari luar)"
else
  warn "Firewall tidak diubah (ENABLE_UFW=1 untuk menyalakan ufw). Pastikan hanya port 22, 80, 443 yang terbuka."
fi

if [ "$BACKUP" = 1 ]; then
  install -d -m 700 -o "$APP_USER" -g "$APP_USER" "$BACKUP_DIR"
  cat > /usr/local/bin/amiga-backup <<EOF
#!/usr/bin/env bash
# Dibuat oleh scripts/deploy_vps.sh: backup database + folder storage, simpan $BACKUP_KEEP_DAYS hari
set -euo pipefail
STAMP="\$(date +%Y%m%d-%H%M)"
DB_URL="\$(grep -E '^DATABASE_URL=' "$ENV_FILE" | tail -1 | cut -d= -f2- | sed 's/+psycopg//')"
pg_dump --no-owner -Fc "\$DB_URL" > "$BACKUP_DIR/db-\$STAMP.dump"
STORAGE="\$(cd "$BACKEND" && realpath -m "\$(grep -E '^LOCAL_STORAGE_DIR=' "$ENV_FILE" | tail -1 | cut -d= -f2- || echo ../storage)")"
[ -d "\$STORAGE" ] && tar -czf "$BACKUP_DIR/storage-\$STAMP.tar.gz" -C "\$(dirname "\$STORAGE")" "\$(basename "\$STORAGE")"
find "$BACKUP_DIR" -type f -mtime +$BACKUP_KEEP_DAYS -delete
EOF
  if [ -n "$BACKUP_REMOTE" ]; then
    command -v rclone >/dev/null || apt-get install -y -qq rclone >/dev/null
    cat >> /usr/local/bin/amiga-backup <<EOF
# Salinan di luar VPS (rclone). Remote disiapkan sekali: sudo -u $APP_USER rclone config
rclone sync "$BACKUP_DIR" "$BACKUP_REMOTE" --max-age ${BACKUP_KEEP_DAYS}d
EOF
    if as_app rclone listremotes 2>/dev/null | grep -q "^${BACKUP_REMOTE%%:*}:"; then
      ok "Backup juga disalin ke $BACKUP_REMOTE"
    else
      warn "Remote rclone '${BACKUP_REMOTE%%:*}' belum ada. Siapkan: sudo -u $APP_USER rclone config (docs bagian 9)."
    fi
  fi
  chmod 755 /usr/local/bin/amiga-backup
  echo "30 1 * * * $APP_USER /usr/local/bin/amiga-backup" > /etc/cron.d/amiga-backup
  ok "Backup harian 01:30 ke $BACKUP_DIR (uji sekarang: sudo -u $APP_USER /usr/local/bin/amiga-backup)"
fi

ok "Health: $(curl -s "http://127.0.0.1:$APP_PORT/api/health" || true)"
cat <<EOF

$(printf '\033[1;32m')Deploy selesai.$(printf '\033[0m')
  Buka di browser        : $PUBLIC_URL
  Dokumentasi API        : $PUBLIC_URL/api/docs
  Login akun awal        : admin@amiga.test (ganti password & hapus akun dummy sebelum dipakai klien)
  Password akun awal     : sudo grep SEED_DEFAULT_PASSWORD $ENV_FILE   (jangan dibagikan di grup)
  Log aplikasi           : journalctl -u amiga-web -f
  Restart aplikasi       : sudo systemctl restart amiga-web
  Update setelah git pull: sudo -u $APP_USER git -C $ROOT pull && sudo bash scripts/deploy_vps.sh
EOF
