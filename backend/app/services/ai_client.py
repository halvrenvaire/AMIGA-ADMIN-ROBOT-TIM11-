"""Pintu masuk layanan AI (Tahap 25): satu antarmuka untuk semua penyedia.

Setiap klien AI (OpenAIClient, BedrockClient) punya empat metode yang sama:
  embed(text) -> list[float]
  generate(system_prompt, messages, max_tokens=512, temperature=0.3) -> str
  read_pdf(system_prompt, pdf_bytes, instruction, max_tokens, model=None) -> str
  read_pdf_usage(system_prompt, pdf_bytes, instruction, max_tokens, model=None) -> (str, {"input_tokens", "output_tokens"})
dan melempar AIError bila panggilan gagal. Router mengubah AIError menjadi pesan "AI tidak tersedia", dan pembacaan
invoice jatuh ke isi manual, apa pun penyedianya.
"""
import logging

from app.config import settings
from app.services.ai_models import PROVIDER_LABELS, model_label, table_price_per_1k

log = logging.getLogger(__name__)


class AIError(Exception):
    """Panggilan ke layanan AI gagal (kunci salah, kuota habis, model tidak ada, jaringan, dll.)."""


def make_ai_client():
    """Klien AI sesuai AI_PROVIDER di .env."""
    if settings.ai_provider == "bedrock":
        from app.services.bedrock_client import BedrockClient
        return BedrockClient()
    from app.services.openai_client import OpenAIClient
    return OpenAIClient()


def reader_price_per_1k() -> tuple[float | None, float | None, str]:
    """Harga per 1.000 token (input, output) model pembaca invoice dan sumbernya: "env" (AI_PRICE_* di .env),
    "tabel" (harga publik di ai_models.py), atau "tidak ada" (model baru yang belum ada di tabel)."""
    env_in, env_out = settings.ai_price_input_per_1k_usd, settings.ai_price_output_per_1k_usd
    table_in, table_out = table_price_per_1k(settings.reader_model) or (None, None)
    price_in = env_in if env_in is not None else table_in
    price_out = env_out if env_out is not None else table_out
    if price_in is None or price_out is None:
        return None, None, "tidak ada"
    return price_in, price_out, ("env" if env_in is not None or env_out is not None else "tabel")


def reader_cost_usd(input_tokens: int, output_tokens: int) -> float | None:
    """Biaya token pembaca invoice dengan harga yang berlaku sekarang; None bila harga model belum diketahui."""
    price_in, price_out, _ = reader_price_per_1k()
    if price_in is None:
        return None
    return input_tokens / 1000 * price_in + output_tokens / 1000 * price_out


def reader_label() -> str:
    return model_label(settings.ai_provider, settings.reader_model)


def reading_cost(usage: dict) -> tuple[float | None, str]:
    """Biaya dan nama model satu pembacaan. `usage` memisahkan token model cadangan (fallback_input_tokens,
    fallback_output_tokens) dari total, supaya tiap bagian dihitung dengan harga modelnya sendiri.
    Nama model: model utama, model cadangan bila semua token darinya, atau keduanya bila campuran."""
    fb_in, fb_out = usage.get("fallback_input_tokens", 0), usage.get("fallback_output_tokens", 0)
    main_in, main_out = usage.get("input_tokens", 0) - fb_in, usage.get("output_tokens", 0) - fb_out
    if not (fb_in or fb_out):
        return reader_cost_usd(main_in, main_out), reader_label()
    fallback = settings.ai_fallback_model
    fb_price = table_price_per_1k(fallback)
    fb_cost = fb_in / 1000 * fb_price[0] + fb_out / 1000 * fb_price[1] if fb_price else None
    fb_label = model_label(settings.ai_provider, fallback)
    if not (main_in or main_out):
        return fb_cost, fb_label
    main_cost = reader_cost_usd(main_in, main_out)
    cost = None if main_cost is None or fb_cost is None else main_cost + fb_cost
    return cost, f"{reader_label()} + {fallback}"[:150]


def status() -> dict:
    """Ringkasan penyedia dan model yang aktif, untuk /health dan kartu biaya AI."""
    price_in, price_out, source = reader_price_per_1k()
    return {
        "provider": settings.ai_provider,
        "provider_label": PROVIDER_LABELS.get(settings.ai_provider, settings.ai_provider),
        "llm_model": settings.llm_model,
        "reader_model": settings.reader_model,
        "fallback_model": settings.ai_fallback_model or None,
        "embed_model": settings.embed_model,
        "price_input_per_1k_usd": price_in,
        "price_output_per_1k_usd": price_out,
        "price_source": source,
    }
