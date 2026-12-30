import base64
import io
import json
import mimetypes
import os
import random
import socket
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

from openai import OpenAI

from pulse_platform import (
    INTELLIGENCE_MODES,
    PROVIDER_SPECS,
    ModelRegistry,
    ProviderHealthStore,
    ResponseCache,
    SmartRouter,
    VoiceEngine,
    execute_stream,
    execute_sync,
    get_provider_credentials,
    is_provider_env_configured,
)
from pulse_platform.providers import (
    build_auth_headers,
    get_app_env,
    http_json_request,
    is_trial_gate_open,
    mask_env_presence,
)

# Public deployment: read API keys ONLY from environment variables (never hardcoded)
API_KEY = os.environ.get("GROQ_API_KEY", "").strip()
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
BASE_URL = os.environ.get("GROQ_BASE_URL", "https://api.groq.com/openai/v1")

# Preserve existing Groq SDK client when GROQ_API_KEY is configured
client = OpenAI(api_key=API_KEY, base_url=BASE_URL) if API_KEY else None

# Initialize Pulse AI Multi-Provider Platform
HEALTH = ProviderHealthStore()
REGISTRY = ModelRegistry(HEALTH, ttl_seconds=900)
ROUTER = SmartRouter(REGISTRY, HEALTH)
CACHE = ResponseCache(max_entries=128)
VOICE = VoiceEngine(REGISTRY)

DEFAULT_MODEL = "openai/gpt-oss-120b"
MODELS = [
    {
        "id": "__fusion__",
        "provider": "fusion",
        "name": "Best of All (Fusion)",
        "shortName": "fusion",
        "contextWindow": "Multi",
        "description": "Queries Groq + Gemini (plus OpenAI/Claude/OpenRouter if eligible) in parallel and synthesizes the single best answer.",
        "capabilities": ["reasoning", "web", "fast"],
        "supportsTools": True,
        "supportsVision": False,
        "supportsReasoningEffort": False,
        "badge": "Best",
    },
    {
        "id": "openai/gpt-oss-120b",
        "provider": "groq",
        "name": "GPT OSS 120B",
        "shortName": "gpt-oss-120b",
        "contextWindow": "131K",
        "description": "Flagship reasoning model with Web Search & Code Interpreter.",
        "capabilities": ["reasoning", "web", "code"],
        "supportsTools": True,
        "supportsVision": False,
        "supportsReasoningEffort": True,
        "badge": "Flagship",
    },
    {
        "id": "gemini-3.8-flash",
        "provider": "gemini",
        "name": "Gemini 3.8 Flash",
        "shortName": "gemini-3.8-flash",
        "contextWindow": "1M",
        "description": "Google's fast flagship multimodal model with Vision & reasoning.",
        "capabilities": ["vision", "reasoning", "fast"],
        "supportsTools": False,
        "supportsVision": True,
        "supportsReasoningEffort": False,
        "badge": "Gemini",
    },
    {
        "id": "gemini-3.5-flash-lite",
        "provider": "gemini",
        "name": "Gemini 3.5 Flash-Lite",
        "shortName": "gemini-3.5-flash-lite",
        "contextWindow": "1M",
        "description": "Ultra-fast Google multimodal model with Vision.",
        "capabilities": ["fast", "vision"],
        "supportsTools": False,
        "supportsVision": True,
        "supportsReasoningEffort": False,
        "badge": "Fast",
    },
    {
        "id": "qwen/qwen3.8-27b",
        "provider": "groq",
        "name": "Qwen 3.8 27B Vision",
        "shortName": "qwen3.8-27b",
        "contextWindow": "131K",
        "description": "Multimodal vision model for analyzing images, screenshots, and code.",
        "capabilities": ["vision", "reasoning"],
        "supportsTools": False,
        "supportsVision": True,
        "supportsReasoningEffort": False,
        "badge": "Vision",
    },
    {
        "id": "openai/gpt-oss-20b",
        "provider": "groq",
        "name": "GPT OSS 20B",
        "shortName": "gpt-oss-20b",
        "contextWindow": "131K",
        "description": "Ultra-fast reasoning model with Web Search & Code Interpreter.",
        "capabilities": ["fast", "reasoning", "web", "code"],
        "supportsTools": True,
        "supportsVision": False,
        "supportsReasoningEffort": True,
        "badge": "Fast",
    },
]
MODEL_MAP = {m["id"]: m for m in MODELS}

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"


def detect_lan_ip():
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
    except OSError:
        return None


def _background_discover():
    try:
        REGISTRY.discover_all()
    except Exception:
        pass


