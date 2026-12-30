"""Real SSE token streaming, context compression, response caching, telemetry & fallback execution."""

from __future__ import annotations

import hashlib
import json
import threading
import time
from collections import OrderedDict
from datetime import date
from typing import Any, Callable, Dict, Generator, List, Optional, Tuple

from .health import ProviderHealthStore
from .providers import build_auth_headers, get_http_client, get_provider_credentials, httpx
from .router import RouteCandidate, RoutePlan


class ResponseCache:
    """Thread-safe LRU + TTL response cache for deterministic, tool-free queries."""

    def __init__(self, max_entries: int = 128) -> None:
        self._lock = threading.RLock()
        self._max = max_entries
        self._store: OrderedDict[str, Tuple[float, Dict[str, Any]]] = OrderedDict()
        self.hits = 0
        self.misses = 0

    def make_key(self, mode: str, messages: List[Dict[str, Any]], temperature: Optional[float]) -> str:
        raw = json.dumps({"mode": mode, "messages": messages, "temp": temperature}, sort_keys=True, default=str)
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()

    def get(self, key: str) -> Optional[Dict[str, Any]]:
        now = time.time()
        with self._lock:
            entry = self._store.get(key)
            if not entry:
                self.misses += 1
                return None
            expires_at, val = entry
            if now >= expires_at:
                self._store.pop(key, None)
                self.misses += 1
                return None
            self._store.move_to_end(key)
            self.hits += 1
            return dict(val)

    def put(self, key: str, value: Dict[str, Any], ttl_seconds: int = 300) -> None:
        if ttl_seconds <= 0:
            return
        with self._lock:
            self._store[key] = (time.time() + ttl_seconds, dict(value))
            self._store.move_to_end(key)
            while len(self._store) > self._max:
                self._store.popitem(last=False)

    def stats(self) -> Dict[str, Any]:
        with self._lock:
            total = self.hits + self.misses
            return {
                "entries": len(self._store),
                "hits": self.hits,
                "misses": self.misses,
                "hitRate": round((self.hits / total) * 100.0, 1) if total else 0.0,
            }


def compress_context(messages: List[Dict[str, Any]], max_chars: int = 24000, keep_recent: int = 8) -> Tuple[List[Dict[str, Any]], bool]:
    """Compress older turns deterministically when conversation exceeds token/char budget."""
    total = sum(len(json.dumps(m.get("content"), default=str)) for m in messages)
    if total <= max_chars or len(messages) <= keep_recent + 1:
        return messages, False

    system_msgs = [m for m in messages if m.get("role") == "system"]
    conv = [m for m in messages if m.get("role") != "system"]
    if len(conv) <= keep_recent:
        return messages, False

    older = conv[:-keep_recent]
    recent = conv[-keep_recent:]

    bullets: List[str] = []
    for m in older[-16:]:
        role = m.get("role", "user").capitalize()
        c = m.get("content")
        if isinstance(c, list):
            txt = " ".join(str(p.get("text") or "") for p in c if isinstance(p, dict) and p.get("type") == "text")
            if any(isinstance(p, dict) and p.get("type") == "image_url" for p in c):
                txt = (txt + " [image attached]").strip()
        else:
            txt = str(c or "")
        txt = " ".join(txt.split())
        if len(txt) > 160:
            txt = txt[:157] + "..."
        if txt:
            bullets.append(f"- {role}: {txt}")

    digest = {
        "role": "system",
        "content": "Earlier conversation summary (auto-compressed for speed & context limits):\n" + "\n".join(bullets),
    }
    return system_msgs + [digest] + recent, True


def _build_chat_body(
    candidate: RouteCandidate,
    messages: List[Dict[str, Any]],
    stream: bool,
    web_search: bool = False,
    code_interpreter: bool = False,
    temperature: Optional[float] = None,
    free_only: bool = True,
) -> Dict[str, Any]:
    eff_msgs = list(messages)
    tools: List[Dict[str, Any]] = []
    if candidate.supports_tools:
        if web_search:
            tools.append({"type": "browser_search"})
        if code_interpreter:
            tools.append({"type": "code_interpreter"})

    if tools:
        note_parts = [f"Today's date is {date.today().isoformat()}."]
        if web_search:
            note_parts.append("Use browser_search when up-to-date information helps.")
        if code_interpreter:
            note_parts.append("Use code_interpreter for exact math or data analysis.")
        note_txt = " ".join(note_parts)
        if eff_msgs and eff_msgs[0].get("role") == "system" and isinstance(eff_msgs[0].get("content"), str):
            eff_msgs[0] = {"role": "system", "content": f"{note_txt}\n\n{eff_msgs[0]['content']}"}
        else:
            eff_msgs.insert(0, {"role": "system", "content": note_txt})

    body: Dict[str, Any] = {
        "model": candidate.model,
        "messages": eff_msgs,
        "stream": stream,
    }
    if tools:
        body["tools"] = tools
    if candidate.reasoning_effort and candidate.provider == "groq" and "gpt-oss" in candidate.model.lower():
        body["reasoning_effort"] = candidate.reasoning_effort
    if isinstance(temperature, (int, float)) and 0.0 <= float(temperature) <= 2.0:
        body["temperature"] = float(temperature)

    # OpenRouter Free Only strict enforcement: disable paid fallbacks & paid plugins
    if candidate.provider == "openrouter" and free_only:
        body["provider"] = {"allow_fallbacks": False, "max_price": {"prompt": 0, "completion": 0}}
        body["plugins"] = []
    return body


