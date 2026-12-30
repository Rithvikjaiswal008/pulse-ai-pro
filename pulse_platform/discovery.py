"""Automatic live model discovery & normalized registry across all 8 providers."""

from __future__ import annotations

import os
import threading
import time
from typing import Any, Dict, List, Optional

from .health import ProviderHealthStore
from .providers import (
    PROVIDER_SPECS,
    build_auth_headers,
    get_provider_credentials,
    http_json_request,
    is_provider_env_configured,
    is_trial_gate_open,
)


# Baseline hints ONLY used for capabilities/fallback when a provider hasn't returned rich metadata yet.
# Free-tier pricing & live availability are NEVER blindly assumed for OpenRouter!
KNOWN_CAPABILITIES: Dict[str, Dict[str, Any]] = {
    "openai/gpt-oss-120b": {"contextWindow": 131072, "reasoning": True, "toolCalling": True, "inputModalities": ["text"], "limits": "Groq free tier (RPM/RPD/TPM)", "label": "GPT OSS 120B"},
    "openai/gpt-oss-20b": {"contextWindow": 131072, "reasoning": True, "toolCalling": True, "inputModalities": ["text"], "limits": "Groq free tier (high speed)", "label": "GPT OSS 20B"},
    "qwen/qwen3.8-27b": {"contextWindow": 131072, "reasoning": True, "toolCalling": False, "inputModalities": ["text", "image"], "limits": "Groq free tier", "label": "Qwen 3.8 27B Vision"},
    "whisper-large-v3": {"contextWindow": None, "reasoning": False, "toolCalling": False, "inputModalities": ["audio"], "outputModalities": ["text"], "limits": "Groq free tier STT", "label": "Whisper Large v3"},
    "whisper-large-v3-turbo": {"contextWindow": None, "reasoning": False, "toolCalling": False, "inputModalities": ["audio"], "outputModalities": ["text"], "limits": "Groq free tier STT", "label": "Whisper Large v3 Turbo"},
    "llama-3.3-70b-versatile": {"contextWindow": 131072, "reasoning": False, "toolCalling": True, "inputModalities": ["text"], "limits": "Groq free tier"},
    "llama-3.1-8b-instant": {"contextWindow": 131072, "reasoning": False, "toolCalling": True, "inputModalities": ["text"], "limits": "Groq free tier"},
    "gemini-2.5-flash": {"contextWindow": 1048576, "reasoning": True, "toolCalling": True, "inputModalities": ["text", "image", "audio", "pdf"], "limits": "Google AI Studio free tier"},
    "gemini-2.5-flash-lite": {"contextWindow": 1048576, "reasoning": False, "toolCalling": True, "inputModalities": ["text", "image", "audio", "pdf"], "limits": "Google AI Studio free tier"},
    "gemini-2.5-pro": {"contextWindow": 1048576, "reasoning": True, "toolCalling": True, "inputModalities": ["text", "image", "audio", "pdf"], "limits": "Google AI Studio (verify free quota)"},
    "gemini-3.8-flash": {"contextWindow": 1048576, "reasoning": True, "toolCalling": True, "inputModalities": ["text", "image"], "limits": "Google AI Studio (verify availability)"},
    "gemini-3.5-flash-lite": {"contextWindow": 1048576, "reasoning": False, "toolCalling": True, "inputModalities": ["text", "image"], "limits": "Google AI Studio (verify availability)"},
    "openrouter/free": {"contextWindow": 128000, "reasoning": True, "toolCalling": True, "inputModalities": ["text"], "limits": "OpenRouter $0 free router", "freeTierEligible": True},
}


def _is_zero_price(pricing: Any) -> bool:
    """Strictly verify both prompt and completion pricing equal zero."""
    if not isinstance(pricing, dict):
        return False
    p_raw = pricing.get("prompt")
    c_raw = pricing.get("completion")
    if p_raw is None or c_raw is None:
        return False
    try:
        return float(p_raw) == 0.0 and float(c_raw) == 0.0
    except (TypeError, ValueError):
        return False