def build_providers_payload():
    """Return full non-secret status for all 8 providers (never exposes API keys!)."""
    prefs = HEALTH.get_prefs()
    items = []
    for pid, spec in PROVIDER_SPECS.items():
        configured = is_provider_env_configured(pid)
        gate_ok, gate_msg = is_trial_gate_open(pid)
        snap = HEALTH.get_provider_snapshot(pid)
        disc = REGISTRY.get_discovery_status(pid)
        models = REGISTRY.get_provider_models(pid)
        free_models = [m for m in models if m.get("freeTierEligible")]
        enabled = HEALTH.is_provider_enabled(pid)

        if not configured:
            status = "disconnected"
        elif not gate_ok:
            status = "restricted"
        elif snap["circuitState"] == "open":
            status = "cooldown"
        elif disc.get("error"):
            status = "error"
        else:
            status = "connected"

        items.append({
            "id": pid,
            "name": spec.name,
            "description": spec.description,
            "docsUrl": spec.docs_url,
            "envKeyName": spec.env_key or "OLLAMA_BASE_URL",
            "credentialStatus": mask_env_presence(pid),
            "configured": configured,
            "gateAllowed": gate_ok,
            "gateMessage": gate_msg,
            "enabled": enabled,
            "priority": HEALTH.get_provider_priority(pid),
            "defaultModel": HEALTH.get_provider_default_model(pid),
            "freeTierPolicy": spec.free_tier_policy,
            "notes": spec.notes,
            "status": status,
            "circuitState": snap["circuitState"],
            "cooldownRemainingSec": snap["cooldownRemainingSec"],
            "lastSuccessAt": snap["lastSuccessAt"],
            "lastError": snap["lastError"],
            "lastErrorCode": snap["lastErrorCode"],
            "avgLatencyMs": snap["avgLatencyMs"],
            "avgTtftMs": snap["avgTtftMs"],
            "avgTps": snap["avgTps"],
            "errorRate": snap["errorRate"],
            "totalRequests": snap["totalRequests"],
            "totalRateLimits": snap["totalRateLimits"],
            "quota": snap["quota"],
            "discovery": disc,
            "modelCount": len(models),
            "freeModelCount": len(free_models),
            "models": models[:60],
        })

    items.sort(key=lambda x: x["priority"])
    return {
        "env": get_app_env(),
        "freeOnly": bool(prefs.get("freeOnly", True)),
        "autoFallback": bool(prefs.get("autoFallback", True)),
        "maxFallbacks": int(prefs.get("maxFallbacks", 4)),
        "multiModelEnabled": bool(prefs.get("multiModelEnabled", True)),
        "cacheEnabled": bool(prefs.get("cacheEnabled", True)),
        "cacheTtlSeconds": int(prefs.get("cacheTtlSeconds", 300)),
        "providers": items,
        "modes": INTELLIGENCE_MODES,
    }


def _test_provider_connection(provider_id):
    spec = PROVIDER_SPECS.get(provider_id)
    if not spec:
        return 404, {"ok": False, "error": f"Unknown provider '{provider_id}'."}
    if not is_provider_env_configured(provider_id):
        return 200, {
            "ok": False,
            "provider": provider_id,
            "status": "disconnected",
            "error": f"Missing required server environment variable: {spec.env_key or 'OLLAMA_BASE_URL'}",
        }
    gate_ok, gate_msg = is_trial_gate_open(provider_id)
    if not gate_ok:
        return 200, {
            "ok": False,
            "provider": provider_id,
            "status": "restricted",
            "error": gate_msg,
        }

    t0 = time.perf_counter()
    disc = REGISTRY.discover_provider(provider_id, timeout=12.0)
    latency_ms = round((time.perf_counter() - t0) * 1000.0, 1)
    if disc.get("ok"):
        HEALTH.reset_provider(provider_id)
        HEALTH.record_success(provider_id, "health-check", latency_ms=latency_ms, ttft_ms=latency_ms, mode="test")
        models = REGISTRY.get_provider_models(provider_id)
        free_count = sum(1 for m in models if m.get("freeTierEligible"))
        return 200, {
            "ok": True,
            "provider": provider_id,
            "status": "connected",
            "latencyMs": latency_ms,
            "modelCount": len(models),
            "freeModelCount": free_count,
            "message": f"Connected to {spec.name} ({len(models)} models discovered, {free_count} free-eligible).",
        }
    return 200, {
        "ok": False,
        "provider": provider_id,
        "status": disc.get("status", "error"),
        "latencyMs": latency_ms,
        "error": disc.get("error") or "Connection test failed.",
    }


def _normalize_messages(payload):
    raw_messages = payload.get("messages")
    if not isinstance(raw_messages, list) or not raw_messages:
        single = payload.get("message")
        if isinstance(single, str) and single.strip():
            raw_messages = [{"role": "user", "content": single.strip()}]
        else:
            return []
    allowed_roles = {"system", "user", "assistant"}
    messages = []
    for item in raw_messages:
        if not isinstance(item, dict):
            continue
        role = item.get("role")
        content = item.get("content")
        if role not in allowed_roles:
            continue
        if isinstance(content, str) and content.strip():
            messages.append({"role": role, "content": content})
        elif isinstance(content, list) and content:
            messages.append({"role": role, "content": content})
    return messages


