import base64
import io
import json
import mimetypes
import os
import random
import socket
import urllib.error
import urllib.parse
import urllib.request
from datetime import date
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

from openai import OpenAI

# Public deployment: read API keys ONLY from environment variables (never hardcoded)
API_KEY = os.environ.get("GROQ_API_KEY", "").strip()
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
BASE_URL = os.environ.get("GROQ_BASE_URL", "https://api.groq.com/openai/v1")

# Initialize client only when GROQ_API_KEY is configured
client = OpenAI(api_key=API_KEY, base_url=BASE_URL) if API_KEY else None

DEFAULT_MODEL = "openai/gpt-oss-120b"
MODELS = [
    {
        "id": "__fusion__",
        "provider": "fusion",
        "name": "Best of All (Fusion)",
        "shortName": "fusion",
        "contextWindow": "Multi",
        "description": "Queries Groq + Gemini (plus OpenAI/Claude if keyed) in parallel and synthesizes the single best answer.",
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
        "webSearch": False,
        "codeInterpreter": False,
        "usage": {
            "promptTokens": u.get("input_tokens"),
            "completionTokens": u.get("output_tokens"),
            "totalTokens": (u.get("input_tokens") or 0) + (u.get("output_tokens") or 0) or None,
        },
    }


def call_openai_compatible(base_url, api_key, model, messages, temperature=None):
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
):
    if provider == "anthropic":
        key = (provider_api_key or os.environ.get("ANTHROPIC_API_KEY", "")).strip()
        if not key:
            return None, "Anthropic API key required for Claude. Add it in Settings → Providers."
        try:
            return call_anthropic(key, model, messages, temperature=temperature), None
        except urllib.error.HTTPError as e:
            return None, f"Anthropic error ({e.code}): {e.read().decode('utf-8', errors='replace')}"
        except Exception as e:
            return None, f"Anthropic error: {e}"

    if provider in ("openai", "gemini", "custom"):
        env_map = {"openai": "OPENAI_API_KEY", "gemini": "GEMINI_API_KEY", "custom": "CUSTOM_API_KEY"}
        fallback_map = {"openai": "", "gemini": GEMINI_API_KEY, "custom": ""}
        url_map = {
            "openai": "https://api.openai.com/v1",
            "gemini": "https://generativelanguage.googleapis.com/v1beta/openai",
            "custom": (provider_base_url or os.environ.get("CUSTOM_BASE_URL", "")).strip(),
        }
        key = (provider_api_key or os.environ.get(env_map[provider]) or fallback_map[provider]).strip()
        base = url_map[provider]
        if not key:
            return None, f"API key required for {provider}. Add it in Settings → Providers."
        if not base:
            return None, "Custom Base URL required. Add it in Settings → Providers."
        try:
            res = call_openai_compatible(base, key, model, messages, temperature=temperature)
            return res, None
        except Exception as e:
            if provider == "gemini" and model != "gemini-3.5-flash-lite":
                try:
                    fb = call_openai_compatible(base, key, "gemini-3.5-flash-lite", messages, temperature=temperature)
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
        return {
            "reply": reply,
            "reasoning": reasoning if isinstance(reasoning, str) else None,
            "model": model,
            "webSearch": bool(web_search and model_info["supportsTools"]),
            "codeInterpreter": bool(code_interpreter and model_info["supportsTools"]),
            "usage": usage,
        }, None
    except Exception as e:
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

    def _serve_static(self, rel_path):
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
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path

        if path == "/api/health":
            port = self.server.server_address[1]
            lan_ip = detect_lan_ip()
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
                    "engine": "python",
                },
            )
            return

        if path == "/api/models":
            self._send_json(200, {"models": MODELS, "defaultModel": DEFAULT_MODEL})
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

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/image":
            self._handle_image()
            return
        if parsed.path == "/api/transcribe":
            self._handle_transcribe()
            return
        if parsed.path == "/api/fusion":
            self._handle_fusion()
            return
        if parsed.path != "/api/chat":
            self._send_json(404, {"error": "Not found"})
            return

        try:
            content_length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self._send_json(400, {"error": "Invalid Content-Length header"})
            return

        if content_length <= 0 or content_length > 20 * 1024 * 1024:
            self._send_json(400, {"error": "Invalid request body size"})
            return

        raw_body = self.rfile.read(content_length)
        try:
            payload = json.loads(raw_body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            self._send_json(400, {"error": "Invalid JSON payload"})
            return

        raw_messages = payload.get("messages")
        if not isinstance(raw_messages, list) or not raw_messages:
            single = payload.get("message")
            if isinstance(single, str) and single.strip():
                raw_messages = [{"role": "user", "content": single.strip()}]
            else:
                self._send_json(400, {"error": "Provide a non-empty 'messages' list."})
                return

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

        if not messages:
            self._send_json(400, {"error": "No valid messages to send."})
            return

        model = payload.get("model") or DEFAULT_MODEL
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
        )
        if error is not None:
            self._send_json(500, {"error": error})
            return

        self._send_json(200, result)

    def _handle_fusion(self):
        from concurrent.futures import ThreadPoolExecutor

        try:
            content_length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self._send_json(400, {"error": "Invalid Content-Length header"})
            return
        raw_body = self.rfile.read(max(0, content_length))
        try:
            payload = json.loads(raw_body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            self._send_json(400, {"error": "Invalid JSON payload"})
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
        openai_key = (payload.get("openaiKey") or os.environ.get("OPENAI_API_KEY", "")).strip()
        anthropic_key = (payload.get("anthropicKey") or os.environ.get("ANTHROPIC_API_KEY", "")).strip()
        gemini_key = (payload.get("geminiKey") or GEMINI_API_KEY).strip()

        jobs = []
        if client is not None:
            jobs.append(("Groq GPT OSS 120B", lambda: get_completion(messages, model="openai/gpt-oss-120b", web_search=web_search, reasoning_effort="low")))
        if gemini_key:
            jobs.append(("Gemini 3.5 Flash-Lite", lambda: get_completion(messages, model="gemini-3.5-flash-lite", provider="gemini", provider_api_key=gemini_key)))
        if openai_key:
            jobs.append(("OpenAI GPT-4o mini", lambda: get_completion(messages, model="gpt-4o-mini", provider="openai", provider_api_key=openai_key)))
        if anthropic_key and "..." not in anthropic_key:
            jobs.append(("Claude Sonnet 4.5", lambda: get_completion(messages, model="claude-sonnet-4-5", provider="anthropic", provider_api_key=anthropic_key)))

        answers = []
        with ThreadPoolExecutor(max_workers=len(jobs)) as ex:
            futs = [(label, ex.submit(fn)) for label, fn in jobs]
            for label, fut in futs:
                try:
                    res, err = fut.result(timeout=28)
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
        if client is not None:
            synth, _ = get_completion([{"role": "user", "content": judge_text}], model="openai/gpt-oss-20b", reasoning_effort="low")
        if (not synth or not synth.get("reply")) and gemini_key:
            synth, _ = get_completion([{"role": "user", "content": judge_text}], model="gemini-3.5-flash-lite", provider="gemini", provider_api_key=gemini_key)
        final_reply = (synth or {}).get("reply") or answers[0]["text"]
        used_sources = [a["source"] for a in answers]
        reasoning_log = f"Synthesized from {' + '.join(used_sources)}\n\n" + "\n\n".join(f"── {a['source']} ──\n{a['text']}" for a in answers)
        self._send_json(200, {"reply": final_reply, "reasoning": reasoning_log, "model": "fusion", "sources": used_sources, "webSearch": web_search, "codeInterpreter": False})

    def _handle_transcribe(self):
        try:
            content_length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self._send_json(400, {"error": "Invalid Content-Length header"})
            return
        raw_body = self.rfile.read(max(0, content_length))
        try:
            payload = json.loads(raw_body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            self._send_json(400, {"error": "Invalid JSON payload"})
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
            kwargs = {
                "file": bio,
                "model": "whisper-large-v3",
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
                },
            )
        except Exception as e:
            self._send_json(500, {"error": f"Transcription failed: {e}"})

    def _handle_image(self):
        try:
            content_length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self._send_json(400, {"error": "Invalid Content-Length header"})
            return
        raw_body = self.rfile.read(max(0, content_length))
        try:
            payload = json.loads(raw_body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            self._send_json(400, {"error": "Invalid JSON payload"})
            return

        prompt = (payload.get("prompt") or "").strip()
        if not prompt:
            self._send_json(400, {"error": "Prompt is required."})
            return

        width = int(payload.get("width") or 1024)
        height = int(payload.get("height") or 1024)
        width = max(256, min(1280, width))
        height = max(256, min(1280, height))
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
                req = urllib.request.Request(
                    img_url,
                    headers={"User-Agent": "PulseAIPro/1.0"},
                )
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
    print(f"Pulse AI Pro running at http://127.0.0.1:{port}")
    if lan_ip and host == "0.0.0.0":
        print(f"LAN Access (same Wi-Fi): http://{lan_ip}:{port}")
    print(f"Default model: {DEFAULT_MODEL} | Base URL: {BASE_URL}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
