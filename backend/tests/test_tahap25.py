"""Tahap 25: penyedia AI bisa diganti (OpenAI bawaan, Bedrock alternatif), model per pengajuan, S3-compatible."""
import hashlib
import os
from decimal import Decimal

import numpy as np
import pytest
from pydantic import ValidationError
from sqlalchemy import delete, select

from app.config import Settings, settings
from app.services import ai_client, storage
from app.services.ai_client import AIError
from app.services.ai_models import table_price_per_1k
from app.services.extraction_service import ExtractionError, InvoiceExtractor
from app.services.indexing_service import IndexingService
from tests.test_ask import client  # noqa: F401
from tests.test_documents import api, extractor, invoice, tx  # noqa: F401
from tests.test_total_only import upload

BASE = {"database_url": os.environ["DATABASE_URL"], "jwt_secret": "x" * 40}
AI_ENV = ("AI_PROVIDER", "LLM_MODEL", "EMBED_MODEL", "EXTRACTION_MODEL_ID", "AI_FALLBACK_MODEL")


@pytest.fixture
def clean_env(monkeypatch):
    for key in AI_ENV:
        monkeypatch.delenv(key, raising=False)


def make_settings(**values) -> Settings:
    return Settings(_env_file=None, **BASE, **values)


# --- Pengaturan penyedia dan model ---

def test_openai_is_default_provider(clean_env):
    s = make_settings()
    assert (s.ai_provider, s.llm_model, s.embed_model, s.reader_model) == \
        ("openai", "gpt-6-luna", "text-embedding-3-small", "gpt-6-luna")


def test_bedrock_defaults_stay_as_before(clean_env):
    s = make_settings(ai_provider="Bedrock")
    assert (s.ai_provider, s.llm_model, s.embed_model) == \
        ("bedrock", "apac.amazon.nova-lite-v1:0", "amazon.titan-embed-text-v2:0")


def test_custom_models_are_kept(clean_env):
    s = make_settings(llm_model="gpt-5.4-nano", extraction_model_id="gpt-5.4-mini", embed_model="text-embedding-3-large")
    assert (s.llm_model, s.reader_model, s.embed_model) == ("gpt-5.4-nano", "gpt-5.4-mini", "text-embedding-3-large")


@pytest.mark.parametrize("values, field", [
    ({"llm_model": "us.amazon.nova-lite-v1:0"}, "LLM_MODEL"),
    ({"embed_model": "amazon.titan-embed-text-v2:0"}, "EMBED_MODEL"),
    ({"extraction_model_id": "anthropic.claude-x"}, "EXTRACTION_MODEL_ID"),
])
def test_openai_with_bedrock_model_name_is_rejected(clean_env, values, field):
    with pytest.raises(ValidationError, match=field):
        make_settings(**values)


def test_bedrock_with_openai_model_name_is_rejected(clean_env):
    with pytest.raises(ValidationError, match="LLM_MODEL=gpt-6-luna"):
        make_settings(ai_provider="bedrock", llm_model="gpt-6-luna")


def test_empty_price_lines_mean_table_price(clean_env):
    s = make_settings(ai_price_input_per_1k_usd="", ai_price_output_per_1k_usd=" ")
    assert s.ai_price_input_per_1k_usd is None and s.ai_price_output_per_1k_usd is None


def test_env_example_loads(clean_env):
    """backend/.env.example (dengan baris AI kosong) bisa dipakai apa adanya."""
    from app.config import BACKEND_DIR
    s = Settings(_env_file=BACKEND_DIR / ".env.example", database_url=BASE["database_url"],
                 jwt_secret=BASE["jwt_secret"])
    assert (s.ai_provider, s.llm_model, s.ai_price_input_per_1k_usd) == ("openai", "gpt-6-luna", None)


def test_unknown_provider_is_rejected(clean_env):
    with pytest.raises(ValidationError, match="AI_PROVIDER"):
        make_settings(ai_provider="gemini")


@pytest.mark.parametrize("provider, cls", [("openai", "OpenAIClient"), ("bedrock", "BedrockClient")])
def test_make_ai_client_by_provider(monkeypatch, provider, cls):
    monkeypatch.setattr(settings, "ai_provider", provider)
    assert type(ai_client.make_ai_client()).__name__ == cls


# --- Harga untuk estimasi biaya ---

def test_price_table_matches_snapshots_and_region_prefix():
    assert table_price_per_1k("gpt-6-luna") == pytest.approx((0.0001, 0.0005))
    assert table_price_per_1k("gpt-6-luna-2026-09-22") == pytest.approx((0.0001, 0.0005))
    assert table_price_per_1k("gpt-5.4-mini") == pytest.approx((0.00075, 0.0045))  # bukan harga gpt-5.4
    assert table_price_per_1k("apac.amazon.nova-lite-v1:0") == pytest.approx((0.00006, 0.00024))
    assert table_price_per_1k("model-baru-tak-dikenal") is None


