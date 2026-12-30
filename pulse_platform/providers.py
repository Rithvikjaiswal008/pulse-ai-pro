"""Unified provider specs, server-side secret loading & pooled HTTP transport."""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple

try:
    import httpx  # type: ignore
except ImportError:  # pragma: no cover
    httpx = None


# Single shared pooled HTTP client for maximum speed & TLS reuse
_HTTP_CLIENT = None


def get_http_client(timeout: float = 60.0):
    global _HTTP_CLIENT
    if httpx is None:
        return None
    if _HTTP_CLIENT is None:
        limits = httpx.Limits(max_keepalive_connections=24, max_connections=64, keepalive_expiry=60.0)
        _HTTP_CLIENT = httpx.Client(timeout=timeout, limits=limits, follow_redirects=True)
    return _HTTP_CLIENT


@dataclass(frozen=True)
class ProviderSpec:
    id: str
    name: str
    description: str
    env_key: str
    env_extra: Tuple[str, ...] = ()
    default_base_url: str = ""
    base_url_env: str = ""
    protocol: str = "openai_compatible"  # openai_compatible | gemini_native | ollama
    free_tier_policy: str = "free_tier"  # free_tier | free_only_models | dev_eval_only | credits_required | local_free
    docs_url: str = ""
    trial_env_gate: str = ""  # If set, restricts use to permitted dev/eval or confirmed credits
    notes: str = ""


PROVIDER_SPECS: Dict[str, ProviderSpec] = {
    "groq": ProviderSpec(
        id="groq",
        name="Groq",
        description="Ultra-fast LPU inference for GPT-OSS 20B/120B, Vision, Whisper STT & Orpheus TTS.",
        env_key="GROQ_API_KEY",
        default_base_url="https://api.groq.com/openai/v1",
        base_url_env="GROQ_BASE_URL",
        protocol="openai_compatible",
        free_tier_policy="free_tier",
        docs_url="https://console.groq.com/docs",
        notes="Existing integration preserved. Free tier subject to RPM/RPD/TPM limits.",
    ),
    "gemini": ProviderSpec(
        id="gemini",
        name="Google Gemini",
        description="Multimodal, multilingual & long-context (1M+) models plus Gemini TTS.",
        env_key="GEMINI_API_KEY",
        default_base_url="https://generativelanguage.googleapis.com/v1beta/openai",
        base_url_env="GEMINI_BASE_URL",
        protocol="openai_compatible",
        free_tier_policy="free_tier",
        docs_url="https://ai.google.dev/gemini-api/docs",
        notes="Uses Google AI Studio free tier when configured; paid billing never auto-enabled.",
    ),
    "openrouter": ProviderSpec(
        id="openrouter",
        name="OpenRouter",
        description="Aggregates :free reasoning, coding & general models via openrouter/free or zero-price endpoints.",
        env_key="OPENROUTER_API_KEY",
        default_base_url="https://openrouter.ai/api/v1",
        base_url_env="OPENROUTER_BASE_URL",
        protocol="openai_compatible",
        free_tier_policy="free_only_models",
        docs_url="https://openrouter.ai/docs",
        notes="Free Only mode restricts strictly to :free / openrouter/free / $0 pricing; paid fallbacks & plugins disabled.",
    ),
    "cloudflare": ProviderSpec(
        id="cloudflare",
        name="Cloudflare Workers AI",
        description="Edge inference fallback & text embeddings using Workers AI free daily neurons.",
        env_key="CLOUDFLARE_API_TOKEN",
        env_extra=("CLOUDFLARE_ACCOUNT_ID",),
        default_base_url="https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/v1",
        base_url_env="CLOUDFLARE_AI_BASE_URL",
        protocol="openai_compatible",
        free_tier_policy="free_tier",
        docs_url="https://developers.cloudflare.com/workers-ai/",
        notes="Requires both CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID.",
    ),
    "nvidia": ProviderSpec(
        id="nvidia",
        name="NVIDIA NIM",
        description="Trial NIM endpoints for development & evaluation of frontier open models.",
        env_key="NVIDIA_API_KEY",
        default_base_url="https://integrate.api.nvidia.com/v1",
        base_url_env="NVIDIA_BASE_URL",
        protocol="openai_compatible",
        free_tier_policy="dev_eval_only",
        trial_env_gate="NVIDIA_ALLOW_TRIAL",
        docs_url="https://build.nvidia.com/",
        notes="Restricted to permitted development & evaluation use (set NVIDIA_ALLOW_TRIAL=true in dev/eval).",
    ),
    "cohere": ProviderSpec(
        id="cohere",
        name="Cohere",
        description="Command & reasoning models via Cohere OpenAI-compatible API (trial limited to dev/eval).",
        env_key="COHERE_API_KEY",
        default_base_url="https://compatibility.cohere.com/v1",
        base_url_env="COHERE_BASE_URL",
        protocol="openai_compatible",
        free_tier_policy="dev_eval_only",
        trial_env_gate="COHERE_ALLOW_TRIAL",
        docs_url="https://docs.cohere.com/",
        notes="Trial API key restricted strictly to non-production development & evaluation (set COHERE_ALLOW_TRIAL=true in dev/eval).",
    ),
    "cerebras": ProviderSpec(
        id="cerebras",
        name="Cerebras",
        description="Ultra-high-speed wafer-scale inference (enabled only when valid credits are confirmed).",
        env_key="CEREBRAS_API_KEY",
        default_base_url="https://api.cerebras.ai/v1",
        base_url_env="CEREBRAS_BASE_URL",
        protocol="openai_compatible",
        free_tier_policy="credits_required",
        trial_env_gate="CEREBRAS_CREDITS_ACTIVE",
        docs_url="https://inference-docs.cerebras.ai/",
        notes="Disabled by default until CEREBRAS_CREDITS_ACTIVE=true confirms active trial or paid credits.",
    ),
    "ollama": ProviderSpec(
        id="ollama",
        name="Ollama (Local)",
        description="Optional self-hosted local models with zero cloud inference cost.",
        env_key="",
        env_extra=("OLLAMA_BASE_URL",),
        default_base_url="http://127.0.0.1:11434/v1",
        base_url_env="OLLAMA_BASE_URL",
        protocol="ollama",
        free_tier_policy="local_free",
        trial_env_gate="OLLAMA_ENABLED",
        docs_url="https://ollama.com/",
        notes="Optional local runtime. Enable with OLLAMA_ENABLED=true when Ollama is running.",
    ),
}


