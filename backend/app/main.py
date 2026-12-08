import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse

from app.config import settings
from app.routers import (
    admin, ask, ask_agent, auth, clients, dashboard, database, documents, health, reference, reindex, review, telegram,
    vouchers,
)
from app.services.ai_client import make_ai_client
from app.services.extraction_service import InvoiceExtractor
from app.services.indexing_service import IndexingService

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
log = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Klien AI sesuai AI_PROVIDER (openai bawaan, bedrock alternatif); semua penyedia punya metode yang sama
    app.state.ai = make_ai_client()
    app.state.indexing = IndexingService(app.state.ai)
    app.state.extractor = InvoiceExtractor(app.state.ai)
    try:
        # Muat index dari disk; bangun baru hanya bila belum pernah ada
        app.state.indexing.build_index(force=False)
    except Exception:
        # Server tetap hidup; /health melaporkan "degraded" dan /reindex bisa dicoba lagi
        log.exception("Index RAG gagal dibangun saat startup")
    yield


app = FastAPI(
    title="AMIGA Robot Admin API",
    description="Intelligent Vendor Invoice-to-Voucher Processing (PoC MAIN Hackathon 2026)",
    version="0.2.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    # Vite dev server, atau alamat frontend produksi (CORS_ORIGINS di .env, dipisah koma)
    allow_origins=[o.strip() for o in settings.cors_origins.split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/", include_in_schema=False)
def root(request: Request):
    # root_path = "/api" saat dijalankan lewat app.serve (mode produksi)
    return RedirectResponse(f"{request.scope.get('root_path', '')}/docs")


app.include_router(health.router)
app.include_router(auth.router)
app.include_router(telegram.router)
app.include_router(clients.router)
app.include_router(documents.router)
app.include_router(review.router)
app.include_router(dashboard.router)
app.include_router(vouchers.router)
app.include_router(reference.router)
app.include_router(admin.router)
app.include_router(ask.router)
app.include_router(ask_agent.router)
app.include_router(reindex.router)
app.include_router(database.router)
