# AMIGA Robot Admin dalam satu image: dashboard (frontend/dist) + API (uvicorn app.serve:app) di port 3000.
# Dipakai docker-compose.yml. Panduan: docs/catatan-instalasi-untuk-amiga/05-docker.md

# --- 1. Build frontend ---------------------------------------------------------
FROM node:22-alpine AS frontend
WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund --loglevel=error
COPY frontend/ ./
# Wajib kosong: dashboard memanggil /api di server yang sama
ENV VITE_API_URL=
RUN npm run build

# --- 2. Runtime Python -----------------------------------------------------------
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app/backend
COPY backend/requirements.txt ./
RUN pip install -r requirements.txt
COPY backend/ ./
# Dokumen SOP untuk indeks Asisten (RAG_DOCS_DIR = ../docs)
COPY docs/ /app/docs/
COPY --from=frontend /src/frontend/dist /app/frontend/dist
COPY docker/entrypoint.sh /usr/local/bin/amiga-entrypoint
RUN chmod 755 /usr/local/bin/amiga-entrypoint \
    && useradd --system --create-home --uid 10001 amiga \
    && mkdir -p /app/storage /app/backend/data \
    && chown -R amiga:amiga /app/storage /app/backend/data
USER amiga
EXPOSE 3000
ENTRYPOINT ["amiga-entrypoint"]
CMD ["uvicorn", "app.serve:app", "--host", "0.0.0.0", "--port", "3000", "--proxy-headers", "--forwarded-allow-ips", "*"]