def _env_bool(name: str, default: bool = False) -> bool:
    raw = os.environ.get(name, "").strip().lower()
    if not raw:
        return default
    return raw in ("1", "true", "yes", "on")


def get_app_env() -> str:
    return os.environ.get("PULSE_ENV", os.environ.get("APP_ENV", "production")).strip().lower() or "production"


def is_dev_or_eval() -> bool:
    return get_app_env() in ("development", "dev", "evaluation", "eval", "staging", "test", "local")


def is_trial_gate_open(provider_id: str) -> Tuple[bool, str]:
    """Check policy restrictions for trial/dev-eval/credits-required/local providers."""
    spec = PROVIDER_SPECS.get(provider_id)
    if not spec:
        return False, "Unknown provider."
    if provider_id in ("nvidia", "cohere"):
        if not _env_bool(spec.trial_env_gate, default=False):
            return False, f"Trial service restricted to development/evaluation. Set {spec.trial_env_gate}=true only in non-production environments."
        if not is_dev_or_eval():
            return False, f"{spec.name} trial key is restricted to development/evaluation environments (current PULSE_ENV={get_app_env()})."
        return True, "Allowed (development/evaluation)."
    if provider_id == "cerebras":
        if not _env_bool(spec.trial_env_gate, default=False):
            return False, "Cerebras requires confirmed trial or paid credits. Set CEREBRAS_CREDITS_ACTIVE=true once verified."
        return True, "Enabled (credits confirmed)."
    if provider_id == "ollama":
        if not _env_bool(spec.trial_env_gate, default=False):
            return False, "Local Ollama is optional and disabled. Set OLLAMA_ENABLED=true to enable."
        return True, "Enabled (local)."
    return True, "Allowed."


