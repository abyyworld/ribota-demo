"""Talks to any OpenAI-compatible chat endpoint. Ours is an open model on Modal."""

import json
import re
import time

import httpx

from . import config


class LLMError(Exception):
    pass


_client = None


def configured():
    return bool(config.LLM_BASE_URL)


def _http():
    global _client
    if _client is None:
        _client = httpx.AsyncClient(timeout=httpx.Timeout(40.0, connect=6.0))
    return _client


def _parse_json(text):
    text = text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```[a-zA-Z]*\n?", "", text)
        text = re.sub(r"\n?```$", "", text)
    try:
        return json.loads(text)
    except Exception:
        m = re.search(r"\{.*\}", text, re.S)
        if m:
            return json.loads(m.group(0))
        raise


async def chat_json(system, messages, schema, name="answer", max_tokens=900, temperature=0.2, server=None):
    """One model call that must return JSON matching `schema`. Returns (data, meta)."""
    base, key, model = server or (config.LLM_BASE_URL, config.LLM_API_KEY, config.LLM_MODEL)
    if not base:
        raise LLMError("No model endpoint configured (LLM_BASE_URL).")
    body = {
        "model": model,
        "messages": [{"role": "system", "content": system}] + messages,
        "max_tokens": max_tokens,
        "temperature": temperature,
        "response_format": {"type": "json_schema", "json_schema": {"name": name, "schema": schema, "strict": True}},
        # Answer directly: the agents show their reasoning in the JSON itself.
        "chat_template_kwargs": {"enable_thinking": False},
    }
    headers = {"Authorization": f"Bearer {key}"} if key else {}
    t0 = time.time()
    last = None
    for attempt in range(2):
        try:
            r = await _http().post(f"{base}/chat/completions", headers=headers, json=body)
            if r.status_code != 200:
                raise LLMError(f"model endpoint returned {r.status_code}: {r.text[:300]}")
            msg = r.json()["choices"][0]["message"]
            data = _parse_json(msg.get("content") or "")
            usage = r.json().get("usage") or {}
            return data, dict(ms=int((time.time() - t0) * 1000), tokens=usage.get("completion_tokens"))
        except (httpx.HTTPError, json.JSONDecodeError, KeyError, LLMError) as e:
            last = e
    raise LLMError(str(last))


_last = (0.0, None)


async def ping():
    """Cheap health check. The answer is kept for 15 seconds."""
    global _last
    if time.time() - _last[0] < 15 and _last[1]:
        return _last[1]
    if not configured():
        return dict(ok=False, why="not configured")
    headers = {"Authorization": f"Bearer {config.LLM_API_KEY}"} if config.LLM_API_KEY else {}
    try:
        r = await _http().get(f"{config.LLM_BASE_URL}/models", headers=headers, timeout=4.0)
        out = dict(ok=r.status_code == 200, why="" if r.status_code == 200 else f"http {r.status_code}")
    except Exception as e:
        out = dict(ok=False, why=type(e).__name__)
    _last = (time.time(), out)
    return out
