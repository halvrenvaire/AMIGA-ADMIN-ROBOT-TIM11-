"""Daftar penyedia dan model AI (Tahap 25): bawaan per penyedia, pemeriksaan nama model, dan harga publik.

Modul ini sengaja tidak mengimpor `settings`, supaya bisa dipakai validator di app/config.py.
Model bisa diganti lewat .env tanpa mengubah file ini; tabel harga hanya dipakai untuk estimasi biaya di Dasbor
bila AI_PRICE_INPUT_PER_1K_USD / AI_PRICE_OUTPUT_PER_1K_USD tidak diisi.
"""
import re

PROVIDER_LABELS = {"openai": "OpenAI", "bedrock": "Amazon Bedrock"}

# Bawaan per penyedia. OpenAI setara Nova Lite (model kecil, cepat, membaca gambar/PDF) dan Titan V2 (1024 dimensi).
DEFAULTS = {
    "openai": {"llm_model": "gpt-6-luna", "embed_model": "text-embedding-3-small"},
    "bedrock": {"llm_model": "apac.amazon.nova-lite-v1:0", "embed_model": "amazon.titan-embed-text-v2:0"},
}

# Harga publik per 1 juta token (input, output) dalam USD, dicek 8 Des 2026. Dicocokkan dengan awalan nama model
# terpanjang, jadi snapshot bertanggal (mis. gpt-6-luna-2026-09-22) ikut terhitung. Perbarui bila harga berubah.
PRICES_PER_1M = {
    # OpenAI
    "gpt-6-luna": (0.10, 0.50),
    "gpt-6-sol": (2.00, 10.00),
    "gpt-6.1-sol": (2.00, 10.00),
    "gpt-6.2-sol": (2.00, 10.00),
    "gpt-5.6-luna": (0.20, 1.20),
    "gpt-5.4-nano": (0.20, 1.25),
    "gpt-5.4-mini": (0.75, 4.50),
    "gpt-5.4": (2.50, 15.00),
    "gpt-5-nano": (0.05, 0.40),
    "gpt-5-mini": (0.25, 2.00),
    "gpt-4.1-nano": (0.10, 0.40),
    "gpt-4.1-mini": (0.40, 1.60),
    "gpt-4o-mini": (0.15, 0.60),
    # Amazon Bedrock (tanpa awalan region us./apac./eu./global.)
    "amazon.nova-micro": (0.035, 0.14),
    "amazon.nova-lite": (0.06, 0.24),
    "amazon.nova-pro": (0.80, 3.20),
}

_REGION_PREFIX = re.compile(r"^(us|eu|apac|global|us-gov|jp|au)\.")
# Ciri nama model milik penyedia lain: menandakan .env disalin dari server lama
_FOREIGN = {
    "openai": re.compile(r"(^|\.)(amazon|anthropic|meta|mistral|cohere)\.|nova-(micro|lite|pro|premier)|titan-|:\d+$"),
    "bedrock": re.compile(r"^(gpt-|o\d|text-embedding-|chatgpt)"),
}


class ModelConfigError(ValueError):
    """Nama model tidak cocok dengan penyedia yang dipilih."""


def check_model_names(provider: str, names: dict[str, str]) -> None:
    pattern = _FOREIGN.get(provider)
    if pattern is None:
        return
    wrong = [f"{key}={value}" for key, value in names.items() if value and pattern.search(value.lower())]
    if wrong:
        other = "Bedrock" if provider == "openai" else "OpenAI"
        raise ModelConfigError(
            f"AI_PROVIDER={provider}, tetapi {', '.join(wrong)} adalah nama model {other} (mungkin .env disalin dari "
            f"server lama). Kosongkan baris itu untuk memakai bawaan ({DEFAULTS[provider]['llm_model']}, "
            f"{DEFAULTS[provider]['embed_model']}) atau isi nama model {PROVIDER_LABELS[provider]}.")


def base_name(model: str) -> str:
    return _REGION_PREFIX.sub("", (model or "").strip().lower())


def table_price_per_1k(model: str) -> tuple[float, float] | None:
    """Harga publik per 1.000 token (input, output) dari tabel, atau None bila model belum ada di tabel."""
    name = base_name(model)
    matches = [key for key in PRICES_PER_1M if name.startswith(key)]
    if not matches:
        return None
    price_in, price_out = PRICES_PER_1M[max(matches, key=len)]
    return price_in / 1000, price_out / 1000


def model_label(provider: str, model: str) -> str:
    """Nama yang disimpan per pengajuan dan ditampilkan di Dasbor, mis. "openai:gpt-6-luna"."""
    return f"{provider}:{model}"