def get_provider_credentials(provider_id: str) -> Tuple[str, str]:
    """Read (api_key, base_url) exclusively from server-side environment variables."""
    spec = PROVIDER_SPECS.get(provider_id)
    if not spec:
        return "", ""
    api_key = os.environ.get(spec.env_key, "").strip() if spec.env_key else "ollama-local"
    base_url = (os.environ.get(spec.base_url_env, "") if spec.base_url_env else "").strip() or spec.default_base_url
    if provider_id == "cloudflare":
        acct = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "").strip()
        if "{account_id}" in base_url:
            if not acct:
                return "", ""
            base_url = base_url.replace("{account_id}", acct)
    return api_key, base_url.rstrip("/")


def is_provider_env_configured(provider_id: str) -> bool:
    spec = PROVIDER_SPECS.get(provider_id)
    if not spec:
        return False
    if provider_id == "ollama":
        return _env_bool("OLLAMA_ENABLED", False) and bool(os.environ.get("OLLAMA_BASE_URL", spec.default_base_url).strip())
    key, base = get_provider_credentials(provider_id)
    if not key or not base:
        return False
    if provider_id == "cloudflare" and not os.environ.get("CLOUDFLARE_ACCOUNT_ID", "").strip():
        return False
    return True


def build_auth_headers(provider_id: str, api_key: str) -> Dict[str, str]:
    headers: Dict[str, str] = {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "User-Agent": "PulseAIPro/2.0",
    }
    if provider_id == "ollama":
        return headers
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    if provider_id == "openrouter":
        app_url = os.environ.get("APP_BASE_URL", "https://pulse-ai-pro.onrender.com").strip()
        headers["HTTP-Referer"] = app_url
        headers["X-Title"] = "Pulse AI Pro"
    return headers


def mask_env_presence(provider_id: str) -> str:
    """Never expose secret values or prefixes — return strictly configured/missing status."""
    spec = PROVIDER_SPECS.get(provider_id)
    if not spec:
        return "missing"
    if provider_id == "ollama":
        return "local_enabled" if _env_bool("OLLAMA_ENABLED", False) else "disabled"
    key, _ = get_provider_credentials(provider_id)
    if not key:
        return "missing"
    return "env_configured"


def http_json_request(
    method: str,
    url: str,
    headers: Optional[Dict[str, str]] = None,
    payload: Optional[Dict[str, Any]] = None,
    timeout: float = 20.0,
) -> Tuple[int, Dict[str, str], Any, Optional[str]]:
    """Pooled HTTP JSON request returning (status_code, resp_headers, parsed_json, error_text)."""
    hdrs = dict(headers or {})
    if httpx is not None:
        client = get_http_client(timeout=timeout)
        try:
            resp = client.request(method, url, headers=hdrs, json=payload, timeout=timeout)
            rh = {k.lower(): v for k, v in resp.headers.items()}
            try:
                data = resp.json() if resp.content else {}
            except Exception:
                data = {"raw": resp.text[:500]}
            if resp.status_code >= 400:
                err_msg = _extract_error_message(data, resp.text)
                return resp.status_code, rh, data, err_msg
            return resp.status_code, rh, data, None
        except httpx.TimeoutException:
            return 504, {}, None, "Request timed out."
        except Exception as e:
            return 503, {}, None, f"Connection error: {e}"

    # Stdlib fallback if httpx is unavailable
    data_bytes = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(url, data=data_bytes, headers=hdrs, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            rh = {k.lower(): v for k, v in resp.headers.items()}
            raw = resp.read().decode("utf-8", errors="replace")
            return resp.status, rh, (json.loads(raw) if raw else {}), None
    except urllib.error.HTTPError as e:
        rh = {k.lower(): v for k, v in (e.headers.items() if e.headers else [])}
        raw = e.read().decode("utf-8", errors="replace")
        try:
            parsed = json.loads(raw)
        except Exception:
            parsed = {"raw": raw[:500]}
        return e.code, rh, parsed, _extract_error_message(parsed, raw)
    except TimeoutError:
        return 504, {}, None, "Request timed out."
    except Exception as e:
        return 503, {}, None, f"Connection error: {e}"


def _extract_error_message(data: Any, raw_text: str = "") -> str:
    if isinstance(data, dict):
        err = data.get("error")
        if isinstance(err, dict):
            msg = err.get("message") or err.get("code") or err.get("type")
            if msg:
                return str(msg)[:400]
        elif isinstance(err, str) and err:
            return err[:400]
        if data.get("message"):
            return str(data["message"])[:400]
    return (raw_text or "Provider request failed.")[:400]
