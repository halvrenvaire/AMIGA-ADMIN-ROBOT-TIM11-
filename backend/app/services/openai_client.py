"""Klien OpenAI (Tahap 25): embedding, jawaban teks, dan membaca PDF invoice lewat Chat Completions.

Dibuat tahan ganti model: parameter opsional (temperature, reasoning_effort, max_completion_tokens, dimensions)
yang ditolak model atau server kompatibel OpenAI dibuang atau diganti lalu dicoba lagi, bukan langsung gagal.
"""
import base64
import logging
import re
import time

import openai

from app.config import settings
from app.services.ai_client import AIError

log = logging.getLogger(__name__)

# Parameter yang boleh dibuang bila model menolaknya, dan penggantinya (None = cukup dibuang)
_OPTIONAL_PARAMS = {"temperature": None, "top_p": None, "reasoning_effort": None,
                    "max_completion_tokens": "max_tokens"}
_MAX_ADJUSTMENTS = 4
# Setelah API tidak terjangkau (jaringan/firewall), panggilan berikutnya langsung gagal selama jeda ini, supaya
# unggahan jatuh ke isi manual dalam hitungan detik, bukan menunggu retry di setiap panggilan
UNREACHABLE_PAUSE_SECONDS = 60


def _rejected_param(error: openai.BadRequestError, sent: dict) -> str | None:
    """Nama parameter opsional yang disebut di pesan 400 (unsupported_parameter / unsupported_value / unknown)."""
    body = getattr(error, "body", None)
    detail = body.get("error", body) if isinstance(body, dict) else {}
    param = detail.get("param") if isinstance(detail, dict) else None
    if param in sent and param in _OPTIONAL_PARAMS:
        return param
    message = str(error)
    for name in _OPTIONAL_PARAMS:
        if name in sent and re.search(rf"\b{name}\b", message):
            return name
    return None


def _wrap(error: Exception, what: str) -> AIError:
    if isinstance(error, openai.AuthenticationError):
        hint = "kunci OPENAI_API_KEY salah atau dicabut"
    elif isinstance(error, openai.RateLimitError):
        hint = "batas pemakaian atau kuota/billing akun OpenAI habis"
    elif isinstance(error, openai.NotFoundError):
        hint = "nama model tidak dikenal atau akun belum punya akses ke model ini"
    elif isinstance(error, (openai.APIConnectionError, openai.APITimeoutError)):
        hint = "server tidak bisa menghubungi API OpenAI (firewall/proxy/jaringan)"
    else:
        hint = "panggilan ditolak"
    return AIError(f"{what} gagal ({hint}): {error}")


