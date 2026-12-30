"""Provider health tracking, circuit breakers, Retry-After parsing, metrics & non-secret config store."""

from __future__ import annotations

import email.utils
import json
import os
import threading
import time
from collections import deque
from pathlib import Path
from typing import Any, Deque, Dict, Optional


def parse_retry_after(header_value: Optional[str], default_seconds: float = 15.0, max_seconds: float = 300.0) -> float:
    """Parse HTTP Retry-After header (numeric seconds OR HTTP-date) safely bounded."""
    if not header_value:
        return default_seconds
    raw = str(header_value).strip()
    if not raw:
        return default_seconds
    try:
        secs = float(raw)
        return max(1.0, min(max_seconds, secs))
    except ValueError:
        pass
    try:
        dt = email.utils.parsedate_to_datetime(raw)
        delta = dt.timestamp() - time.time()
        return max(1.0, min(max_seconds, delta))
    except Exception:
        return default_seconds


DEFAULT_PREFS: Dict[str, Any] = {
    "freeOnly": True,
    "autoFallback": True,
    "maxFallbacks": 4,
    "multiModelEnabled": True,
    "cacheEnabled": True,
    "cacheTtlSeconds": 300,
    "providers": {
        "groq": {"enabled": True, "priority": 1, "defaultModel": "openai/gpt-oss-20b"},
        "gemini": {"enabled": True, "priority": 2, "defaultModel": "gemini-2.5-flash"},
        "openrouter": {"enabled": True, "priority": 3, "defaultModel": "openrouter/free"},
        "cloudflare": {"enabled": True, "priority": 4, "defaultModel": "@cf/meta/llama-3.3-70b-instruct-fp8-fast"},
        "nvidia": {"enabled": True, "priority": 5, "defaultModel": ""},
        "cohere": {"enabled": True, "priority": 6, "defaultModel": ""},
        "cerebras": {"enabled": True, "priority": 7, "defaultModel": ""},
        "ollama": {"enabled": True, "priority": 8, "defaultModel": ""},
    },
}