def _infer_caps_from_id(model_id: str, provider_id: str) -> Dict[str, Any]:
    lid = model_id.lower()
    known = KNOWN_CAPABILITIES.get(model_id, {})
    inputs = list(known.get("inputModalities", ["text"]))
    outputs = list(known.get("outputModalities", ["text"]))

    if "whisper" in lid or "transcri" in lid:
        inputs = ["audio"]
        outputs = ["text"]
    elif "orpheus" in lid or "tts" in lid or "speech" in lid:
        inputs = ["text"]
        outputs = ["audio"]
    elif "embed" in lid or "bge-" in lid:
        inputs = ["text"]
        outputs = ["embedding"]
    else:
        if any(tok in lid for tok in ("vision", "vl", "gemini-", "llava", "pixtral", "4o", "qwen3.8-27b", "multimodal")) and "image" not in inputs:
            inputs.append("image")

    reasoning = bool(known.get("reasoning") or any(tok in lid for tok in ("r1", "reason", "think", "gpt-oss-120b", "gpt-oss-20b", "qwq", "o1", "o3", "deepseek-r1")))
    tool_calling = bool(known.get("toolCalling") or (provider_id == "groq" and ("gpt-oss" in lid or "llama-3." in lid)))
    return {
        "contextWindow": known.get("contextWindow"),
        "inputModalities": inputs,
        "outputModalities": outputs,
        "reasoning": reasoning,
        "toolCalling": tool_calling,
        "limits": known.get("limits", f"{PROVIDER_SPECS[provider_id].name} tier limits"),
        "label": known.get("label", model_id),
    }


def _normalize_entry(
    provider_id: str,
    model_id: str,
    raw: Dict[str, Any],
    health: ProviderHealthStore,
    free_eligible: bool,
    available: bool = True,
) -> Dict[str, Any]:
    inferred = _infer_caps_from_id(model_id, provider_id)
    ctx = raw.get("context_length") or raw.get("context_window") or raw.get("inputTokenLimit") or inferred["contextWindow"]
    if isinstance(ctx, str) and ctx.isdigit():
        ctx = int(ctx)

    arch = raw.get("architecture") or {}
    in_mods = list(inferred["inputModalities"])
    out_mods = list(inferred["outputModalities"])
    if isinstance(arch, dict):
        if isinstance(arch.get("input_modalities"), list) and arch["input_modalities"]:
            in_mods = [str(x).lower() for x in arch["input_modalities"]]
        if isinstance(arch.get("output_modalities"), list) and arch["output_modalities"]:
            out_mods = [str(x).lower() for x in arch["output_modalities"]]
    if isinstance(raw.get("supported_parameters"), list):
        tool_calling = "tools" in raw["supported_parameters"] or inferred["toolCalling"]
        reasoning = "reasoning" in raw["supported_parameters"] or "include_reasoning" in raw["supported_parameters"] or inferred["reasoning"]
    else:
        tool_calling = inferred["toolCalling"]
        reasoning = inferred["reasoning"]

    is_chat = "text" in out_mods and "text" in in_mods
    return {
        "id": model_id,
        "name": raw.get("name") or raw.get("displayName") or inferred["label"],
        "provider": provider_id,
        "contextWindow": ctx,
        "inputModalities": in_mods,
        "outputModalities": out_mods,
        "reasoning": reasoning,
        "streaming": is_chat and ("audio" not in out_mods or "text" in out_mods),
        "toolCalling": tool_calling,
        "freeTierEligible": bool(free_eligible),
        "limits": raw.get("limits") or inferred["limits"],
        "available": bool(available),
        "observedLatencyMs": health.get_avg_latency(provider_id),
        "isChatModel": is_chat,
        "isEmbedding": "embedding" in out_mods or "embed" in model_id.lower() or "bge-" in model_id.lower(),
        "isStt": "whisper" in model_id.lower(),
        "isTts": "orpheus" in model_id.lower() or "tts" in model_id.lower(),
        "verifiedPricing": raw.get("verifiedPricing", provider_id != "openrouter" or free_eligible),
    }