class OpenAIClient:
    def __init__(self, http_client=None):
        self.client = None
        if settings.openai_api_key:
            self.client = openai.OpenAI(
                api_key=settings.openai_api_key,
                base_url=settings.openai_base_url or None,
                timeout=openai.Timeout(settings.openai_timeout_seconds, connect=15.0),
                max_retries=settings.openai_max_retries,
                http_client=http_client,
            )
        # Parameter yang sudah terbukti ditolak model tertentu; tidak dikirim lagi selama server menyala
        self._dropped: dict[str, set[str]] = {}
        self._unreachable_until = 0.0

    def _require(self):
        if self.client is None:
            raise AIError("OPENAI_API_KEY belum diisi di backend/.env")
        if time.monotonic() < self._unreachable_until:
            raise AIError("API OpenAI tidak terjangkau beberapa saat lalu (firewall/proxy/jaringan); dicoba lagi "
                          f"otomatis setelah {UNREACHABLE_PAUSE_SECONDS} detik")
        return self.client

    def _failed(self, error: Exception, what: str) -> AIError:
        if isinstance(error, (openai.APIConnectionError, openai.APITimeoutError)):
            self._unreachable_until = time.monotonic() + UNREACHABLE_PAUSE_SECONDS
        return _wrap(error, what)

    def _chat(self, model: str, messages: list[dict], max_tokens: int, temperature: float | None, what: str):
        client = self._require()
        params: dict = {"max_completion_tokens": max_tokens}
        if temperature is not None:
            params["temperature"] = temperature
        if settings.openai_reasoning_effort:
            params["reasoning_effort"] = settings.openai_reasoning_effort
        dropped = self._dropped.setdefault(model, set())
        for name in tuple(dropped):
            replacement = _OPTIONAL_PARAMS.get(name)
            value = params.pop(name, None)
            if replacement and value is not None:
                params[replacement] = value
        for _ in range(_MAX_ADJUSTMENTS + 1):
            try:
                return client.chat.completions.create(model=model, messages=messages, **params)
            except openai.BadRequestError as e:
                name = _rejected_param(e, params)
                if name is None:
                    raise _wrap(e, what) from e
                value = params.pop(name)
                replacement = _OPTIONAL_PARAMS[name]
                if replacement and replacement not in params:
                    params[replacement] = value
                dropped.add(name)
                log.warning("Model %s menolak parameter %s; dicoba lagi tanpa parameter itu", model, name)
            except openai.OpenAIError as e:
                raise self._failed(e, what) from e
        raise AIError(f"{what} gagal: model {model} menolak terlalu banyak parameter")

    @staticmethod
    def _text(response) -> str:
        try:
            content = response.choices[0].message.content
        except (AttributeError, IndexError) as e:
            raise AIError(f"Jawaban AI tidak terbaca: {e}") from e
        if not content:
            reason = getattr(response.choices[0], "finish_reason", None)
            raise AIError(f"Jawaban AI kosong (finish_reason={reason})")
        return content.strip()

    def embed(self, text: str) -> list[float]:
        client = self._require()
        model = settings.embed_model
        params = {} if "dimensions" in self._dropped.get(model, set()) else {"dimensions": settings.embed_dimension}
        try:
            try:
                response = client.embeddings.create(model=model, input=text, **params)
            except openai.BadRequestError as e:
                # Model lama (mis. text-embedding-ada-002) atau server kompatibel tanpa pilihan dimensi
                if not params or "dimension" not in str(e).lower():
                    raise
                self._dropped.setdefault(model, set()).add("dimensions")
                log.warning("Model embedding %s tidak menerima dimensions; memakai panjang bawaan model", model)
                response = client.embeddings.create(model=model, input=text)
        except openai.OpenAIError as e:
            raise self._failed(e, "Embedding") from e
        return list(response.data[0].embedding)

    def generate(self, system_prompt: str, messages: list[dict], max_tokens: int = 512,
                 temperature: float = 0.3) -> str:
        """messages: [{"role": "user"|"assistant", "content": "..."}], diakhiri pesan user."""
        chat = [{"role": "system", "content": system_prompt}] + [
            {"role": m["role"], "content": m["content"]} for m in messages]
        return self._text(self._chat(settings.llm_model, chat, max_tokens, temperature, "Generate jawaban"))

    def read_pdf(self, system_prompt: str, pdf_bytes: bytes, instruction: str, max_tokens: int,
                 model: str | None = None) -> str:
        return self.read_pdf_usage(system_prompt, pdf_bytes, instruction, max_tokens, model=model)[0]

    def read_pdf_usage(self, system_prompt: str, pdf_bytes: bytes, instruction: str, max_tokens: int,
                       model: str | None = None) -> tuple[str, dict]:
        """Kirim PDF ke model (bagian `file`, base64) dan kembalikan teks jawaban + token yang terpakai."""
        data = base64.b64encode(pdf_bytes).decode("ascii")
        chat = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": [
                {"type": "file", "file": {"filename": "invoice.pdf", "file_data": f"data:application/pdf;base64,{data}"}},
                {"type": "text", "text": instruction},
            ]},
        ]
        response = self._chat(model or settings.reader_model, chat, max_tokens, 0.0, "Membaca PDF")
        usage = getattr(response, "usage", None)
        return self._text(response), {"input_tokens": getattr(usage, "prompt_tokens", 0) or 0,
                                      "output_tokens": getattr(usage, "completion_tokens", 0) or 0}
