"""Tahap 25: klien OpenAI tanpa internet. httpx2.MockTransport (transport bawaan SDK openai) merekam request."""
import base64
import json

import httpx2
import pytest

from app.config import settings
from app.services.ai_client import AIError
from app.services.openai_client import OpenAIClient


@pytest.fixture(autouse=True)
def _openai_settings(monkeypatch):
    monkeypatch.setattr(settings, "openai_api_key", "sk-test")
    monkeypatch.setattr(settings, "openai_base_url", "")
    monkeypatch.setattr(settings, "openai_max_retries", 0)
    monkeypatch.setattr(settings, "openai_timeout_seconds", 5)
    monkeypatch.setattr(settings, "openai_reasoning_effort", "none")
    monkeypatch.setattr(settings, "llm_model", "gpt-6-luna")
    monkeypatch.setattr(settings, "extraction_model_id", "")
    monkeypatch.setattr(settings, "embed_model", "text-embedding-3-small")
    monkeypatch.setattr(settings, "embed_dimension", 1024)


def chat_reply(text="halo", prompt_tokens=120, completion_tokens=7):
    return {"id": "c1", "object": "chat.completion", "created": 0, "model": "gpt-6-luna",
            "choices": [{"index": 0, "finish_reason": "stop",
                         "message": {"role": "assistant", "content": text}}],
            "usage": {"prompt_tokens": prompt_tokens, "completion_tokens": completion_tokens,
                      "total_tokens": prompt_tokens + completion_tokens}}


def bad_request(param, message):
    return httpx2.Response(400, json={"error": {"message": message, "type": "invalid_request_error",
                                                "param": param, "code": "unsupported_parameter"}})


def make_client(*responses):
    """Klien dengan jawaban berurutan; request yang terkirim disimpan di client.sent (body JSON)."""
    queue = list(responses)
    sent = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        sent.append({"path": request.url.path, "body": json.loads(request.content or b"{}"),
                     "auth": request.headers.get("authorization")})
        reply = queue.pop(0)
        return reply if isinstance(reply, httpx2.Response) else httpx2.Response(200, json=reply)

    client = OpenAIClient(http_client=httpx2.Client(transport=httpx2.MockTransport(handler)))
    client.sent = sent
    return client


def test_embed_sends_model_and_dimensions():
    client = make_client({"object": "list", "model": "text-embedding-3-small",
                          "data": [{"object": "embedding", "index": 0, "embedding": [0.1] * 1024}],
                          "usage": {"prompt_tokens": 2, "total_tokens": 2}})
    vector = client.embed("apa itu AMIGA")
    assert len(vector) == 1024
    body = client.sent[0]["body"]
    assert client.sent[0]["path"].endswith("/embeddings")
    assert body["model"] == "text-embedding-3-small" and body["dimensions"] == 1024 and body["input"] == "apa itu AMIGA"
    assert client.sent[0]["auth"] == "Bearer sk-test"


def test_embed_without_dimensions_support_retries_and_remembers():
    vec = {"object": "list", "model": "m", "data": [{"object": "embedding", "index": 0, "embedding": [0.2] * 1536}],
           "usage": {"prompt_tokens": 1, "total_tokens": 1}}
    client = make_client(bad_request("dimensions", "This model does not support specifying dimensions."), vec, vec)
    assert len(client.embed("a")) == 1536
    assert "dimensions" in client.sent[0]["body"] and "dimensions" not in client.sent[1]["body"]
    client.embed("b")  # panggilan berikutnya langsung tanpa dimensions
    assert "dimensions" not in client.sent[2]["body"]


def test_generate_maps_system_and_history():
    client = make_client(chat_reply("  Merah.  "))
    answer = client.generate("Jawab singkat.", [{"role": "user", "content": "warna?"},
                                                {"role": "assistant", "content": "Merah putih."},
                                                {"role": "user", "content": "satu saja"}], max_tokens=30, temperature=0)
    assert answer == "Merah."
    body = client.sent[0]["body"]
    assert client.sent[0]["path"].endswith("/chat/completions")
    assert body["model"] == "gpt-6-luna"
    assert [m["role"] for m in body["messages"]] == ["system", "user", "assistant", "user"]
    assert body["messages"][0]["content"] == "Jawab singkat."
    assert body["max_completion_tokens"] == 30 and body["reasoning_effort"] == "none" and body["temperature"] == 0


def test_reasoning_effort_not_sent_when_empty(monkeypatch):
    monkeypatch.setattr(settings, "openai_reasoning_effort", "")
    client = make_client(chat_reply())
    client.generate("s", [{"role": "user", "content": "x"}])
    assert "reasoning_effort" not in client.sent[0]["body"]


@pytest.mark.parametrize("param", ["temperature", "reasoning_effort"])
def test_generate_retries_without_rejected_param(param):
    client = make_client(bad_request(param, f"Unsupported parameter: '{param}' is not supported with this model."),
                         chat_reply("ok"), chat_reply("lagi"))
    assert client.generate("s", [{"role": "user", "content": "x"}]) == "ok"
    assert param in client.sent[0]["body"] and param not in client.sent[1]["body"]
    client.generate("s", [{"role": "user", "content": "y"}])
    assert param not in client.sent[2]["body"]  # diingat per model, tidak dicoba lagi