def execute_stream(
    plan: RoutePlan,
    messages: List[Dict[str, Any]],
    health: ProviderHealthStore,
    cache: Optional[ResponseCache] = None,
    web_search: bool = False,
    code_interpreter: bool = False,
    temperature: Optional[float] = None,
    stream_fn: Optional[Callable[[RouteCandidate, Dict[str, Any]], Generator[Tuple[str, Any], None, None]]] = None,
) -> Generator[Dict[str, Any], None, None]:
    """Yield structured SSE events with zero artificial delays, real TTFT/TPS & automatic fallback."""
    if plan.error or not plan.candidates:
        yield {"event": "error", "data": {"error": plan.error or "No eligible free AI provider available.", "freeOnly": plan.free_only}}
        return

    compressed_msgs, was_compressed = compress_context(messages)
    prefs = health.get_prefs()
    can_cache = bool(
        cache
        and prefs.get("cacheEnabled", True)
        and not web_search
        and not code_interpreter
        and not plan.has_images
        and (temperature is None or float(temperature) <= 0.3)
    )
    cache_key = cache.make_key(plan.mode, compressed_msgs, temperature) if (can_cache and cache) else None
    if cache_key and cache:
        hit = cache.get(cache_key)
        if hit:
            health.record_success(hit["provider"], hit["model"], latency_ms=1.0, ttft_ms=1.0, tps=None, mode=plan.mode, cache_hit=True)
            yield {
                "event": "meta",
                "data": {
                    "provider": hit["provider"],
                    "model": hit["model"],
                    "mode": plan.mode,
                    "intent": plan.effective_intent,
                    "cacheHit": True,
                    "compressed": was_compressed,
                    "reason": "Served from fast TTL cache",
                },
            }
            if hit.get("reasoning"):
                yield {"event": "reasoning", "data": {"text": hit["reasoning"]}}
            yield {"event": "delta", "data": {"text": hit["reply"]}}
            yield {
                "event": "done",
                "data": {
                    "provider": hit["provider"],
                    "model": hit["model"],
                    "reply": hit["reply"],
                    "reasoning": hit.get("reasoning"),
                    "ttftMs": 1.0,
                    "durationMs": 1.0,
                    "tps": None,
                    "usage": hit.get("usage"),
                    "cacheHit": True,
                    "compressed": was_compressed,
                    "fallbacks": [],
                },
            }
            return

    fallbacks_tried: List[Dict[str, Any]] = []
    # Deduplicate safety: once tokens are emitted to user, NEVER switch provider and duplicate answer!
    for idx, candidate in enumerate(plan.candidates):
        if idx > 0 and not health.is_available(candidate.provider):
            continue

        body = _build_chat_body(
            candidate,
            compressed_msgs,
            stream=True,
            web_search=web_search,
            code_interpreter=code_interpreter,
            temperature=temperature,
            free_only=plan.free_only,
        )
        start = time.perf_counter()
        ttft_ms: Optional[float] = None
        reply_parts: List[str] = []
        reasoning_parts: List[str] = []
        usage: Optional[Dict[str, Any]] = None
        emitted_any = False

        yield {
            "event": "meta",
            "data": {
                "provider": candidate.provider,
                "model": candidate.model,
                "mode": plan.mode,
                "intent": plan.effective_intent,
                "freeTierEligible": candidate.free_tier_eligible,
                "reason": candidate.reason,
                "compressed": was_compressed,
                "attempt": idx + 1,
                "fallbackFrom": fallbacks_tried[-1]["model"] if fallbacks_tried else None,
            },
        }

        runner = stream_fn or _default_openai_sse_stream
        try:
            failed_info: Optional[Dict[str, Any]] = None
            for ev_type, ev_val in runner(candidate, body):
                if ev_type == "delta" and ev_val:
                    if ttft_ms is None:
                        ttft_ms = (time.perf_counter() - start) * 1000.0
                    emitted_any = True
                    reply_parts.append(str(ev_val))
                    yield {"event": "delta", "data": {"text": str(ev_val)}}
                elif ev_type == "reasoning" and ev_val:
                    reasoning_parts.append(str(ev_val))
                    yield {"event": "reasoning", "data": {"text": str(ev_val)}}
                elif ev_type == "usage" and isinstance(ev_val, dict):
                    usage = ev_val
                elif ev_type == "error":
                    failed_info = ev_val if isinstance(ev_val, dict) else {"error": str(ev_val), "status": 500}
                    break

            duration_ms = (time.perf_counter() - start) * 1000.0
            if failed_info is not None:
                status_code = failed_info.get("status")
                err_msg = str(failed_info.get("error") or "Provider stream error")
                retry_after = failed_info.get("retryAfter")
                q_headers = failed_info.get("headers") or {}
                cooldown = health.record_failure(
                    candidate.provider, candidate.model, status_code, err_msg,
                    retry_after=retry_after, quota_headers=q_headers, latency_ms=duration_ms, mode=plan.mode,
                )
                if emitted_any:
                    # Do NOT replay or duplicate partial answers from a second provider
                    yield {"event": "error", "data": {"error": f"Stream interrupted: {err_msg}", "partial": True, "provider": candidate.provider, "model": candidate.model}}
                    return
                fallbacks_tried.append({"provider": candidate.provider, "model": candidate.model, "status": status_code, "error": err_msg[:140], "cooldownSec": round(cooldown, 1)})
                if idx + 1 < len(plan.candidates):
                    nxt = plan.candidates[idx + 1]
                    yield {"event": "fallback", "data": {"fromProvider": candidate.provider, "fromModel": candidate.model, "toProvider": nxt.provider, "toModel": nxt.model, "reason": err_msg[:120], "status": status_code}}
                    continue
                yield {"event": "error", "data": {"error": f"All eligible free providers failed. Last error ({candidate.provider}): {err_msg}", "fallbacks": fallbacks_tried}}
                return

            full_reply = "".join(reply_parts)
            full_reasoning = "".join(reasoning_parts) or None
            if not full_reply.strip():
                health.record_failure(candidate.provider, candidate.model, 502, "Empty response from provider", latency_ms=duration_ms, mode=plan.mode)
                fallbacks_tried.append({"provider": candidate.provider, "model": candidate.model, "status": 502, "error": "Empty response"})
                if idx + 1 < len(plan.candidates):
                    nxt = plan.candidates[idx + 1]
                    yield {"event": "fallback", "data": {"fromProvider": candidate.provider, "fromModel": candidate.model, "toProvider": nxt.provider, "toModel": nxt.model, "reason": "Empty response", "status": 502}}
                    continue
                yield {"event": "error", "data": {"error": "Provider returned an empty response.", "fallbacks": fallbacks_tried}}
                return

            comp_tokens = (usage or {}).get("completionTokens") or max(1, len(full_reply) // 4)
            gen_sec = max(0.001, (duration_ms - (ttft_ms or 0.0)) / 1000.0)
            tps = round(comp_tokens / gen_sec, 1) if duration_ms > 0 else None
            health.record_success(
                candidate.provider, candidate.model, latency_ms=duration_ms, ttft_ms=ttft_ms, tps=tps, mode=plan.mode
            )
            if cache_key and cache:
                cache.put(cache_key, {
                    "provider": candidate.provider,
                    "model": candidate.model,
                    "reply": full_reply,
                    "reasoning": full_reasoning,
                    "usage": usage,
                }, ttl_seconds=int(prefs.get("cacheTtlSeconds", 300)))

            yield {
                "event": "done",
                "data": {
                    "provider": candidate.provider,
                    "model": candidate.model,
                    "mode": plan.mode,
                    "intent": plan.effective_intent,
                    "reply": full_reply,
                    "reasoning": full_reasoning,
                    "ttftMs": round(ttft_ms, 1) if ttft_ms is not None else round(duration_ms, 1),
                    "durationMs": round(duration_ms, 1),
                    "tps": tps,
                    "usage": usage,
                    "webSearch": bool(web_search and candidate.supports_tools),
                    "codeInterpreter": bool(code_interpreter and candidate.supports_tools),
                    "cacheHit": False,
                    "compressed": was_compressed,
                    "fallbacks": fallbacks_tried,
                },
            }
            return
        except Exception as e:
            duration_ms = (time.perf_counter() - start) * 1000.0
            err_msg = str(e)[:280]
            health.record_failure(candidate.provider, candidate.model, 503, err_msg, latency_ms=duration_ms, mode=plan.mode)
            if emitted_any:
                yield {"event": "error", "data": {"error": f"Stream interrupted: {err_msg}", "partial": True}}
                return
            fallbacks_tried.append({"provider": candidate.provider, "model": candidate.model, "status": 503, "error": err_msg[:140]})
            if idx + 1 >= len(plan.candidates):
                yield {"event": "error", "data": {"error": f"All eligible free providers failed. Last error: {err_msg}", "fallbacks": fallbacks_tried}}
                return


def execute_sync(
    plan: RoutePlan,
    messages: List[Dict[str, Any]],
    health: ProviderHealthStore,
    cache: Optional[ResponseCache] = None,
    web_search: bool = False,
    code_interpreter: bool = False,
    temperature: Optional[float] = None,
    stream_fn: Optional[Callable[[RouteCandidate, Dict[str, Any]], Generator[Tuple[str, Any], None, None]]] = None,
) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    """Non-streaming wrapper around execute_stream so sync callers share identical routing, caching & failover."""
    final_data = None
    last_err = None
    for ev in execute_stream(plan, messages, health, cache=cache, web_search=web_search, code_interpreter=code_interpreter, temperature=temperature, stream_fn=stream_fn):
        if ev["event"] == "done":
            final_data = ev["data"]
        elif ev["event"] == "error":
            last_err = ev["data"].get("error", "Completion failed")
    return final_data, last_err


def _default_openai_sse_stream(candidate: RouteCandidate, body: Dict[str, Any]) -> Generator[Tuple[str, Any], None, None]:
    api_key, base_url = get_provider_credentials(candidate.provider)
    if not base_url:
        yield "error", {"status": 500, "error": f"Missing base URL for {candidate.provider}."}
        return
    headers = build_auth_headers(candidate.provider, api_key)
    url = f"{base_url}/chat/completions"

    if httpx is None:
        # Clean stdlib non-streaming fallback if httpx isn't installed
        import urllib.request
        import urllib.error
        b_copy = dict(body)
        b_copy["stream"] = False
        req = urllib.request.Request(url, data=json.dumps(b_copy).encode("utf-8"), headers=headers, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            ch = (data.get("choices") or [{}])[0].get("message") or {}
            if ch.get("reasoning"):
                yield "reasoning", str(ch["reasoning"])
            if ch.get("content"):
                yield "delta", str(ch["content"])
            if data.get("usage"):
                u = data["usage"]
                yield "usage", {"promptTokens": u.get("prompt_tokens"), "completionTokens": u.get("completion_tokens"), "totalTokens": u.get("total_tokens")}
            return
        except urllib.error.HTTPError as e:
            rh = {k.lower(): v for k, v in (e.headers.items() if e.headers else [])}
            raw = e.read().decode("utf-8", errors="replace")
            yield "error", {"status": e.code, "error": raw[:300], "retryAfter": rh.get("retry-after"), "headers": rh}
            return
        except Exception as e:
            yield "error", {"status": 503, "error": str(e)}
            return

    client = get_http_client(timeout=60.0)
    try:
        with client.stream("POST", url, headers=headers, json=body, timeout=60.0) as resp:
            rh = {k.lower(): v for k, v in resp.headers.items()}
            if resp.status_code >= 400:
                raw = resp.read().decode("utf-8", errors="replace")
                msg = raw[:300]
                try:
                    j = json.loads(raw)
                    err = j.get("error")
                    if isinstance(err, dict):
                        msg = str(err.get("message") or msg)[:300]
                    elif isinstance(err, str):
                        msg = err[:300]
                except Exception:
                    pass
                yield "error", {"status": resp.status_code, "error": msg, "retryAfter": rh.get("retry-after"), "headers": rh}
                return

            for line in resp.iter_lines():
                if not line:
                    continue
                if not line.startswith("data:"):
                    continue
                payload_str = line[5:].strip()
                if payload_str == "[DONE]":
                    break
                try:
                    chunk = json.loads(payload_str)
                except Exception:
                    continue
                choices = chunk.get("choices") or []
                if choices:
                    delta = choices[0].get("delta") or {}
                    r_txt = delta.get("reasoning") or delta.get("reasoning_content")
                    if r_txt:
                        yield "reasoning", str(r_txt)
                    c_txt = delta.get("content")
                    if c_txt:
                        yield "delta", str(c_txt)
                if isinstance(chunk.get("usage"), dict):
                    u = chunk["usage"]
                    yield "usage", {
                        "promptTokens": u.get("prompt_tokens"),
                        "completionTokens": u.get("completion_tokens"),
                        "totalTokens": u.get("total_tokens"),
                    }
    except httpx.TimeoutException:
        yield "error", {"status": 504, "error": f"{candidate.provider} stream timed out."}
    except Exception as e:
        yield "error", {"status": 503, "error": str(e)[:280]}
