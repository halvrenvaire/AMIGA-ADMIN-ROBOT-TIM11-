#!/bin/sh
# Migrasi database dan data awal sebelum aplikasi menyala (aman diulang). Bot Telegram melewati langkah ini.
set -e
if [ "${SKIP_MIGRATIONS:-0}" != 1 ]; then
  alembic upgrade head
  python seed.py
fi
exec "$@"