def test_env_price_overrides_table(monkeypatch):
    monkeypatch.setattr(settings, "extraction_model_id", "")
    monkeypatch.setattr(settings, "llm_model", "gpt-6-luna")
    monkeypatch.setattr(settings, "ai_price_input_per_1k_usd", None)
    monkeypatch.setattr(settings, "ai_price_output_per_1k_usd", None)
    assert ai_client.reader_price_per_1k() == (pytest.approx(0.0001), pytest.approx(0.0005), "tabel")
    monkeypatch.setattr(settings, "ai_price_input_per_1k_usd", 0.001)
    assert ai_client.reader_price_per_1k() == (0.001, pytest.approx(0.0005), "env")
    monkeypatch.setattr(settings, "llm_model", "model-baru")
    monkeypatch.setattr(settings, "ai_price_input_per_1k_usd", None)
    assert ai_client.reader_price_per_1k() == (None, None, "tidak ada")
    assert ai_client.reader_cost_usd(1000, 1000) is None


# --- Model cadangan pembaca invoice ---

class FlakyAI:
    """Model utama gagal; model cadangan menjawab."""

    def __init__(self):
        self.models = []

    def read_pdf_usage(self, system_prompt, pdf_bytes, instruction, max_tokens, model=None):
        self.models.append(model)
        if model is None:
            raise AIError("model tidak dikenal")
        return '{"invoices": []}', {"input_tokens": 10, "output_tokens": 2}


def test_fallback_model_used_when_main_model_fails(monkeypatch):
    monkeypatch.setattr(settings, "ai_fallback_model", "gpt-5.4-mini")
    ai = FlakyAI()
    usage = {}
    assert InvoiceExtractor(ai)._read("s", b"%PDF-", "x", 50, usage) == '{"invoices": []}'
    assert ai.models == [None, "gpt-5.4-mini"]
    assert usage == {"input_tokens": 10, "output_tokens": 2, "fallback_input_tokens": 10, "fallback_output_tokens": 2}


def test_reading_cost_prices_fallback_tokens_with_fallback_model(monkeypatch):
    monkeypatch.setattr(settings, "llm_model", "gpt-6-luna")
    monkeypatch.setattr(settings, "extraction_model_id", "")
    monkeypatch.setattr(settings, "ai_fallback_model", "gpt-5.4-mini")
    monkeypatch.setattr(settings, "ai_price_input_per_1k_usd", None)
    monkeypatch.setattr(settings, "ai_price_output_per_1k_usd", None)
    only_main = {"input_tokens": 1000, "output_tokens": 0}
    assert ai_client.reading_cost(only_main) == (pytest.approx(0.0001), "openai:gpt-6-luna")
    only_fallback = {"input_tokens": 1000, "output_tokens": 0, "fallback_input_tokens": 1000}
    assert ai_client.reading_cost(only_fallback) == (pytest.approx(0.00075), "openai:gpt-5.4-mini")
    mixed = {"input_tokens": 2000, "output_tokens": 0, "fallback_input_tokens": 1000}
    assert ai_client.reading_cost(mixed) == (pytest.approx(0.00085), "openai:gpt-6-luna + gpt-5.4-mini")


def test_index_build_fails_fast_when_ai_unreachable(tmp_path, monkeypatch):
    docs = tmp_path / "docs"
    docs.mkdir()
    (docs / "sop.md").write_text("\n\n".join(f"Bagian {i}. " + "isi " * 200 for i in range(20)), encoding="utf-8")

    class Blocked:
        calls = 0

        def embed(self, text):
            Blocked.calls += 1
            raise AIError("jaringan diblokir")

    with pytest.raises(AIError):
        IndexingService(Blocked(), index_dir=tmp_path / "index", docs_dir=docs, bucket="").build_index()
    assert Blocked.calls == 1


def test_without_fallback_failure_goes_to_manual(monkeypatch):
    monkeypatch.setattr(settings, "ai_fallback_model", "")
    with pytest.raises(ExtractionError):
        InvoiceExtractor(FlakyAI()).scan_chunk(b"%PDF-", 1, 5)


# --- Indeks SOP dan memori Asisten saat model embedding diganti ---

class HashEmbed:
    def __init__(self, size=16):
        self.calls, self.size = 0, size

    def embed(self, text):
        self.calls += 1
        seed = int(hashlib.md5(text.encode()).hexdigest()[:8], 16)
        return np.random.default_rng(seed).normal(size=self.size).tolist()


@pytest.fixture
def sop(tmp_path, monkeypatch):
    docs = tmp_path / "docs"
    docs.mkdir()
    (docs / "sop.md").write_text("Bagian satu.\n\nBagian dua.", encoding="utf-8")
    monkeypatch.setattr(settings, "embed_model", "amazon.titan-embed-text-v2:0")
    monkeypatch.setattr(settings, "embed_dimension", 1024)
    first = HashEmbed()
    IndexingService(first, index_dir=tmp_path / "index", docs_dir=docs, bucket="").build_index()
    return tmp_path, docs


def test_index_reused_when_embed_model_same(sop):
    tmp, docs = sop
    again = HashEmbed()
    status = IndexingService(again, index_dir=tmp / "index", docs_dir=docs, bucket="").build_index()
    assert again.calls == 0 and status["indexed"]