def test_max_completion_tokens_falls_back_to_max_tokens():
    """Server kompatibel OpenAI yang lama hanya mengenal max_tokens."""
    client = make_client(bad_request(None, "Unrecognized request argument supplied: max_completion_tokens"),
                         chat_reply("ok"))
    assert client.generate("s", [{"role": "user", "content": "x"}], max_tokens=50) == "ok"
    body = client.sent[1]["body"]
    assert "max_completion_tokens" not in body and body["max_tokens"] == 50


def test_other_bad_request_is_not_retried():
    client = make_client(httpx2.Response(400, json={"error": {"message": "Invalid messages", "param": "messages"}}))
    with pytest.raises(AIError):
        client.generate("s", [{"role": "user", "content": "x"}])
    assert len(client.sent) == 1


def test_read_pdf_usage_sends_pdf_and_returns_tokens(monkeypatch):
    client = make_client(chat_reply('{"vendor_name": "PT A"}', 900, 40), chat_reply("{}"))
    pdf = b"%PDF-1.4 contoh"
    text, usage = client.read_pdf_usage("sistem", pdf, "baca invoice", max_tokens=400)
    assert text == '{"vendor_name": "PT A"}' and usage == {"input_tokens": 900, "output_tokens": 40}
    body = client.sent[0]["body"]
    assert body["model"] == "gpt-6-luna" and body["temperature"] == 0
    parts = body["messages"][1]["content"]
    assert parts[0]["type"] == "file"
    data = parts[0]["file"]["file_data"]
    assert data.startswith("data:application/pdf;base64,")
    assert base64.b64decode(data.split(",", 1)[1]) == pdf
    assert parts[1] == {"type": "text", "text": "baca invoice"}

    monkeypatch.setattr(settings, "extraction_model_id", "gpt-5.4-mini")
    client.read_pdf_usage("s", pdf, "x", max_tokens=10)
    assert client.sent[1]["body"]["model"] == "gpt-5.4-mini"


def test_read_pdf_explicit_model_wins():
    client = make_client(chat_reply("{}"))
    client.read_pdf("s", b"%PDF-", "x", max_tokens=10, model="gpt-5.4-nano")
    assert client.sent[0]["body"]["model"] == "gpt-5.4-nano"


@pytest.mark.parametrize("status, hint", [(401, "OPENAI_API_KEY"), (429, "kuota"), (404, "nama model"),
                                          (500, "ditolak")])
def test_api_errors_become_ai_error(status, hint):
    client = make_client(httpx2.Response(status, json={"error": {"message": "x"}}))
    with pytest.raises(AIError, match=hint):
        client.generate("s", [{"role": "user", "content": "x"}])


def test_connection_error_becomes_ai_error():
    def handler(request):
        raise httpx2.ConnectError("diblokir firewall")
    client = OpenAIClient(http_client=httpx2.Client(transport=httpx2.MockTransport(handler)))
    with pytest.raises(AIError, match="firewall"):
        client.embed("x")


def test_after_connection_error_calls_fail_fast_then_retry(monkeypatch):
    calls = []

    def handler(request):
        calls.append(request.url.path)
        raise httpx2.ConnectError("diblokir firewall")
    client = OpenAIClient(http_client=httpx2.Client(transport=httpx2.MockTransport(handler)))
    with pytest.raises(AIError):
        client.read_pdf_usage("s", b"%PDF-", "x", 10)
    # Panggilan berikutnya tidak menunggu jaringan lagi selama jeda
    with pytest.raises(AIError, match="tidak terjangkau"):
        client.read_pdf_usage("s", b"%PDF-", "x", 10)
    with pytest.raises(AIError, match="tidak terjangkau"):
        client.embed("x")
    assert len(calls) == 1
    # Setelah jeda lewat, dicoba lagi
    client._unreachable_until = 0
    with pytest.raises(AIError, match="firewall"):
        client.embed("x")
    assert len(calls) == 2


def test_api_error_other_than_network_does_not_pause():
    client = make_client(httpx2.Response(429, json={"error": {"message": "x"}}), chat_reply("ok"))
    with pytest.raises(AIError, match="kuota"):
        client.generate("s", [{"role": "user", "content": "x"}])
    assert client.generate("s", [{"role": "user", "content": "x"}]) == "ok"


def test_empty_answer_is_ai_error():
    client = make_client(chat_reply(""))
    with pytest.raises(AIError, match="kosong"):
        client.generate("s", [{"role": "user", "content": "x"}])


def test_missing_key_raises_on_call_not_on_start(monkeypatch):
    monkeypatch.setattr(settings, "openai_api_key", "")
    client = OpenAIClient()
    with pytest.raises(AIError, match="OPENAI_API_KEY"):
        client.generate("s", [{"role": "user", "content": "x"}])


def test_base_url_is_used(monkeypatch):
    monkeypatch.setattr(settings, "openai_base_url", "https://gateway.kantor.test/v1")
    client = make_client(chat_reply())
    client.generate("s", [{"role": "user", "content": "x"}])
    assert client.sent[0]["path"] == "/v1/chat/completions"
    assert str(client.client.base_url).startswith("https://gateway.kantor.test/v1")
