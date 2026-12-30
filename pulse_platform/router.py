"""Pulse AI Smart Router — Free-Only enforcement, 10 intelligence modes & fallback chains."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple

from .discovery import ModelRegistry
from .health import ProviderHealthStore
from .providers import PROVIDER_SPECS, is_provider_env_configured, is_trial_gate_open


INTELLIGENCE_MODES: List[Dict[str, Any]] = [
    {"id": "pulse-auto", "name": "Pulse Auto", "badge": "Smart", "description": "Automatically selects the fastest, best free model for your task, context & attachments."},
    {"id": "pulse-instant", "name": "Pulse Instant", "badge": "Speed", "description": "Lowest-latency free model (prioritizes Groq GPT-OSS 20B & fast endpoints)."},
    {"id": "pulse-balanced", "name": "Pulse Balanced", "badge": "Daily", "description": "Balanced quality, speed and quota across Groq, Gemini & OpenRouter free models."},
    {"id": "pulse-deep-think", "name": "Pulse Deep Think", "badge": "Reasoning", "description": "Deep multi-step reasoning (prioritizes Groq GPT-OSS 120B, Gemini & free reasoning models)."},
    {"id": "pulse-research", "name": "Pulse Research", "badge": "Search", "description": "Live web search & long-context synthesis across tools-enabled and 1M-context models."},
    {"id": "pulse-coding", "name": "Pulse Coding", "badge": "Code", "description": "Code generation, debugging & architecture using reasoning + code-interpreter models."},
    {"id": "pulse-vision", "name": "Pulse Vision", "badge": "Vision", "description": "Multimodal image, screenshot, chart & document analysis (Gemini / Qwen Vision)."},
    {"id": "pulse-voice", "name": "Pulse Voice", "badge": "Voice", "description": "Ultra-low-latency concise replies tuned for real-time speech & continuous conversation."},
    {"id": "pulse-creative", "name": "Pulse Creative", "badge": "Write", "description": "Expressive writing, storytelling, ideation & multilingual polish."},
    {"id": "manual", "name": "Manual Model Selection", "badge": "Manual", "description": "Pin an exact provider and model ID (still obeys Free Only & circuit breakers)."},
]
MODE_IDS = {m["id"] for m in INTELLIGENCE_MODES}

_CODE_RE = re.compile(r"(```|\b(def |class |function |const |import |SELECT |CREATE TABLE|docker|regex|debug|traceback|exception|api|sql|python|javascript|typescript|java|rust|golang|html|css)\b)", re.I)
_REASON_RE = re.compile(r"\b(prove|derive|analyze|analyse|compare|architecture|trade-?off|step by step|why does|strategy|theorem|optimize|complex|multi-step|benchmark|evaluate)\b", re.I)
_RESEARCH_RE = re.compile(r"\b(latest|today|202[5-9]|current|news|recent|price of|who won|release date|sources|cite|research|compare plans)\b", re.I)
_CREATIVE_RE = re.compile(r"\b(story|poem|script|caption|headline|essay|brainstorm|creative|lyrics|dialogue|slogan|rewrite in|tone)\b", re.I)
_NON_LATIN_RE = re.compile(r"[\u0900-\u097F\u0C00-\u0C7F\u0B80-\u0BFF\u0C80-\u0CFF\u0D00-\u0D7F\u0600-\u06FF\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]")


@dataclass
class RouteCandidate:
    provider: str
    model: str
    score: float
    reason: str
    free_tier_eligible: bool
    supports_vision: bool = False
    supports_tools: bool = False
    reasoning_effort: Optional[str] = None
    context_window: Optional[int] = None


@dataclass
class RoutePlan:
    mode: str
    effective_intent: str
    free_only: bool
    candidates: List[RouteCandidate] = field(default_factory=list)
    skipped: List[Dict[str, str]] = field(default_factory=list)
    use_multi_model: bool = False
    estimated_tokens: int = 0
    has_images: bool = False
    has_documents: bool = False
    multilingual: bool = False
    error: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        return {
            "mode": self.mode,
            "effectiveIntent": self.effective_intent,
            "freeOnly": self.free_only,
            "useMultiModel": self.use_multi_model,
            "estimatedTokens": self.estimated_tokens,
            "hasImages": self.has_images,
            "hasDocuments": self.has_documents,
            "multilingual": self.multilingual,
            "error": self.error,
            "candidates": [
                {
                    "provider": c.provider,
                    "model": c.model,
                    "score": round(c.score, 2),
                    "reason": c.reason,
                    "freeTierEligible": c.free_tier_eligible,
                    "supportsVision": c.supports_vision,
                    "supportsTools": c.supports_tools,
                    "reasoningEffort": c.reasoning_effort,
                    "contextWindow": c.context_window,
                }
                for c in self.candidates
            ],
            "skipped": self.skipped,
        }


def analyze_request(messages: List[Dict[str, Any]], web_search: bool = False, code_interpreter: bool = False) -> Dict[str, Any]:
    total_chars = 0
    has_images = False
    has_docs = False
    multilingual = False
    last_user_text = ""

    for m in messages:
        content = m.get("content")
        if isinstance(content, list):
            for part in content:
                if not isinstance(part, dict):
                    continue
                if part.get("type") == "image_url":
                    has_images = True
                elif part.get("type") in ("file", "document"):
                    has_docs = True
                elif part.get("type") == "text":
                    t = str(part.get("text") or "")
                    total_chars += len(t)
                    if m.get("role") == "user":
                        last_user_text = t
        elif isinstance(content, str):
            total_chars += len(content)
            if m.get("role") == "user":
                last_user_text = content

    if _NON_LATIN_RE.search(last_user_text):
        multilingual = True
    if any(k in last_user_text.lower() for k in ("translate", "hindi", "telugu", "tamil", "spanish", "french", "german", "japanese", "arabic")):
        multilingual = True

    est_tokens = max(1, total_chars // 4)
    has_code = bool(_CODE_RE.search(last_user_text)) or code_interpreter
    has_reasoning = bool(_REASON_RE.search(last_user_text)) or len(last_user_text) > 500
    needs_research = bool(web_search or _RESEARCH_RE.search(last_user_text))
    is_creative = bool(_CREATIVE_RE.search(last_user_text))
    is_long_ctx = est_tokens > 24000 or has_docs

    if has_images:
        intent = "vision"
    elif is_long_ctx:
        intent = "long_context"
    elif needs_research:
        intent = "research"
    elif has_code:
        intent = "coding"
    elif has_reasoning:
        intent = "reasoning"
    elif is_creative:
        intent = "creative"
    elif len(last_user_text) < 120:
        intent = "instant"
    else:
        intent = "balanced"

    return {
        "estimatedTokens": est_tokens,
        "hasImages": has_images,
        "hasDocuments": has_docs,
        "multilingual": multilingual,
        "hasCode": has_code,
        "hasReasoning": has_reasoning,
        "needsResearch": needs_research,
        "isLongContext": is_long_ctx,
        "intent": intent,
        "lastUserText": last_user_text,
    }


class SmartRouter:
    """Selects optimal eligible provider+model chain with strict Free Only enforcement."""

    def __init__(self, registry: ModelRegistry, health: ProviderHealthStore) -> None:
        self.registry = registry
        self.health = health

    def plan(
        self,
        messages: List[Dict[str, Any]],
        mode: str = "pulse-auto",
        manual_provider: Optional[str] = None,
        manual_model: Optional[str] = None,
        web_search: bool = False,
        code_interpreter: bool = False,
        force_free_only: Optional[bool] = None,
        reasoning_effort: Optional[str] = None,
    ) -> RoutePlan:
        prefs = self.health.get_prefs()
        free_only = prefs.get("freeOnly", True) if force_free_only is None else bool(force_free_only)
        auto_fallback = bool(prefs.get("autoFallback", True))
        max_fallbacks = int(prefs.get("maxFallbacks", 4))
        multi_enabled = bool(prefs.get("multiModelEnabled", True))

        norm_mode = (mode or "pulse-auto").strip().lower()
        if norm_mode not in MODE_IDS:
            norm_mode = "pulse-auto"

        info = analyze_request(messages, web_search=web_search, code_interpreter=code_interpreter)
        effective_intent = info["intent"] if norm_mode == "pulse-auto" else norm_mode.replace("pulse-", "")
        if info["hasImages"] and norm_mode != "manual":
            effective_intent = "vision"

        plan = RoutePlan(
            mode=norm_mode,
            effective_intent=effective_intent,
            free_only=free_only,
            estimated_tokens=info["estimatedTokens"],
            has_images=info["hasImages"],
            has_documents=info["hasDocuments"],
            multilingual=info["multilingual"],
        )

        # Build pool of eligible chat models across healthy, enabled, configured providers
        pool: List[Dict[str, Any]] = []
        for pid in PROVIDER_SPECS:
            if not self.health.is_provider_enabled(pid):
                plan.skipped.append({"provider": pid, "reason": "Disabled in AI Providers settings"})
                continue
            if not is_provider_env_configured(pid):
                plan.skipped.append({"provider": pid, "reason": "API key / configuration not set in environment"})
                continue
            gate_ok, gate_msg = is_trial_gate_open(pid)
            if not gate_ok:
                plan.skipped.append({"provider": pid, "reason": gate_msg})
                continue
            if not self.health.is_available(pid):
                snap = self.health.get_provider_snapshot(pid)
                plan.skipped.append({"provider": pid, "reason": f"Circuit open (cooldown {snap['cooldownRemainingSec']}s)"})
                continue

            models = self.registry.get_provider_models(pid)
            if not models:
                # Never fabricate pricing for OpenRouter when discovery hasn't run — keep openrouter/free only as safe zero-price meta-router
                if pid == "groq":
                    models = [
                        {"id": "openai/gpt-oss-20b", "provider": "groq", "isChatModel": True, "freeTierEligible": True, "reasoning": True, "toolCalling": True, "inputModalities": ["text"], "contextWindow": 131072, "available": True},
                        {"id": "openai/gpt-oss-120b", "provider": "groq", "isChatModel": True, "freeTierEligible": True, "reasoning": True, "toolCalling": True, "inputModalities": ["text"], "contextWindow": 131072, "available": True},
                        {"id": "qwen/qwen3.8-27b", "provider": "groq", "isChatModel": True, "freeTierEligible": True, "reasoning": True, "toolCalling": False, "inputModalities": ["text", "image"], "contextWindow": 131072, "available": True},
                    ]
                elif pid == "gemini":
                    models = [
                        {"id": "gemini-2.5-flash", "provider": "gemini", "isChatModel": True, "freeTierEligible": True, "reasoning": True, "toolCalling": True, "inputModalities": ["text", "image", "audio", "pdf"], "contextWindow": 1048576, "available": True},
                        {"id": "gemini-2.5-flash-lite", "provider": "gemini", "isChatModel": True, "freeTierEligible": True, "reasoning": False, "toolCalling": True, "inputModalities": ["text", "image"], "contextWindow": 1048576, "available": True},
                    ]
                elif pid == "openrouter":
                    models = [
                        {"id": "openrouter/free", "provider": "openrouter", "isChatModel": True, "freeTierEligible": True, "reasoning": True, "toolCalling": True, "inputModalities": ["text"], "contextWindow": 128000, "available": True},
                    ]
                elif pid == "cloudflare":
                    models = [
                        {"id": "@cf/meta/llama-3.3-70b-instruct-fp8-fast", "provider": "cloudflare", "isChatModel": True, "freeTierEligible": True, "reasoning": False, "toolCalling": False, "inputModalities": ["text"], "contextWindow": 32768, "available": True},
                    ]

            for m in models:
                if not m.get("available", True) or not m.get("isChatModel", True):
                    continue
                if free_only and not m.get("freeTierEligible", False):
                    continue
                if free_only and pid == "openrouter" and not (
                    m["id"] == "openrouter/free" or m["id"].endswith(":free") or m.get("freeTierEligible") is True
                ):
                    continue
                pool.append(m)

        # Manual model selection first (obeying Free Only!)
        if norm_mode == "manual" and manual_provider and manual_model:
            matched = [m for m in pool if m["provider"] == manual_provider and m["id"] == manual_model]
            if not matched:
                if free_only and self._is_known_paid(manual_provider, manual_model):
                    plan.error = f"Free Only mode blocked '{manual_provider}/{manual_model}' because it is not confirmed free. Switch to an eligible free model or turn off Free Only mode."
                    return plan
                if not is_provider_env_configured(manual_provider):
                    plan.error = f"Provider '{manual_provider}' is not configured on this server."
                    return plan
                gate_ok, gate_msg = is_trial_gate_open(manual_provider)
                if not gate_ok:
                    plan.error = gate_msg
                    return plan
                # Allow manual model only if provider is enabled & healthy & not known paid in free-only mode
                if not self.health.is_provider_enabled(manual_provider):
                    plan.error = f"Provider '{manual_provider}' is disabled in AI Providers settings."
                    return plan
                if not self.health.is_available(manual_provider):
                    plan.error = f"Provider '{manual_provider}' is temporarily in cooldown."
                    return plan
                if free_only and manual_provider == "openrouter" and not (manual_model == "openrouter/free" or manual_model.endswith(":free")):
                    plan.error = f"Free Only mode blocked OpenRouter model '{manual_model}'. Select a ':free' model or 'openrouter/free'."
                    return plan
                matched = [{
                    "id": manual_model,
                    "provider": manual_provider,
                    "freeTierEligible": not self._is_known_paid(manual_provider, manual_model),
                    "inputModalities": ["text", "image"] if info["hasImages"] else ["text"],
                    "toolCalling": manual_provider == "groq" and "gpt-oss" in manual_model,
                    "contextWindow": 131072,
                }]
            chosen = matched[0]
            plan.candidates.append(self._to_candidate(chosen, 100.0, "Manual selection", effective_intent, reasoning_effort))
            if auto_fallback:
                for extra in self._score_pool(pool, effective_intent, info, web_search, code_interpreter, reasoning_effort):
                    if (extra.provider, extra.model) != (chosen["provider"], chosen["id"]):
                        plan.candidates.append(extra)
                        if len(plan.candidates) >= 1 + max_fallbacks:
                            break
            return plan

        if not pool:
            plan.error = (
                "No eligible free AI provider is currently available. "
                "Check API keys in server environment variables, wait for any rate-limit cooldown, "
                "or verify provider status in Settings → AI Providers."
                if free_only
                else "No configured, healthy AI provider is available right now."
            )
            return plan

        scored = self._score_pool(pool, effective_intent, info, web_search, code_interpreter, reasoning_effort)
        if not scored:
            plan.error = "No eligible model supports the required attachments or free-tier policy."
            return plan

        limit = (1 + max_fallbacks) if auto_fallback else 1
        plan.candidates = scored[:limit]

        # Decide whether multi-model synthesis is justified (deep-think / research only when multiple providers & enabled)
        distinct_providers = {c.provider for c in plan.candidates}
        if multi_enabled and norm_mode in ("pulse-deep-think", "pulse-research") and len(distinct_providers) >= 2:
            plan.use_multi_model = True

        return plan

    def _is_known_paid(self, provider: str, model_id: str) -> bool:
        for m in self.registry.get_provider_models(provider):
            if m["id"] == model_id:
                return not m.get("freeTierEligible", False)
        return provider == "cerebras"

    def _to_candidate(
        self,
        m: Dict[str, Any],
        score: float,
        reason: str,
        intent: str,
        reasoning_effort: Optional[str],
    ) -> RouteCandidate:
        pid = m["provider"]
        mid = m["id"]
        in_mods = [str(x).lower() for x in (m.get("inputModalities") or ["text"])]
        eff = reasoning_effort
        if eff not in ("low", "medium", "high"):
            eff = "high" if intent == "deep-think" else ("medium" if intent in ("reasoning", "coding") else "low")
        return RouteCandidate(
            provider=pid,
            model=mid,
            score=score,
            reason=reason,
            free_tier_eligible=bool(m.get("freeTierEligible", False)),
            supports_vision="image" in in_mods,
            supports_tools=bool(m.get("toolCalling", False)),
            reasoning_effort=eff if (pid == "groq" and "gpt-oss" in mid.lower()) else None,
            context_window=m.get("contextWindow"),
        )

    def _score_pool(
        self,
        pool: List[Dict[str, Any]],
        intent: str,
        info: Dict[str, Any],
        web_search: bool,
        code_interpreter: bool,
        reasoning_effort: Optional[str],
    ) -> List[RouteCandidate]:
        scored: List[RouteCandidate] = []
        est_tokens = info["estimatedTokens"]
        has_images = info["hasImages"]
        multilingual = info["multilingual"]

        for m in pool:
            pid = m["provider"]
            mid = m["id"]
            lid = mid.lower()
            in_mods = [str(x).lower() for x in (m.get("inputModalities") or ["text"])]
            supports_vision = "image" in in_mods
            supports_tools = bool(m.get("toolCalling", False))
            ctx = m.get("contextWindow") or 64000

            # Hard capability filter for image attachments
            if has_images and not supports_vision:
                continue

            # Provider user-priority bonus (priority 1 gets +18, priority 8 gets +4)
            prio = self.health.get_provider_priority(pid)
            score = max(0.0, 20.0 - prio * 2.0)
            reasons: List[str] = []

            # Context window suitability
            if est_tokens > ctx * 0.9:
                score -= 50.0
                reasons.append("context tight")
            elif info["isLongContext"] and ctx >= 200000:
                score += 45.0
                reasons.append("long context")

            # Intent-specific scoring per user architecture policy
            if intent in ("instant", "voice"):
                if pid == "groq" and "gpt-oss-20b" in lid:
                    score += 55.0
                    reasons.append("Groq GPT-OSS 20B ultra-fast")
                elif pid == "groq" and "8b" in lid:
                    score += 42.0
                    reasons.append("fast instant model")
                elif pid == "gemini" and "flash-lite" in lid:
                    score += 40.0
                    reasons.append("Gemini Flash-Lite fast")
                elif pid == "openrouter" and "free" in lid:
                    score += 22.0
                    reasons.append("OpenRouter free")
            elif intent in ("reasoning", "deep-think", "coding"):
                if pid == "groq" and "gpt-oss-120b" in lid:
                    score += 60.0
                    reasons.append("Groq GPT-OSS 120B flagship reasoning")
                elif pid == "gemini" and ("pro" in lid or "flash" in lid):
                    score += 36.0
                    reasons.append("Gemini reasoning")
                elif pid == "openrouter" and (m.get("reasoning") or "r1" in lid or "coder" in lid):
                    score += 38.0
                    reasons.append("OpenRouter free reasoning/coding")
                elif pid == "groq" and "gpt-oss-20b" in lid:
                    score += 30.0
                    reasons.append("fast reasoning fallback")
            elif intent in ("research",):
                if (web_search or code_interpreter) and pid == "groq" and "gpt-oss-120b" in lid:
                    score += 62.0
                    reasons.append("Groq tools (Web Search / Code)")
                elif (web_search or code_interpreter) and supports_tools:
                    score += 40.0
                    reasons.append("tool-calling capable")
                elif pid == "gemini" and ctx >= 500000:
                    score += 44.0
                    reasons.append("Gemini 1M long-context")
            elif intent in ("vision", "multimodal"):
                if pid == "gemini" and supports_vision and "flash" in lid:
                    score += 58.0
                    reasons.append("Gemini multimodal vision")
                elif pid == "groq" and "qwen3.8-27b" in lid:
                    score += 52.0
                    reasons.append("Groq Qwen Vision")
                elif supports_vision:
                    score += 32.0
                    reasons.append("vision capable")
            elif intent == "long_context":
                if pid == "gemini" and ctx >= 500000:
                    score += 65.0
                    reasons.append("Gemini 1M context")
                elif ctx >= 128000:
                    score += 28.0
                    reasons.append("large context")
            elif intent == "creative":
                if pid == "gemini" and "flash" in lid:
                    score += 40.0
                    reasons.append("Gemini expressive writing")
                elif pid == "groq" and "gpt-oss-120b" in lid:
                    score += 38.0
                    reasons.append("Groq GPT-OSS 120B quality")
                elif pid == "openrouter" and "free" in lid:
                    score += 28.0
                    reasons.append("OpenRouter free creative")
            else:  # balanced
                if pid == "groq" and "gpt-oss-20b" in lid:
                    score += 42.0
                    reasons.append("fast balanced Groq")
                elif pid == "groq" and "gpt-oss-120b" in lid:
                    score += 38.0
                    reasons.append("strong Groq reasoning")
                elif pid == "gemini" and "flash" in lid:
                    score += 36.0
                    reasons.append("multimodal Gemini")
                elif pid == "openrouter" and ("openrouter/free" == lid or ":free" in lid):
                    score += 26.0
                    reasons.append("OpenRouter free")
                elif pid == "cloudflare":
                    score += 20.0
                    reasons.append("Cloudflare Workers AI fallback")

            # Multilingual boost for Gemini
            if multilingual and pid == "gemini":
                score += 22.0
                reasons.append("strong multilingual support")

            # Observed latency boost/penalty
            avg_lat = self.health.get_avg_latency(pid)
            if avg_lat is not None:
                if avg_lat < 900:
                    score += 10.0
                elif avg_lat < 2000:
                    score += 4.0
                elif avg_lat > 6000:
                    score -= 10.0

            # Free-tier preference
            if m.get("freeTierEligible"):
                score += 8.0

            # Tool support bonus when explicitly requested
            if (web_search or code_interpreter) and supports_tools:
                score += 18.0
                reasons.append("supports requested tools")

            # Restrict dev/eval providers behind production-safe priorities
            if pid in ("nvidia", "cohere"):
                score -= 12.0
                reasons.append("dev/eval trial")
            elif pid == "ollama":
                score -= 6.0
                reasons.append("local Ollama")

            eff = reasoning_effort
            if eff not in ("low", "medium", "high"):
                if intent in ("deep-think", "reasoning", "coding"):
                    eff = "high" if intent == "deep-think" else "medium"
                else:
                    eff = "low"

            scored.append(RouteCandidate(
                provider=pid,
                model=mid,
                score=score,
                reason=", ".join(reasons) or f"{PROVIDER_SPECS[pid].name} eligible",
                free_tier_eligible=bool(m.get("freeTierEligible", False)),
                supports_vision=supports_vision,
                supports_tools=supports_tools,
                reasoning_effort=eff if (pid == "groq" and "gpt-oss" in lid) else None,
                context_window=ctx,
            ))

        scored.sort(key=lambda c: c.score, reverse=True)
        # Deduplicate (provider, model) while keeping best score order
        seen = set()
        unique: List[RouteCandidate] = []
        for c in scored:
            key = (c.provider, c.model)
            if key not in seen:
                seen.add(key)
                unique.append(c)
        return unique