@pytest.mark.parametrize("change", [{"embed_model": "text-embedding-3-small"}, {"embed_dimension": 512}])
def test_index_rebuilt_when_embed_model_or_dimension_changes(sop, monkeypatch, change):
    tmp, docs = sop
    for key, value in change.items():
        monkeypatch.setattr(settings, key, value)
    new = HashEmbed(size=24)
    service = IndexingService(new, index_dir=tmp / "index", docs_dir=docs, bucket="")
    service.build_index()
    assert new.calls > 0
    assert service.get_store().meta["embed_model"] == settings.embed_model
    assert service.get_store().index.d == 24
    # Restart berikutnya memakai index baru tanpa membangun ulang
    later = HashEmbed(size=24)
    IndexingService(later, index_dir=tmp / "index", docs_dir=docs, bucket="").build_index()
    assert later.calls == 0


def test_qa_memory_skips_vectors_of_other_length():
    from app.db import SessionLocal
    from app.models import QAMemory
    from app.services.qa_memory_service import QAMemoryService
    with SessionLocal() as db:
        service = QAMemoryService(db)
        ids = [service.add("t25", "pertanyaan lama", "jawab", [1.0] * 8, "v-t25"),
               service.add("t25", "pertanyaan baru", "jawab", [1.0] * 4, "v-t25")]
        try:
            found = service.search([1.0] * 4, "v-t25", min_score=0.5)
            assert [m["question"] for m in found] == ["pertanyaan baru"]
        finally:
            db.execute(delete(QAMemory).where(QAMemory.id.in_(ids)))
            db.commit()


# --- Model dan biaya per pengajuan, kartu biaya AI ---

def test_model_and_cost_saved_per_submission(extractor, monkeypatch):  # noqa: F811
    from app.db import SessionLocal
    from app.models import Extraction
    monkeypatch.setattr(settings, "ai_provider", "openai")
    monkeypatch.setattr(settings, "llm_model", "gpt-6-luna")
    monkeypatch.setattr(settings, "extraction_model_id", "")
    monkeypatch.setattr(settings, "ai_price_input_per_1k_usd", None)
    monkeypatch.setattr(settings, "ai_price_output_per_1k_usd", None)
    extractor.result = invoice()
    extractor.result.usage = {"input_tokens": 10000, "output_tokens": 2000}
    doc_id = upload().json()["id"]
    with SessionLocal() as db:
        ex = db.scalars(select(Extraction).where(Extraction.document_id == doc_id)).one()
        assert ex.ai_model == "openai:gpt-6-luna"
        assert ex.ai_cost_usd == Decimal("0.002000")  # 10.000 x $0,10/1 jt + 2.000 x $0,50/1 jt

    usage = api("lead@amiga.test").get("/dashboard/ai-usage").json()
    assert usage["ai"]["provider_label"] == "OpenAI" and usage["ai"]["reader_model"] == "gpt-6-luna"
    assert usage["ai"]["price_source"] == "tabel"
    assert any(m["model"] == "openai:gpt-6-luna" for m in usage["models"])
    before = usage["total_usd"]

    # Model dan harga diganti: biaya pengajuan lama tidak ikut berubah
    monkeypatch.setattr(settings, "llm_model", "gpt-5.4-mini")
    after = api("lead@amiga.test").get("/dashboard/ai-usage").json()
    assert after["total_usd"] == before and after["ai"]["reader_model"] == "gpt-5.4-mini"


def test_health_reports_provider_and_price(client, monkeypatch):  # noqa: F811
    monkeypatch.setattr(settings, "llm_model", "gpt-6-luna")
    monkeypatch.setattr(settings, "extraction_model_id", "")
    monkeypatch.setattr(settings, "ai_price_input_per_1k_usd", None)
    monkeypatch.setattr(settings, "ai_price_output_per_1k_usd", None)
    monkeypatch.setattr(settings, "usd_to_idr", 16500)
    body = client.get("/health").json()
    assert body["ai_provider"] == settings.ai_provider and body["reader_model"] == "gpt-6-luna"
    assert body["ai_input_idr_per_1k"] == pytest.approx(1.65)


# --- Penyimpanan S3-compatible ---

def test_s3_endpoint_url_is_passed(monkeypatch):
    captured = {}
    monkeypatch.setattr(storage.boto3, "client", lambda service, **kw: captured.update(kw) or object())
    monkeypatch.setattr(settings, "s3_endpoint_url", "https://minio.klien.test")
    storage.s3_client()
    assert captured["endpoint_url"] == "https://minio.klien.test"
    monkeypatch.setattr(settings, "s3_endpoint_url", "")
    storage.s3_client()
    assert captured["endpoint_url"] is None


def test_server_guides_are_not_assistant_knowledge():
    from app.config import BACKEND_DIR
    from app.services.document_loader import load_local_docs
    sources = {d["source"] for d in load_local_docs(BACKEND_DIR.parent / "docs")}
    assert "sop.md" in sources
    handover = {p.name for p in (BACKEND_DIR.parent / "docs" / "catatan-instalasi-untuk-amiga").glob("*.md")}
    assert "01-pasang-di-vps.md" in handover and "README.md" in handover
    assert "TASKS.md" not in sources and not sources & handover