def call_anthropic(api_key, model, messages, temperature=None):
    system_parts = []
    conv = []
    for m in messages:
        role = m.get("role")
        content = m.get("content")
        if role == "system" and isinstance(content, str):
            system_parts.append(content)
            continue
        if role not in ("user", "assistant"):
            continue
        if isinstance(content, list):
            blocks = []
            for part in content:
                if not isinstance(part, dict):
                    continue
                if part.get("type") == "text":
                    blocks.append({"type": "text", "text": part.get("text", "")})
                elif part.get("type") == "image_url":
                    url = (part.get("image_url") or {}).get("url", "")
                    if url.startswith("data:") and ";base64," in url:
                        header, b64 = url.split(";base64,", 1)
                        media_type = header[5:] or "image/jpeg"
                        blocks.append({
                            "type": "image",
                            "source": {"type": "base64", "media_type": media_type, "data": b64},
                        })
            conv.append({"role": role, "content": blocks or [{"type": "text", "text": ""}]})
        else:
            conv.append({"role": role, "content": str(content)})

    body = {"model": model, "max_tokens": 4096, "messages": conv}
    if system_parts:
        body["system"] = "\n\n".join(system_parts)
    if isinstance(temperature, (int, float)) and 0.0 <= float(temperature) <= 1.0:
        body["temperature"] = float(temperature)

    req = urllib.request.Request(
        "https://api.anthropic.com/v1/messages",
        data=json.dumps(body).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=120) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    reply = "".join(b.get("text", "") for b in data.get("content", []) if b.get("type") == "text")
    u = data.get("usage") or {}
    return {
        "reply": reply,
        "reasoning": None,
        "model": model,
        "provider": "anthropic",
        "webSearch": False,
        "codeInterpreter": False,
        "usage": {
            "promptTokens": u.get("input_tokens"),
            "completionTokens": u.get("output_tokens"),
            "totalTokens": (u.get("input_tokens") or 0) + (u.get("output_tokens") or 0) or None,
        },
    }


def call_openai_compatible(base_url, api_key, model, messages, temperature=None, provider="custom"):
    ext_client = OpenAI(api_key=api_key, base_url=base_url.rstrip("/"))
    kwargs = {"messages": messages, "model": model}
    if isinstance(temperature, (int, float)) and 0.0 <= float(temperature) <= 2.0:
        kwargs["temperature"] = float(temperature)
    resp = ext_client.chat.completions.create(**kwargs)
    msg = resp.choices[0].message
    usage_obj = getattr(resp, "usage", None)
    return {
        "reply": msg.content or "",
        "reasoning": getattr(msg, "reasoning", None),
        "model": model,
        "provider": provider,
        "webSearch": False,
        "codeInterpreter": False,
        "usage": {
            "promptTokens": getattr(usage_obj, "prompt_tokens", None),
            "completionTokens": getattr(usage_obj, "completion_tokens", None),
            "totalTokens": getattr(usage_obj, "total_tokens", None),
        } if usage_obj else None,
    }