class ProviderHealthStore:
    """Thread-safe provider circuit breakers, telemetry metrics & non-secret settings."""

    def __init__(
        self,
        failure_threshold: int = 2,
        base_cooldown_seconds: float = 20.0,
        max_cooldown_seconds: float = 300.0,
        state_file: Optional[Path] = None,
    ) -> None:
        self._lock = threading.RLock()
        self.failure_threshold = failure_threshold
        self.base_cooldown = base_cooldown_seconds
        self.max_cooldown = max_cooldown_seconds
        self.state_file = state_file or Path(os.environ.get("PULSE_STATE_FILE", "data/pulse_router_state.json"))
        self._stats: Dict[str, Dict[str, Any]] = {}
        self._global_events: Deque[Dict[str, Any]] = deque(maxlen=200)
        self._prefs: Dict[str, Any] = json.loads(json.dumps(DEFAULT_PREFS))
        self._load_prefs()

    def _load_prefs(self) -> None:
        try:
            if self.state_file.is_file():
                saved = json.loads(self.state_file.read_text(encoding="utf-8"))
                if isinstance(saved, dict):
                    for k in ("freeOnly", "autoFallback", "maxFallbacks", "multiModelEnabled", "cacheEnabled", "cacheTtlSeconds"):
                        if k in saved:
                            self._prefs[k] = saved[k]
                    if isinstance(saved.get("providers"), dict):
                        for pid, pcfg in saved["providers"].items():
                            if isinstance(pcfg, dict):
                                cur = self._prefs["providers"].setdefault(pid, {"enabled": True, "priority": 99, "defaultModel": ""})
                                if "enabled" in pcfg:
                                    cur["enabled"] = bool(pcfg["enabled"])
                                if "priority" in pcfg:
                                    try:
                                        cur["priority"] = max(1, min(99, int(pcfg["priority"])))
                                    except (TypeError, ValueError):
                                        pass
                                if "defaultModel" in pcfg and isinstance(pcfg["defaultModel"], str):
                                    cur["defaultModel"] = pcfg["defaultModel"].strip()
        except Exception:
            pass

    def _save_prefs(self) -> None:
        try:
            self.state_file.parent.mkdir(parents=True, exist_ok=True)
            # Never store API keys or secrets here — only non-secret routing prefs
            self.state_file.write_text(json.dumps(self._prefs, indent=2), encoding="utf-8")
        except Exception:
            pass

    def _entry(self, provider: str) -> Dict[str, Any]:
        e = self._stats.get(provider)
        if e is None:
            e = {
                "state": "closed",  # closed | open | half_open
                "consecutiveFailures": 0,
                "cooldownUntil": 0.0,
                "lastError": None,
                "lastErrorCode": None,
                "lastErrorAt": None,
                "lastSuccessAt": None,
                "totalRequests": 0,
                "totalSuccesses": 0,
                "totalFailures": 0,
                "totalRateLimits": 0,
                "latenciesMs": deque(maxlen=40),
                "ttftMs": deque(maxlen=40),
                "tps": deque(maxlen=40),
                "quotaInfo": {},
            }
            self._stats[provider] = e
        return e

    def get_prefs(self) -> Dict[str, Any]:
        with self._lock:
            return json.loads(json.dumps(self._prefs))

    def update_prefs(self, patch: Dict[str, Any]) -> Dict[str, Any]:
        with self._lock:
            for bool_key in ("freeOnly", "autoFallback", "multiModelEnabled", "cacheEnabled"):
                if bool_key in patch:
                    self._prefs[bool_key] = bool(patch[bool_key])
            if "maxFallbacks" in patch:
                try:
                    self._prefs["maxFallbacks"] = max(0, min(8, int(patch["maxFallbacks"])))
                except (TypeError, ValueError):
                    pass
            if "cacheTtlSeconds" in patch:
                try:
                    self._prefs["cacheTtlSeconds"] = max(0, min(3600, int(patch["cacheTtlSeconds"])))
                except (TypeError, ValueError):
                    pass
            if isinstance(patch.get("providers"), dict):
                for pid, pcfg in patch["providers"].items():
                    if not isinstance(pcfg, dict):
                        continue
                    cur = self._prefs["providers"].setdefault(pid, {"enabled": True, "priority": 50, "defaultModel": ""})
                    if "enabled" in pcfg:
                        cur["enabled"] = bool(pcfg["enabled"])
                    if "priority" in pcfg:
                        try:
                            cur["priority"] = max(1, min(99, int(pcfg["priority"])))
                        except (TypeError, ValueError):
                            pass
                    if "defaultModel" in pcfg and isinstance(pcfg["defaultModel"], str):
                        cur["defaultModel"] = pcfg["defaultModel"].strip()
            self._save_prefs()
            return json.loads(json.dumps(self._prefs))

    def is_provider_enabled(self, provider: str) -> bool:
        with self._lock:
            return bool(self._prefs.get("providers", {}).get(provider, {}).get("enabled", True))

    def get_provider_priority(self, provider: str) -> int:
        with self._lock:
            return int(self._prefs.get("providers", {}).get(provider, {}).get("priority", 50))

    def get_provider_default_model(self, provider: str) -> str:
        with self._lock:
            return str(self._prefs.get("providers", {}).get(provider, {}).get("defaultModel", "") or "")

    def is_available(self, provider: str, now: Optional[float] = None) -> bool:
        """Return True if circuit breaker allows traffic (closed or cooldown elapsed -> half_open)."""
        t = time.time() if now is None else now
        with self._lock:
            e = self._entry(provider)
            if e["state"] == "open":
                if t >= e["cooldownUntil"]:
                    e["state"] = "half_open"
                    return True
                return False
            return True

    def record_success(
        self,
        provider: str,
        model: str,
        latency_ms: float,
        ttft_ms: Optional[float] = None,
        tps: Optional[float] = None,
        quota_headers: Optional[Dict[str, str]] = None,
        mode: str = "",
        cache_hit: bool = False,
    ) -> None:
        now = time.time()
        with self._lock:
            e = self._entry(provider)
            e["state"] = "closed"
            e["consecutiveFailures"] = 0
            e["cooldownUntil"] = 0.0
            e["totalRequests"] += 1
            e["totalSuccesses"] += 1
            e["lastSuccessAt"] = now
            e["latenciesMs"].append(round(float(latency_ms), 1))
            if ttft_ms is not None and ttft_ms >= 0:
                e["ttftMs"].append(round(float(ttft_ms), 1))
            if tps is not None and tps > 0:
                e["tps"].append(round(float(tps), 2))
            if quota_headers:
                self._merge_quota_headers(e["quotaInfo"], quota_headers)
            self._global_events.append({
                "ts": round(now, 3),
                "ok": True,
                "provider": provider,
                "model": model,
                "mode": mode,
                "latencyMs": round(float(latency_ms), 1),
                "ttftMs": round(float(ttft_ms), 1) if ttft_ms is not None else None,
                "tps": round(float(tps), 2) if tps is not None else None,
                "cacheHit": cache_hit,
            })

    def record_failure(
        self,
        provider: str,
        model: str,
        status_code: Optional[int],
        error: str,
        retry_after: Optional[str] = None,
        quota_headers: Optional[Dict[str, str]] = None,
        latency_ms: Optional[float] = None,
        mode: str = "",
    ) -> float:
        """Record failure, open circuit breaker on rate-limit / repeated failures, return cooldown seconds."""
        now = time.time()
        with self._lock:
            e = self._entry(provider)
            e["totalRequests"] += 1
            e["totalFailures"] += 1
            e["consecutiveFailures"] += 1
            e["lastError"] = (error or "")[:300]
            e["lastErrorCode"] = status_code
            e["lastErrorAt"] = now
            if quota_headers:
                self._merge_quota_headers(e["quotaInfo"], quota_headers)

            cooldown = 0.0
            if status_code == 429:
                e["totalRateLimits"] += 1
                cooldown = parse_retry_after(retry_after, default_seconds=self.base_cooldown, max_seconds=self.max_cooldown)
                e["state"] = "open"
                e["cooldownUntil"] = now + cooldown
            elif status_code in (401, 403):
                # Invalid credentials — cool down longer until operator fixes/tests
                cooldown = min(self.max_cooldown, max(60.0, self.base_cooldown * 3))
                e["state"] = "open"
                e["cooldownUntil"] = now + cooldown
            elif e["consecutiveFailures"] >= self.failure_threshold or status_code in (500, 502, 503, 504):
                exp = min(4, max(0, e["consecutiveFailures"] - 1))
                cooldown = min(self.max_cooldown, self.base_cooldown * (2 ** exp))
                if retry_after:
                    cooldown = max(cooldown, parse_retry_after(retry_after, default_seconds=cooldown, max_seconds=self.max_cooldown))
                e["state"] = "open"
                e["cooldownUntil"] = now + cooldown

            self._global_events.append({
                "ts": round(now, 3),
                "ok": False,
                "provider": provider,
                "model": model,
                "mode": mode,
                "statusCode": status_code,
                "error": (error or "")[:160],
                "cooldownSeconds": round(cooldown, 1),
                "latencyMs": round(float(latency_ms), 1) if latency_ms is not None else None,
            })
            return cooldown

    def reset_provider(self, provider: str) -> None:
        with self._lock:
            e = self._entry(provider)
            e["state"] = "closed"
            e["consecutiveFailures"] = 0
            e["cooldownUntil"] = 0.0

    def _merge_quota_headers(self, dst: Dict[str, Any], headers: Dict[str, str]) -> None:
        lower = {str(k).lower(): str(v) for k, v in headers.items() if v is not None}
        for hk, label in (
            ("x-ratelimit-remaining-requests", "remainingRequests"),
            ("x-ratelimit-limit-requests", "limitRequests"),
            ("x-ratelimit-remaining-tokens", "remainingTokens"),
            ("x-ratelimit-limit-tokens", "limitTokens"),
            ("x-ratelimit-reset-requests", "resetRequests"),
            ("x-ratelimit-reset-tokens", "resetTokens"),
            ("retry-after", "retryAfter"),
        ):
            if hk in lower:
                dst[label] = lower[hk]
        dst["updatedAt"] = round(time.time(), 1)

    def get_avg_latency(self, provider: str) -> Optional[float]:
        with self._lock:
            vals = self._entry(provider)["latenciesMs"]
            return round(sum(vals) / len(vals), 1) if vals else None

    def get_provider_snapshot(self, provider: str) -> Dict[str, Any]:
        now = time.time()
        with self._lock:
            e = self._entry(provider)
            # Refresh half_open state lazily for reporting
            state = e["state"]
            if state == "open" and now >= e["cooldownUntil"]:
                state = "half_open"
            reqs = e["totalRequests"]
            fails = e["totalFailures"]
            lats = list(e["latenciesMs"])
            ttfts = list(e["ttftMs"])
            tpss = list(e["tps"])
            return {
                "circuitState": state,
                "cooldownRemainingSec": max(0, round(e["cooldownUntil"] - now, 1)) if state == "open" else 0,
                "consecutiveFailures": e["consecutiveFailures"],
                "totalRequests": reqs,
                "totalSuccesses": e["totalSuccesses"],
                "totalFailures": fails,
                "totalRateLimits": e["totalRateLimits"],
                "errorRate": round((fails / reqs) * 100.0, 1) if reqs else 0.0,
                "avgLatencyMs": round(sum(lats) / len(lats), 1) if lats else None,
                "avgTtftMs": round(sum(ttfts) / len(ttfts), 1) if ttfts else None,
                "avgTps": round(sum(tpss) / len(tpss), 1) if tpss else None,
                "lastSuccessAt": e["lastSuccessAt"],
                "lastError": e["lastError"],
                "lastErrorCode": e["lastErrorCode"],
                "lastErrorAt": e["lastErrorAt"],
                "quota": dict(e["quotaInfo"]),
            }

    def get_telemetry_summary(self, cache_stats: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        with self._lock:
            events = list(self._global_events)
            ok_events = [ev for ev in events if ev.get("ok")]
            ttfts = [ev["ttftMs"] for ev in ok_events if ev.get("ttftMs") is not None]
            lats = [ev["latencyMs"] for ev in ok_events if ev.get("latencyMs") is not None]
            tpss = [ev["tps"] for ev in ok_events if ev.get("tps") is not None]
            return {
                "recentRequests": len(events),
                "recentSuccesses": len(ok_events),
                "recentFailures": len(events) - len(ok_events),
                "avgTtftMs": round(sum(ttfts) / len(ttfts), 1) if ttfts else None,
                "avgLatencyMs": round(sum(lats) / len(lats), 1) if lats else None,
                "avgTps": round(sum(tpss) / len(tpss), 1) if tpss else None,
                "cache": cache_stats or {},
                "recentEvents": events[-25:][::-1],
            }
