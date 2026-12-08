from fastapi import APIRouter, Request
from sqlalchemy import text

from app.config import settings
from app.db import engine
from app.services import ai_client
from app.schemas.schemas import HealthResponse, IndexStatus

router = APIRouter(tags=["Sistem"])


@router.get("/health", response_model=HealthResponse)
def health(request: Request):
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        db = "ok"
    except Exception:
        db = "unreachable"

    price_in, _, _ = ai_client.reader_price_per_1k()
    rag = IndexStatus(**request.app.state.indexing.status())
    return HealthResponse(
        status="ok" if db == "ok" and rag.indexed else "degraded",
        database=db,
        rag=rag,
        ai_provider=settings.ai_provider,
        llm_model=settings.llm_model,
        reader_model=settings.reader_model,
        embed_model=settings.embed_model,
        ai_input_idr_per_1k=(round(price_in * settings.usd_to_idr, 4) if price_in is not None else None),
    )