def get_completion(
    messages,
    model=DEFAULT_MODEL,
    web_search=False,
    code_interpreter=False,
    reasoning_effort=None,
    temperature=None,
    provider="groq",
    provider_api_key=None,
    provider_base_url=None,
    mode=None,
):
    # Route through Pulse Smart Router when a pulse-* intelligence mode is requested
    if mode and str(mode).startswith("pulse-"):
        plan = ROUTER.plan(
            messages,
            mode=str(mode),
            web_search=web_search,
            code_interpreter=code_interpreter,
            reasoning_effort=reasoning_effort,
        )
        return execute_sync(
            plan,
            messages,
            HEALTH,
            cache=CACHE,
            web_search=web_search,
            code_interpreter=code_interpreter,
            temperature=temperature,
        )

    if provider == "anthropic":
        if HEALTH.get_prefs().get("freeOnly", True) and not provider_api_key:
            return None, "Free Only mode blocked paid Anthropic endpoint. Turn off Free Only or use a free provider."
        key = (provider_api_key or os.environ.get("ANTHROPIC_API_KEY", "")).strip()
        if not key:
            return None, "Anthropic API key required for Claude. Add it in Settings → Providers."
        try:
            return call_anthropic(key, model, messages, temperature=temperature), None
        except urllib.error.HTTPError as e:
            return None, f"Anthropic error ({e.code}): {e.read().decode('utf-8', errors='replace')}"
        except Exception as e:
            return None, f"Anthropic error: {e}"

    if provider in ("openai", "gemini", "custom", "openrouter", "cloudflare", "nvidia", "cohere", "cerebras", "ollama"):
        if provider in ("openrouter", "cloudflare", "nvidia", "cohere", "cerebras", "ollama") and not provider_api_key:
            plan = ROUTER.plan(
                messages,
                mode="manual",
                manual_provider=provider,
                manual_model=model,
                web_search=web_search,
                code_interpreter=code_interpreter,
                reasoning_effort=reasoning_effort,
            )
            return execute_sync(plan, messages, HEALTH, cache=CACHE, web_search=web_search, code_interpreter=code_interpreter, temperature=temperature)

        env_map = {"openai": "OPENAI_API_KEY", "gemini": "GEMINI_API_KEY", "custom": "CUSTOM_API_KEY"}
        fallback_map = {"openai": "", "gemini": GEMINI_API_KEY, "custom": ""}
        url_map = {
            "openai": "https://api.openai.com/v1",
            "gemini": "https://generativelanguage.googleapis.com/v1beta/openai",
            "custom": (provider_base_url or os.environ.get("CUSTOM_BASE_URL", "")).strip(),
        }
        key = (provider_api_key or os.environ.get(env_map.get(provider, ""), "") or fallback_map.get(provider, "")).strip()
        base = url_map.get(provider, "")
        if not key:
            return None, f"API key required for {provider}. Add it in server environment variables or Settings → Providers."
        if not base:
            return None, "Custom Base URL required. Add it in Settings → Providers."
        t0 = time.perf_counter()
        try:
            res = call_openai_compatible(base, key, model, messages, temperature=temperature, provider=provider)
            HEALTH.record_success(provider, model, latency_ms=(time.perf_counter() - t0) * 1000.0)
            return res, None
        except Exception as e:
            HEALTH.record_failure(provider, model, 503, str(e), latency_ms=(time.perf_counter() - t0) * 1000.0)
            if provider == "gemini" and model != "gemini-2.5-flash":
                try:
                    fb = call_openai_compatible(base, key, "gemini-2.5-flash", messages, temperature=temperature, provider=provider)
                    fb["fallbackFrom"] = model
                    return fb, None
                except Exception:
                    pass
            return None, f"{provider} error: {e}"

    if client is None:
        return None, "GROQ_API_KEY is not set on the server. Add it in your hosting dashboard's Environment Variables."

    model_info = MODEL_MAP.get(model)
    if model_info is None:
        model = DEFAULT_MODEL
        model_info = MODEL_MAP[DEFAULT_MODEL]

    effective_messages = list(messages)
    tools = []

    if model_info["supportsTools"]:
        if web_search:
            tools.append({"type": "browser_search"})
        if code_interpreter:
            tools.append({"type": "code_interpreter"})

    if tools:
        notes = [f"Today's date is {date.today().isoformat()}."]
        if web_search and model_info["supportsTools"]:
            notes.append("Use the browser_search tool when needed to provide up-to-date, accurate answers.")
        if code_interpreter and model_info["supportsTools"]:
            notes.append("Use the code_interpreter tool when exact computation or data analysis helps.")
        note_text = " ".join(notes)

        if (
            effective_messages
            and effective_messages[0].get("role") == "system"
            and isinstance(effective_messages[0].get("content"), str)
        ):
            effective_messages[0] = {
                "role": "system",
                "content": f"{note_text}\n\n{effective_messages[0]['content']}",
            }
        else:
            effective_messages.insert(0, {"role": "system", "content": note_text})

    t0 = time.perf_counter()
    try:
        kwargs = {
            "messages": effective_messages,
            "model": model,
        }
        if tools:
            kwargs["tools"] = tools
        if model_info["supportsReasoningEffort"] and reasoning_effort in ("low", "medium", "high"):
            kwargs["reasoning_effort"] = reasoning_effort
        if isinstance(temperature, (int, float)) and 0.0 <= float(temperature) <= 2.0:
            kwargs["temperature"] = float(temperature)

        response = client.chat.completions.create(**kwargs)
        lat = (time.perf_counter() - t0) * 1000.0
        msg = response.choices[0].message
        reply = msg.content or ""
        reasoning = getattr(msg, "reasoning", None)
        usage_obj = getattr(response, "usage", None)
        usage = None
        if usage_obj is not None:
            usage = {
                "promptTokens": getattr(usage_obj, "prompt_tokens", None),
                "completionTokens": getattr(usage_obj, "completion_tokens", None),
                "totalTokens": getattr(usage_obj, "total_tokens", None),
            }
        comp_tok = (usage or {}).get("completionTokens") or max(1, len(reply) // 4)
        tps = round(comp_tok / max(0.001, lat / 1000.0), 1)
        HEALTH.record_success("groq", model, latency_ms=lat, ttft_ms=lat, tps=tps, mode="legacy")
        return {
            "reply": reply,
            "reasoning": reasoning if isinstance(reasoning, str) else None,
            "model": model,
            "provider": "groq",
            "durationMs": round(lat, 1),
            "tps": tps,
            "webSearch": bool(web_search and model_info["supportsTools"]),
            "codeInterpreter": bool(code_interpreter and model_info["supportsTools"]),
            "usage": usage,
        }, None
    except Exception as e:
        HEALTH.record_failure("groq", model, 503, str(e), latency_ms=(time.perf_counter() - t0) * 1000.0)
        return None, f"An error occurred during completion: {e}"


class ChatHandler(BaseHTTPRequestHandler):
    def _send_json(self, status_code, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self, max_bytes=20 * 1024 * 1024):
        try:
            content_length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return None, "Invalid Content-Length header"
        if content_length <= 0 or content_length > max_bytes:
            return None, "Invalid request body size"
        raw_body = self.rfile.read(content_length)
        try:
            return json.loads(raw_body.decode("utf-8")), None
        except (UnicodeDecodeError, json.JSONDecodeError):
            return None, "Invalid JSON payload"

    def _serve_static(self, rel_path, head_only=False):
        target = (STATIC_DIR / rel_path).resolve()
        try:
            target.relative_to(STATIC_DIR.resolve())
        except ValueError:
            self._send_json(403, {"error": "Forbidden"})
            return

        if not target.is_file():
            target = STATIC_DIR / "index.html"
            if not target.is_file():
                self._send_json(404, {"error": "Not found"})
                return

        content_type, _ = mimetypes.guess_type(str(target))
        if not content_type:
            content_type = "application/octet-stream"
        if content_type.startswith("text/") or content_type in (
            "application/javascript",
            "application/json",
            "image/svg+xml",
        ):
            content_type = f"{content_type}; charset=utf-8"

        data = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        if not head_only:
            self.wfile.write(data)

    def do_HEAD(self):
        parsed = urlparse(self.path)
        path = parsed.path
        if path == "/api/health":
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.end_headers()
            return
        clean = "index.html" if path in ("/", "") else path[len("/static/"):] if path.startswith("/static/") else path.lstrip("/")
        self._serve_static(clean, head_only=True)

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path

        if path == "/api/health":
            port = self.server.server_address[1]
            lan_ip = detect_lan_ip()
            connected = [pid for pid in PROVIDER_SPECS if is_provider_env_configured(pid) and is_trial_gate_open(pid)[0]]
            self._send_json(
                200,
                {
                    "status": "ok",
                    "model": DEFAULT_MODEL,
                    "port": port,
                    "lanIp": lan_ip,
                    "localUrl": f"http://127.0.0.1:{port}",
                    "lanUrl": f"http://{lan_ip}:{port}" if lan_ip else None,
                    "geminiReady": bool(GEMINI_API_KEY),
                    "groqReady": bool(API_KEY),
                    "connectedProviders": connected,
                    "freeOnly": bool(HEALTH.get_prefs().get("freeOnly", True)),
                    "streaming": True,
                    "engine": "python",
                    "version": "2.0",
                },
            )
            return

        if path == "/api/models":
            discovered = REGISTRY.get_all_models(include_unavailable=False, refresh_if_stale=False)
            self._send_json(200, {
                "models": MODELS,
                "discoveredModels": discovered,
                "modes": INTELLIGENCE_MODES,
                "defaultModel": DEFAULT_MODEL,
                "freeOnly": bool(HEALTH.get_prefs().get("freeOnly", True)),
            })
            return

        if path == "/api/providers":
            self._send_json(200, build_providers_payload())
            return

        if path == "/api/telemetry":
            self._send_json(200, HEALTH.get_telemetry_summary(cache_stats=CACHE.stats()))
            return

        if path == "/api/voice/capabilities":
            free_only = bool(HEALTH.get_prefs().get("freeOnly", True))
            self._send_json(200, VOICE.get_capabilities(free_only=free_only))
            return

        if path == "/" or path == "":
            self._serve_static("index.html")
            return

        if path.startswith("/static/"):
            self._serve_static(path[len("/static/"):])
            return

        clean = path.lstrip("/")
        if (STATIC_DIR / clean).is_file():
            self._serve_static(clean)
            return

        self._serve_static("index.html")

    def do_PATCH(self):
        parsed = urlparse(self.path)
        if parsed.path != "/api/providers":
            self._send_json(404, {"error": "Not found"})
            return
        payload, err = self._read_json(max_bytes=256 * 1024)
        if err:
            self._send_json(400, {"error": err})
            return
        HEALTH.update_prefs(payload or {})
        self._send_json(200, build_providers_payload())

    def do_POST(self):
        parsed = urlparse(self.path)
        path = parsed.path

        if path == "/api/chat/stream":
            self._handle_chat_stream()
            return
        if path == "/api/providers/discover":
            res = REGISTRY.discover_all()
            self._send_json(200, {"ok": True, "discovery": res, "state": build_providers_payload()})
            return
        if path.startswith("/api/providers/") and path.endswith("/test"):
            pid = path[len("/api/providers/"):-len("/test")].strip("/")
            status, body = _test_provider_connection(pid)
            self._send_json(status, body)
            return
        if path == "/api/route/preview":
            self._handle_route_preview()
            return
        if path == "/api/embeddings":
            self._handle_embeddings()
            return
        if path == "/api/voice/tts":
            self._handle_voice_tts()
            return
        if path == "/api/image":
            self._handle_image()
            return
        if path == "/api/transcribe":
            self._handle_transcribe()
            return
        if path == "/api/fusion":
            self._handle_fusion()
            return
        if path != "/api/chat":
            self._send_json(404, {"error": "Not found"})
            return

        payload, err = self._read_json()
        if err:
            self._send_json(400, {"error": err})
            return
        messages = _normalize_messages(payload)
        if not messages:
            self._send_json(400, {"error": "No valid messages to send."})
            return

        model = payload.get("model") or DEFAULT_MODEL
        mode = payload.get("mode")
        web_search = bool(payload.get("webSearch", False))
        code_interpreter = bool(payload.get("codeInterpreter", False))
        reasoning_effort = payload.get("reasoningEffort")
        temperature = payload.get("temperature")

        provider = (payload.get("provider") or "groq").strip().lower()
        provider_api_key = payload.get("providerApiKey")
        provider_base_url = payload.get("providerBaseUrl")

        result, error = get_completion(
            messages,
            model=model,
            web_search=web_search,
            code_interpreter=code_interpreter,
            reasoning_effort=reasoning_effort,
            temperature=temperature,
            provider=provider,
            provider_api_key=provider_api_key,
            provider_base_url=provider_base_url,
            mode=mode,
        )
        if error is not None:
            self._send_json(500, {"error": error})
            return

        self._send_json(200, result)

    def _handle_route_preview(self):
        payload, err = self._read_json(max_bytes=512 * 1024)
        if err:
            self._send_json(400, {"error": err})
            return
        messages = _normalize_messages(payload) or [{"role": "user", "content": "Hello"}]
        plan = ROUTER.plan(
            messages,
            mode=payload.get("mode") or "pulse-auto",
            manual_provider=payload.get("provider"),
            manual_model=payload.get("model"),
            web_search=bool(payload.get("webSearch", False)),
            code_interpreter=bool(payload.get("codeInterpreter", False)),
            reasoning_effort=payload.get("reasoningEffort"),
        )
        self._send_json(200, plan.to_dict())

    def _handle_chat_stream(self):
        payload, err = self._read_json()
        if err:
            self._send_json(400, {"error": err})
            return
        messages = _normalize_messages(payload)
        if not messages:
            self._send_json(400, {"error": "No valid messages to send."})
            return

        mode = payload.get("mode") or "pulse-auto"
        web_search = bool(payload.get("webSearch", False))
        code_interpreter = bool(payload.get("codeInterpreter", False))
        reasoning_effort = payload.get("reasoningEffort")
        temperature = payload.get("temperature")

        plan = ROUTER.plan(
            messages,
            mode=mode,
            manual_provider=payload.get("provider"),
            manual_model=payload.get("model"),
            web_search=web_search,
            code_interpreter=code_interpreter,
            reasoning_effort=reasoning_effort,
        )

        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache, no-store")
        self.send_header("X-Accel-Buffering", "no")
        self.send_header("Connection", "close")
        self.end_headers()

        def emit(event_name, data):
            frame = f"event: {event_name}\ndata: {json.dumps(data)}\n\n".encode("utf-8")
            self.wfile.write(frame)
            self.wfile.flush()

        try:
            for ev in execute_stream(
                plan,
                messages,
                HEALTH,
                cache=CACHE,
                web_search=web_search,
                code_interpreter=code_interpreter,
                temperature=temperature,
            ):
                emit(ev["event"], ev["data"])
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception as e:
            try:
                emit("error", {"error": str(e)[:300]})
            except Exception:
                pass

    def _handle_embeddings(self):
        payload, err = self._read_json(max_bytes=512 * 1024)
        if err:
            self._send_json(400, {"error": err})
            return
        texts = payload.get("input")
        if isinstance(texts, str):
            texts = [texts]
        if not isinstance(texts, list) or not texts:
            self._send_json(400, {"error": "Provide non-empty 'input' text or list."})
            return

        # Prefer Cloudflare Workers AI, then Gemini, then Ollama
        if is_provider_env_configured("cloudflare"):
            key, base = get_provider_credentials("cloudflare")
            code, _, data, e = http_json_request(
                "POST",
                f"{base}/embeddings",
                headers=build_auth_headers("cloudflare", key),
                payload={"model": "@cf/baai/bge-base-en-v1.5", "input": texts},
                timeout=20.0,
            )
            if not e and code < 400:
                self._send_json(200, {"provider": "cloudflare", "model": "@cf/baai/bge-base-en-v1.5", "data": data})
                return

        if is_provider_env_configured("gemini"):
            key, _ = get_provider_credentials("gemini")
            url = f"https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key={key}"
            code, _, data, e = http_json_request(
                "POST",
                url,
                payload={"content": {"parts": [{"text": str(texts[0])}]}},
                timeout=20.0,
            )
            if not e and code < 400:
                self._send_json(200, {"provider": "gemini", "model": "text-embedding-004", "data": data})
                return

        if is_provider_env_configured("ollama") and is_trial_gate_open("ollama")[0]:
            _, base = get_provider_credentials("ollama")
            code, _, data, e = http_json_request(
                "POST",
                f"{base}/embeddings",
                payload={"model": os.environ.get("OLLAMA_EMBED_MODEL", "nomic-embed-text"), "input": texts},
                timeout=20.0,
            )
            if not e and code < 400:
                self._send_json(200, {"provider": "ollama", "data": data})
                return

        self._send_json(503, {"error": "No embedding provider configured. Set CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID, GEMINI_API_KEY, or OLLAMA_ENABLED=true."})

    def _handle_voice_tts(self):
        payload, err = self._read_json(max_bytes=128 * 1024)
        if err:
            self._send_json(400, {"error": err})
            return
        free_only = bool(HEALTH.get_prefs().get("freeOnly", True))
        res, tts_err = VOICE.synthesize(
            text=payload.get("text") or "",
            voice_id=payload.get("voiceId") or "browser:auto",
            speed=payload.get("speed") or 1.0,
            style=payload.get("style") or "neutral",
            free_only=free_only,
        )
        if tts_err:
            self._send_json(400, {"error": tts_err, "fallback": "browser"})
            return
        self._send_json(200, res)

    def _handle_fusion(self):
        payload, err = self._read_json()
        if err:
            self._send_json(400, {"error": err})
            return
        messages = [
            {"role": m["role"], "content": m["content"]}
            for m in (payload.get("messages") or [])
            if isinstance(m, dict) and m.get("role") in ("system", "user", "assistant") and isinstance(m.get("content"), str) and m["content"].strip()
        ]
        if not messages:
            self._send_json(400, {"error": "No valid messages to send."})
            return

        web_search = bool(payload.get("webSearch", False))
        free_only = bool(HEALTH.get_prefs().get("freeOnly", True))
        openai_key = (payload.get("openaiKey") or os.environ.get("OPENAI_API_KEY", "")).strip()
        anthropic_key = (payload.get("anthropicKey") or os.environ.get("ANTHROPIC_API_KEY", "")).strip()
        gemini_key = (payload.get("geminiKey") or GEMINI_API_KEY).strip()

        jobs = []
        if client is not None and HEALTH.is_provider_enabled("groq") and HEALTH.is_available("groq"):
            jobs.append(("Groq GPT OSS 120B", lambda: get_completion(messages, model="openai/gpt-oss-120b", web_search=web_search, reasoning_effort="low")))
        if gemini_key and HEALTH.is_provider_enabled("gemini") and HEALTH.is_available("gemini"):
            jobs.append(("Gemini 2.5 Flash", lambda: get_completion(messages, model="gemini-2.5-flash", provider="gemini", provider_api_key=gemini_key)))
        if is_provider_env_configured("openrouter") and HEALTH.is_provider_enabled("openrouter") and HEALTH.is_available("openrouter"):
            jobs.append(("OpenRouter Free", lambda: get_completion(messages, model="openrouter/free", provider="openrouter")))
        if openai_key and not free_only:
            jobs.append(("OpenAI GPT-4o mini", lambda: get_completion(messages, model="gpt-4o-mini", provider="openai", provider_api_key=openai_key)))
        if anthropic_key and "..." not in anthropic_key and not free_only:
            jobs.append(("Claude Sonnet 4.5", lambda: get_completion(messages, model="claude-sonnet-4-5", provider="anthropic", provider_api_key=anthropic_key)))

        if not jobs:
            self._send_json(503, {"error": "No eligible AI provider is currently available for Fusion."})
            return

        answers = []
        with ThreadPoolExecutor(max_workers=len(jobs)) as ex:
            futs = [(label, ex.submit(fn)) for label, fn in jobs]
            for label, fut in futs:
                try:
                    res, _ = fut.result(timeout=28)
                    if res and res.get("reply"):
                        answers.append({"source": label, "text": res["reply"]})
                except Exception:
                    pass

        if not answers:
            self._send_json(500, {"error": "No active AI provider returned an answer."})
            return
        if len(answers) == 1:
            self._send_json(200, {"reply": answers[0]["text"], "reasoning": f"Answered by {answers[0]['source']}", "model": "fusion", "sources": [answers[0]["source"]], "webSearch": web_search, "codeInterpreter": False})
            return

        last_user = next((m["content"] for m in reversed(messages) if m["role"] == "user"), "")
        judge_text = (
            "You received answers from multiple AI models to the user's question. "
            "Synthesize the SINGLE best, most accurate, clearest, and most helpful final answer.\n\n"
            f"User question: {last_user}\n\n"
            + "\n\n".join(f"=== {a['source']} ===\n{a['text']}" for a in answers)
        )
        synth = None
        if client is not None and HEALTH.is_available("groq"):
            synth, _ = get_completion([{"role": "user", "content": judge_text}], model="openai/gpt-oss-20b", reasoning_effort="low")
        if (not synth or not synth.get("reply")) and gemini_key:
            synth, _ = get_completion([{"role": "user", "content": judge_text}], model="gemini-2.5-flash", provider="gemini", provider_api_key=gemini_key)
        final_reply = (synth or {}).get("reply") or answers[0]["text"]
        used_sources = [a["source"] for a in answers]
        reasoning_log = f"Synthesized from {' + '.join(used_sources)}\n\n" + "\n\n".join(f"── {a['source']} ──\n{a['text']}" for a in answers)
        self._send_json(200, {"reply": final_reply, "reasoning": reasoning_log, "model": "fusion", "sources": used_sources, "webSearch": web_search, "codeInterpreter": False})

    def _handle_transcribe(self):
        payload, err = self._read_json()
        if err:
            self._send_json(400, {"error": err})
            return

        audio_b64 = (payload.get("audioBase64") or "").strip()
        if not audio_b64:
            self._send_json(400, {"error": "audioBase64 is required."})
            return
        if audio_b64.startswith("data:") and "," in audio_b64:
            audio_b64 = audio_b64.split(",", 1)[1]

        mime_type = (payload.get("mimeType") or "audio/webm").strip()
        ext = "mp4" if ("mp4" in mime_type or "m4a" in mime_type) else "ogg" if "ogg" in mime_type else "wav" if "wav" in mime_type else "webm"
        language = (payload.get("language") or "").strip()

        try:
            audio_bytes = base64.b64decode(audio_b64)
        except Exception:
            self._send_json(400, {"error": "Invalid base64 audio"})
            return
        if len(audio_bytes) < 400:
            self._send_json(200, {"text": "", "language": ""})
            return

        if client is None:
            self._send_json(500, {"error": "GROQ_API_KEY is not set on the server."})
            return

        try:
            bio = io.BytesIO(audio_bytes)
            bio.name = f"speech.{ext}"
            stt_model = payload.get("model") or "whisper-large-v3-turbo"
            if stt_model not in ("whisper-large-v3", "whisper-large-v3-turbo"):
                stt_model = "whisper-large-v3"
            kwargs = {
                "file": bio,
                "model": stt_model,
                "response_format": "verbose_json",
            }
            if language and language.lower() != "auto":
                kwargs["language"] = language.split("-")[0].lower()
            result = client.audio.transcriptions.create(**kwargs)
            self._send_json(
                200,
                {
                    "text": (getattr(result, "text", "") or "").strip(),
                    "language": (getattr(result, "language", "") or "").strip(),
                    "model": stt_model,
                },
            )
        except Exception as e:
            self._send_json(500, {"error": f"Transcription failed: {e}"})

    def _handle_image(self):
        payload, err = self._read_json()
        if err:
            self._send_json(400, {"error": err})
            return

        prompt = (payload.get("prompt") or "").strip()
        if not prompt:
            self._send_json(400, {"error": "Prompt is required."})
            return

        width = max(256, min(1280, int(payload.get("width") or 1024)))
        height = max(256, min(1280, int(payload.get("height") or 1024)))
        seed = payload.get("seed")
        if not isinstance(seed, int):
            seed = random.randint(1, 9999999)

        encoded = urllib.parse.quote(prompt, safe="")
        last_err = None
        img_models = ["sana", "", "sana"]
        for attempt, img_model in enumerate(img_models):
            used_w = width if attempt == 0 else min(width, 768)
            used_h = height if attempt == 0 else min(height, 768)
            used_seed = seed if attempt == 0 else random.randint(1, 9999999)
            model_param = f"&model={img_model}" if img_model else ""
            img_url = (
                f"https://image.pollinations.ai/prompt/{encoded}"
                f"?width={used_w}&height={used_h}&nologo=true&seed={used_seed}{model_param}"
            )
            try:
                req = urllib.request.Request(img_url, headers={"User-Agent": "PulseAIPro/2.0"})
                with urllib.request.urlopen(req, timeout=60) as resp:
                    ctype = resp.headers.get("Content-Type", "image/jpeg").split(";")[0].strip()
                    img_bytes = resp.read()
                b64 = base64.b64encode(img_bytes).decode("ascii")
                self._send_json(
                    200,
                    {
                        "dataUrl": f"data:{ctype};base64,{b64}",
                        "mimeType": ctype,
                        "prompt": prompt,
                        "seed": used_seed,
                        "width": used_w,
                        "height": used_h,
                    },
                )
                return
            except Exception as e:
                last_err = e
        self._send_json(500, {"error": f"Image generation failed: {last_err}"})

    def log_message(self, format, *args):
        print(f"[{self.address_string()}] {format % args}")


def main():
    host = os.environ.get("HOST", "0.0.0.0")
    port = int(os.environ.get("PORT", "8000"))
    lan_ip = detect_lan_ip()
    server = ThreadingHTTPServer((host, port), ChatHandler)
    print(f"Pulse AI Pro v2.0 running at http://127.0.0.1:{port} (env={get_app_env()})")
    if lan_ip and host == "0.0.0.0":
        print(f"LAN Access (same Wi-Fi): http://{lan_ip}:{port}")
    # Start non-blocking background model discovery so health check responds instantly
    threading.Thread(target=_background_discover, daemon=True, name="pulse-discovery").start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