class ModelRegistry:
    """Thread-safe model registry with automatic live discovery & TTL caching."""

    def __init__(self, health: ProviderHealthStore, ttl_seconds: int = 900) -> None:
        self._lock = threading.RLock()
        self.health = health
        self.ttl_seconds = ttl_seconds
        self._models_by_provider: Dict[str, List[Dict[str, Any]]] = {}
        self._last_discovery: Dict[str, float] = {}
        self._discovery_errors: Dict[str, Optional[str]] = {}
        self._discovery_source: Dict[str, str] = {}

    def get_all_models(self, include_unavailable: bool = False, refresh_if_stale: bool = False) -> List[Dict[str, Any]]:
        if refresh_if_stale:
            self.discover_stale()
        with self._lock:
            out: List[Dict[str, Any]] = []
            for pid in PROVIDER_SPECS:
                items = self._models_by_provider.get(pid, [])
                for m in items:
                    if include_unavailable or m.get("available"):
                        entry = dict(m)
                        entry["observedLatencyMs"] = self.health.get_avg_latency(pid)
                        out.append(entry)
            return out

    def get_provider_models(self, provider_id: str) -> List[Dict[str, Any]]:
        with self._lock:
            return [dict(m) for m in self._models_by_provider.get(provider_id, [])]

    def get_discovery_status(self, provider_id: str) -> Dict[str, Any]:
        with self._lock:
            return {
                "lastDiscoveredAt": self._last_discovery.get(provider_id),
                "source": self._discovery_source.get(provider_id, "undiscovered"),
                "error": self._discovery_errors.get(provider_id),
                "modelCount": len(self._models_by_provider.get(provider_id, [])),
            }

    def discover_stale(self) -> Dict[str, Any]:
        now = time.time()
        results = {}
        for pid in PROVIDER_SPECS:
            last = self._last_discovery.get(pid, 0.0)
            if now - last >= self.ttl_seconds:
                results[pid] = self.discover_provider(pid)
        return results

    def discover_all(self) -> Dict[str, Any]:
        return {pid: self.discover_provider(pid) for pid in PROVIDER_SPECS}

    def set_discovered_models(self, provider_id: str, models: List[Dict[str, Any]], source: str = "injected", error: Optional[str] = None) -> None:
        """Helper used by live discovery and unit tests."""
        with self._lock:
            self._models_by_provider[provider_id] = models
            self._last_discovery[provider_id] = time.time()
            self._discovery_source[provider_id] = source
            self._discovery_errors[provider_id] = error

    def discover_provider(self, provider_id: str, timeout: float = 12.0) -> Dict[str, Any]:
        spec = PROVIDER_SPECS.get(provider_id)
        if not spec:
            return {"ok": False, "error": "Unknown provider", "count": 0}

        if not is_provider_env_configured(provider_id):
            self.set_discovered_models(provider_id, [], source="unconfigured", error=None)
            return {"ok": False, "status": "disconnected", "count": 0}

        gate_ok, gate_msg = is_trial_gate_open(provider_id)
        if not gate_ok:
            self.set_discovered_models(provider_id, [], source="policy_restricted", error=gate_msg)
            return {"ok": False, "status": "restricted", "error": gate_msg, "count": 0}

        api_key, base_url = get_provider_credentials(provider_id)
        headers = build_auth_headers(provider_id, api_key)

        try:
            if provider_id == "gemini":
                return self._discover_gemini(api_key, timeout)
            if provider_id == "openrouter":
                return self._discover_openrouter(base_url, headers, timeout)
            if provider_id == "cloudflare":
                return self._discover_cloudflare(api_key, timeout)
            if provider_id == "ollama":
                return self._discover_ollama(base_url, timeout)
            # Standard OpenAI-compatible GET /models (Groq, NVIDIA, Cohere, Cerebras)
            url = f"{base_url}/models"
            code, rh, data, err = http_json_request("GET", url, headers=headers, timeout=timeout)
            if err or code >= 400:
                self.health.record_failure(provider_id, "discovery", code, err or f"HTTP {code}", retry_after=rh.get("retry-after"), quota_headers=rh)
                self.set_discovered_models(provider_id, self._models_by_provider.get(provider_id, []), source="discovery_failed", error=err or f"HTTP {code}")
                return {"ok": False, "status": "error", "error": err or f"HTTP {code}", "count": 0}

            raw_list = data.get("data", []) if isinstance(data, dict) else []
            models: List[Dict[str, Any]] = []
            free_flag = spec.free_tier_policy in ("free_tier", "local_free")
            if provider_id in ("nvidia", "cohere"):
                free_flag = True  # Explicitly marked dev/eval trial in UI & policy
            elif provider_id == "cerebras":
                free_flag = False  # Requires confirmed credits; never marked $0 free by default

            for item in raw_list:
                if not isinstance(item, dict) or not item.get("id"):
                    continue
                mid = str(item["id"])
                if item.get("active") is False:
                    continue
                models.append(_normalize_entry(provider_id, mid, item, self.health, free_eligible=free_flag, available=True))

            self.set_discovered_models(provider_id, models, source="live_api", error=None)
            return {"ok": True, "status": "connected", "source": "live_api", "count": len(models)}
        except Exception as e:
            msg = str(e)[:250]
            self.set_discovered_models(provider_id, self._models_by_provider.get(provider_id, []), source="discovery_failed", error=msg)
            return {"ok": False, "status": "error", "error": msg, "count": 0}

    def _discover_gemini(self, api_key: str, timeout: float) -> Dict[str, Any]:
        # Official native Gemini models list endpoint
        url = f"https://generativelanguage.googleapis.com/v1beta/models?key={api_key}"
        code, rh, data, err = http_json_request("GET", url, timeout=timeout)
        if err or code >= 400:
            self.health.record_failure("gemini", "discovery", code, err or f"HTTP {code}", retry_after=rh.get("retry-after"), quota_headers=rh)
            self.set_discovered_models("gemini", self._models_by_provider.get("gemini", []), source="discovery_failed", error=err or f"HTTP {code}")
            return {"ok": False, "status": "error", "error": err or f"HTTP {code}", "count": 0}

        models: List[Dict[str, Any]] = []
        for item in (data.get("models") or []):
            if not isinstance(item, dict):
                continue
            name = str(item.get("name") or "")
            mid = name.split("/", 1)[1] if name.startswith("models/") else name
            methods = item.get("supportedGenerationMethods") or []
            if not mid or ("generateContent" not in methods and "embedContent" not in methods):
                continue
            is_tts = "tts" in mid.lower()
            is_embed = "embedContent" in methods and "generateContent" not in methods
            in_mods = ["text"]
            out_mods = ["embedding"] if is_embed else (["audio"] if is_tts else ["text"])
            if "gemini" in mid.lower() and not is_embed and not is_tts:
                in_mods = ["text", "image", "audio", "pdf"]
            # Do not assume paid-only preview models are free; conservative flag
            free_ok = ("flash" in mid.lower() or "embed" in mid.lower() or "tts" in mid.lower()) and "ultra" not in mid.lower()
            models.append(_normalize_entry(
                "gemini",
                mid,
                {
                    "name": item.get("displayName") or mid,
                    "context_window": item.get("inputTokenLimit"),
                    "architecture": {"input_modalities": in_mods, "output_modalities": out_mods},
                    "limits": "Google AI Studio free tier (check RPM/RPD quota)" if free_ok else "Verify billing/free-tier eligibility in AI Studio",
                    "verifiedPricing": True,
                },
                self.health,
                free_eligible=free_ok,
                available=True,
            ))
        self.set_discovered_models("gemini", models, source="live_api", error=None)
        return {"ok": True, "status": "connected", "source": "live_api", "count": len(models)}

    def _discover_openrouter(self, base_url: str, headers: Dict[str, str], timeout: float) -> Dict[str, Any]:
        code, rh, data, err = http_json_request("GET", f"{base_url}/models", headers=headers, timeout=timeout)
        if err or code >= 400:
            self.health.record_failure("openrouter", "discovery", code, err or f"HTTP {code}", retry_after=rh.get("retry-after"), quota_headers=rh)
            self.set_discovered_models("openrouter", self._models_by_provider.get("openrouter", []), source="discovery_failed", error=err or f"HTTP {code}")
            return {"ok": False, "status": "error", "error": err or f"HTTP {code}", "count": 0}

        models: List[Dict[str, Any]] = []
        # Always include openrouter/free meta-router as an explicit $0 option
        seen_ids = set()
        for item in (data.get("data") or []):
            if not isinstance(item, dict) or not item.get("id"):
                continue
            mid = str(item["id"])
            pricing = item.get("pricing") or {}
            is_free = mid == "openrouter/free" or mid.endswith(":free") or _is_zero_price(pricing)
            # Tag verifiedPricing strictly from the live API pricing payload
            enriched = dict(item)
            enriched["verifiedPricing"] = True
            enriched["limits"] = "OpenRouter $0 free endpoint (rate limited)" if is_free else "Paid endpoint (blocked in Free Only mode)"
            models.append(_normalize_entry("openrouter", mid, enriched, self.health, free_eligible=is_free, available=True))
            seen_ids.add(mid)

        if "openrouter/free" not in seen_ids:
            models.insert(0, _normalize_entry(
                "openrouter",
                "openrouter/free",
                {"name": "OpenRouter Free Router", "context_length": 128000, "verifiedPricing": True, "limits": "OpenRouter automatic $0 model router"},
                self.health,
                free_eligible=True,
                available=True,
            ))

        self.set_discovered_models("openrouter", models, source="live_api", error=None)
        free_count = sum(1 for m in models if m["freeTierEligible"])
        return {"ok": True, "status": "connected", "source": "live_api", "count": len(models), "freeCount": free_count}

    def _discover_cloudflare(self, api_key: str, timeout: float) -> Dict[str, Any]:
        acct = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "").strip()
        if not acct:
            return {"ok": False, "status": "disconnected", "error": "CLOUDFLARE_ACCOUNT_ID missing", "count": 0}
        url = f"https://api.cloudflare.com/client/v4/accounts/{acct}/ai/models/search?per_page=100"
        code, rh, data, err = http_json_request("GET", url, headers=build_auth_headers("cloudflare", api_key), timeout=timeout)
        if err or code >= 400:
            self.health.record_failure("cloudflare", "discovery", code, err or f"HTTP {code}", retry_after=rh.get("retry-after"), quota_headers=rh)
            return {"ok": False, "status": "error", "error": err or f"HTTP {code}", "count": 0}

        models: List[Dict[str, Any]] = []
        for item in (data.get("result") or []):
            if not isinstance(item, dict) or not item.get("name"):
                continue
            mid = str(item["name"])
            task = str((item.get("task") or {}).get("name", "")).lower()
            is_embed = "embedding" in task or "bge-" in mid.lower()
            is_chat = "text generation" in task or (not is_embed and "instruct" in mid.lower())
            if not is_chat and not is_embed:
                continue
            models.append(_normalize_entry(
                "cloudflare",
                mid,
                {
                    "name": item.get("name"),
                    "architecture": {"input_modalities": ["text"], "output_modalities": ["embedding"] if is_embed else ["text"]},
                    "limits": "Cloudflare Workers AI free daily neurons",
                    "verifiedPricing": True,
                },
                self.health,
                free_eligible=True,
                available=True,
            ))
        self.set_discovered_models("cloudflare", models, source="live_api", error=None)
        return {"ok": True, "status": "connected", "source": "live_api", "count": len(models)}

    def _discover_ollama(self, base_url: str, timeout: float) -> Dict[str, Any]:
        root = base_url[:-3] if base_url.endswith("/v1") else base_url
        code, _, data, err = http_json_request("GET", f"{root}/api/tags", timeout=min(5.0, timeout))
        if err or code >= 400:
            self.set_discovered_models("ollama", [], source="unreachable", error=err or f"HTTP {code}")
            return {"ok": False, "status": "disconnected", "error": err or f"HTTP {code}", "count": 0}
        models: List[Dict[str, Any]] = []
        for item in (data.get("models") or []):
            if isinstance(item, dict) and item.get("name"):
                mid = str(item["name"])
                models.append(_normalize_entry(
                    "ollama",
                    mid,
                    {"name": mid, "limits": "Local hardware (zero cloud cost)", "verifiedPricing": True},
                    self.health,
                    free_eligible=True,
                    available=True,
                ))
        self.set_discovered_models("ollama", models, source="live_api", error=None)
        return {"ok": True, "status": "connected", "source": "live_api", "count": len(models)}
