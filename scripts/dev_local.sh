#!/usr/bin/env bash
# Menyalakan AMIGA untuk dev lokal dalam satu perintah: backend :8000 + frontend :5173 (+ bot Telegram, opsional).
# Jalankan dari root repo (Git Bash di Windows, atau terminal Linux/macOS):
#   bash scripts/dev_local.sh            # backend + frontend
#   bash scripts/dev_local.sh --seed     # sekalian isi akun & data dummy (seed.py)
#   bash scripts/dev_local.sh --bot      # sekalian nyalakan bot Telegram (butuh TELEGRAM_BOT_TOKEN di backend/.env)
# Tekan Ctrl+C untuk mematikan semuanya.
# Persiapan sekali: backend/.env sudah diisi dan database sudah dibuat (lihat README, "Menjalankan project").
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"
API_PORT=8000
WEB_PORT=5173

SEED=0
BOT=0
for arg in "$@"; do
  case "$arg" in
    --seed) SEED=1 ;;
    --bot) BOT=1 ;;
    -h|--help) sed -n '2,8p' "$0"; exit 0 ;;
    *) echo "Opsi tidak dikenal: $arg (lihat --help)" >&2; exit 1 ;;
  esac
done

die() { echo "✗ $*" >&2; exit 1; }
info() { echo "▸ $*"; }

# Python di venv: Windows memakai .venv/Scripts, Linux/macOS .venv/bin
if [[ -x "$BACKEND/.venv/Scripts/python.exe" ]]; then
  PY="$BACKEND/.venv/Scripts/python.exe"
elif [[ -x "$BACKEND/.venv/bin/python" ]]; then
  PY="$BACKEND/.venv/bin/python"
else
  info "Virtualenv backend belum ada, membuat backend/.venv ..."
  SYS_PY="$(command -v python3 || command -v python || true)"
  [[ -n "$SYS_PY" ]] || die "Python tidak ditemukan. Pasang Python 3.12+ dulu."
  "$SYS_PY" -m venv "$BACKEND/.venv"
  if [[ -x "$BACKEND/.venv/Scripts/python.exe" ]]; then PY="$BACKEND/.venv/Scripts/python.exe"; else PY="$BACKEND/.venv/bin/python"; fi
  "$PY" -m pip install -r "$BACKEND/requirements.txt"
fi

[[ -f "$BACKEND/.env" ]] || die "backend/.env belum ada. Salin dari backend/.env.example lalu isi nilainya."
command -v npm >/dev/null || die "npm tidak ditemukan. Pasang Node.js 20.19+ atau 22.12+ dulu."
command -v curl >/dev/null || die "curl tidak ditemukan."

# Port harus kosong supaya tidak tersambung ke server lain yang masih menyala
for port in $API_PORT $WEB_PORT; do
  if curl -s -o /dev/null --max-time 2 "http://localhost:$port"; then
    die "Port $port sudah dipakai. Matikan dulu server yang masih menyala di port itu."
  fi
done

if [[ ! -d "$FRONTEND/node_modules" ]]; then
  info "Memasang dependensi frontend (npm install) ..."
  (cd "$FRONTEND" && npm install)
fi

info "Migrasi database (alembic upgrade head) ..."
(cd "$BACKEND" && "$PY" -m alembic upgrade head) \
  || die "Migrasi gagal. Pastikan PostgreSQL menyala dan database di DATABASE_URL (backend/.env) sudah dibuat."
if [[ $SEED == 1 ]]; then
  info "Mengisi data dummy (seed.py) ..."
  (cd "$BACKEND" && "$PY" seed.py)
fi

pids=()
stop_all() {
  trap - EXIT INT TERM
  echo
  info "Mematikan server ..."
  for p in "${pids[@]}"; do
    # Windows (Git Bash): matikan seluruh pohon proses, termasuk node di bawah npm
    if [[ -r "/proc/$p/winpid" ]] && command -v taskkill >/dev/null; then
      taskkill //F //T //PID "$(cat "/proc/$p/winpid")" >/dev/null 2>&1 || true
    fi
    pkill -P "$p" 2>/dev/null || true
    kill "$p" 2>/dev/null || true
  done
  wait 2>/dev/null || true
}
trap stop_all EXIT INT TERM

# Keluaran tiap server diberi awalan supaya mudah dibedakan
(cd "$BACKEND" && exec "$PY" -m uvicorn app.main:app --reload --port $API_PORT) > >(sed -u 's/^/[api] /') 2>&1 &
pids+=($!)

info "Menunggu backend siap ..."
for _ in $(seq 90); do
  curl -sf -o /dev/null "http://localhost:$API_PORT/health" && break
  kill -0 "${pids[0]}" 2>/dev/null || die "Backend berhenti. Lihat pesan [api] di atas."
  sleep 1
done
curl -sf -o /dev/null "http://localhost:$API_PORT/health" || die "Backend tidak menyala dalam 90 detik."

(cd "$FRONTEND" && exec npm run dev -- --port $WEB_PORT --strictPort) > >(sed -u 's/^/[web] /') 2>&1 &
pids+=($!)

if [[ $BOT == 1 ]]; then
  if grep -Eq '^TELEGRAM_BOT_TOKEN=.+' "$BACKEND/.env"; then
    (cd "$BACKEND" && exec "$PY" -m bot.telegram_bot) > >(sed -u 's/^/[bot] /') 2>&1 &
    pids+=($!)
  else
    info "TELEGRAM_BOT_TOKEN kosong di backend/.env, bot tidak dinyalakan."
  fi
fi

for _ in $(seq 60); do curl -s -o /dev/null "http://localhost:$WEB_PORT" && break; sleep 1; done

cat <<EOF

========================================================
 AMIGA dev lokal menyala
   Aplikasi : http://localhost:$WEB_PORT
   API docs : http://localhost:$API_PORT/docs
   Login    : pic.alpha@amiga.test / reviewer1@amiga.test / admin@amiga.test
              (password = SEED_DEFAULT_PASSWORD di backend/.env)
 Tekan Ctrl+C untuk mematikan semuanya.
========================================================

EOF

# Berhenti bila salah satu server mati, atau saat Ctrl+C
while true; do
  for p in "${pids[@]}"; do
    kill -0 "$p" 2>/dev/null || { info "Salah satu server berhenti, mematikan yang lain."; exit 1; }
  done
  sleep 2
done
