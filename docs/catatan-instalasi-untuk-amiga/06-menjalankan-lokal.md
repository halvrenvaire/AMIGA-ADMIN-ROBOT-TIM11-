# Menjalankan AMIGA Robot Admin di komputer lokal (Windows, macOS, Linux)

Untuk mencoba aplikasi atau mengembangkannya di laptop, bukan untuk server produksi (server: [01-pasang-di-vps.md](01-pasang-di-vps.md)).

## 1. Yang perlu dipasang

| Program | Versi | Catatan |
| --- | --- | --- |
| Python | 3.12 atau 3.13 | Windows: centang **Add python.exe to PATH** saat memasang. Hindari versi terbaru yang belum punya paket `faiss-cpu` |
| Node.js | 22 LTS | Untuk dashboard (frontend) |
| PostgreSQL | 16 (13+ bisa) | Catat password user `postgres` saat memasang |
| Git | terbaru | |
| Kunci OpenAI | | Opsional untuk uji coba: tanpa kunci, invoice diisi manual ([02-kunci-openai.md](02-kunci-openai.md)) |

## 2. Ambil kode

```bash
git clone <alamat-repo> amiga && cd amiga
```

Atau ekstrak arsip `.rar`/`.zip` yang diterima, lalu buka terminal di folder hasil ekstrak.

## 3. Backend

### Windows (PowerShell)

```powershell
cd backend
py -3.12 -m venv .venv
.venv\Scripts\pip install -r requirements.txt
copy .env.example .env
notepad .env
```

### macOS / Linux

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp .env.example .env
nano .env
```

### Isi `backend/.env` (minimal)

| Baris | Contoh | Keterangan |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql+psycopg://amiga:amiga123@localhost:5432/amiga_robot_admin` | User, password, dan nama database yang dibuat di langkah 4 |
| `JWT_SECRET` | 48 karakter acak | Buat dengan `py -c "import secrets; print(secrets.token_urlsafe(48))"` (macOS/Linux: `python3 -c ...`). Kurang dari 32 karakter = server menolak menyala |
| `SEED_DEFAULT_PASSWORD` | `Coba2026!` | Password semua akun contoh |
| `OPENAI_API_KEY` | `sk-...` | Kosong = AI tidak bisa dipanggil; unggahan menjadi draf yang diisi manual |
| `AI_EXTRACTION_ENABLED` | `true` | `false` = AI tidak membaca invoice sama sekali (uji tanpa kunci) |

Baris lain boleh dibiarkan bawaan. Daftar lengkap: [01-pasang-di-vps.md](01-pasang-di-vps.md) bagian 5.

## 4. Database

Buat user dan database sesuai `DATABASE_URL` (password `amiga123` harus sama dengan di `.env`).

**Windows (PowerShell)**, akan meminta password user `postgres`:

```powershell
psql -U postgres -c "CREATE ROLE amiga LOGIN PASSWORD 'amiga123'"
psql -U postgres -c "CREATE DATABASE amiga_robot_admin OWNER amiga"
```

Bila `psql` tidak dikenali, pakai path lengkapnya, mis. `& "C:\Program Files\PostgreSQL\16\bin\psql.exe" -U postgres -c "..."`.

**macOS / Linux**: `bash scripts/create_db.sh` (membaca `DATABASE_URL` dari `.env`), atau dua perintah `psql` di atas dengan `sudo -u postgres psql -c "..."`.

Lalu buat tabel dan akun contoh:

```powershell
# Windows
.venv\Scripts\alembic upgrade head
.venv\Scripts\python seed.py
```

```bash
# macOS / Linux
.venv/bin/alembic upgrade head
.venv/bin/python seed.py
```

## 5. Jalankan

Dua terminal.

**Terminal 1, backend** (dari folder `backend`):

```powershell
.venv\Scripts\uvicorn app.main:app --reload --port 8000      # Windows
```
```bash
.venv/bin/uvicorn app.main:app --reload --port 8000          # macOS / Linux
```

**Terminal 2, dashboard** (dari folder `frontend`):

```bash
npm install
npm run dev
```

Buka <http://localhost:5173>. Akun contoh (password = `SEED_DEFAULT_PASSWORD`):

| Email | Peran |
| --- | --- |
| `pic.alpha@amiga.test` | PIC Klien (PT Klien Alpha) |
| `reviewer1@amiga.test` | Finance Reviewer |
| `lead@amiga.test` | Service Lead |
| `admin@amiga.test` | System Admin |

Contoh invoice untuk diunggah ada di `samples/invoices/`.

## 6. Kendala umum

| Pesan | Penyebab dan solusi |
| --- | --- |
| `'.venv' is not recognized` / `bash: command not found` | Perintah Linux dijalankan di PowerShell. Pakai versi Windows di atas (`.venv\Scripts\...`, `copy`, tanpa `bash`/`sudo`) |
| `No matching distribution found for faiss-cpu` | Versi Python terlalu baru. Pasang Python 3.12 atau 3.13, hapus folder `.venv`, ulangi langkah 3 |
| `password authentication failed for user "amiga"` | Password di `DATABASE_URL` berbeda dengan yang dibuat di langkah 4 |
| `JWT_SECRET ... minimal 32 karakter` | Isi `JWT_SECRET` dengan string acak yang panjang |
| `SEED_DEFAULT_PASSWORD belum diisi` | Isi baris itu di `.env`, lalu jalankan `seed.py` lagi |
| `AI_PROVIDER=openai, tetapi LLM_MODEL=... adalah nama model Bedrock` | `.env` disalin dari server lama. Kosongkan baris `LLM_MODEL`, `EMBED_MODEL`, `EXTRACTION_MODEL_ID` |
| `Port 5173 is already in use` | Tutup terminal dashboard lain, atau hentikan proses di port itu |
| Dashboard tampil tapi login gagal "Network Error" | Backend (terminal 1) belum jalan atau error; lihat pesan di terminal 1 |
| Unggahan selalu "isi manual" | `OPENAI_API_KEY` kosong/salah atau internet memblokir `api.openai.com`; cek `http://localhost:8000/health` |
