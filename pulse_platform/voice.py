"""Advanced Voice engine — Groq Whisper STT, verified Orpheus / Gemini TTS & browser-native voices."""

from __future__ import annotations

import base64
import json
from typing import Any, Dict, List, Optional, Tuple

from .discovery import ModelRegistry
from .providers import build_auth_headers, get_provider_credentials, http_json_request, is_provider_env_configured


BROWSER_VOICES: List[Dict[str, Any]] = [
    {"id": "browser:auto", "provider": "browser", "name": "Browser Native (Auto)", "language": "multi", "styles": ["neutral", "concise", "warm"], "freeTierEligible": True, "available": True},
]

ORPHEUS_VOICES = [
    {"id": "orpheus:autumn", "voice": "autumn", "name": "Autumn (Orpheus)", "language": "en", "styles": ["warm", "conversational", "calm"]},
    {"id": "orpheus:diana", "voice": "diana", "name": "Diana (Orpheus)", "language": "en", "styles": ["clear", "professional", "neutral"]},
    {"id": "orpheus:hannah", "voice": "hannah", "name": "Hannah (Orpheus)", "language": "en", "styles": ["friendly", "energetic"]},
    {"id": "orpheus:austin", "voice": "austin", "name": "Austin (Orpheus)", "language": "en", "styles": ["confident", "neutral"]},
    {"id": "orpheus:daniel", "voice": "daniel", "name": "Daniel (Orpheus)", "language": "en", "styles": ["calm", "narration"]},
    {"id": "orpheus:troy", "voice": "troy", "name": "Troy (Orpheus)", "language": "en", "styles": ["bold", "conversational"]},
]

GEMINI_TTS_VOICES = [
    {"id": "gemini:Kore", "voice": "Kore", "name": "Kore (Gemini)", "language": "multi", "styles": ["firm", "clear", "multilingual"]},
    {"id": "gemini:Puck", "voice": "Puck", "name": "Puck (Gemini)", "language": "multi", "styles": ["upbeat", "friendly", "multilingual"]},
    {"id": "gemini:Aoede", "voice": "Aoede", "name": "Aoede (Gemini)", "language": "multi", "styles": ["breezy", "warm", "multilingual"]},
    {"id": "gemini:Charon", "voice": "Charon", "name": "Charon (Gemini)", "language": "multi", "styles": ["informative", "calm", "multilingual"]},
]


class VoiceEngine:
    """Checks real provider capabilities & free-tier eligibility before advertising any voice."""

    def __init__(self, registry: ModelRegistry) -> None:
        self.registry = registry

    def _find_orpheus_model(self) -> Optional[Dict[str, Any]]:
        for m in self.registry.get_provider_models("groq"):
            if "orpheus" in str(m.get("id", "")).lower() and m.get("available"):
                return m
        return None

    def _find_gemini_tts_model(self) -> Optional[Dict[str, Any]]:
        for m in self.registry.get_provider_models("gemini"):
            mid = str(m.get("id", "")).lower()
            if "tts" in mid and m.get("available"):
                return m
        return None

    def get_capabilities(self, free_only: bool = True) -> Dict[str, Any]:
        groq_ok = is_provider_env_configured("groq")
        gemini_ok = is_provider_env_configured("gemini")
        orpheus_m = self._find_orpheus_model() if groq_ok else None
        gemini_tts_m = self._find_gemini_tts_model() if gemini_ok else None

        stt_models: List[str] = []
        if groq_ok:
            discovered = [m["id"] for m in self.registry.get_provider_models("groq") if m.get("isStt")]
            stt_models = discovered or ["whisper-large-v3", "whisper-large-v3-turbo"]

        voices: List[Dict[str, Any]] = []
        if orpheus_m and (not free_only or orpheus_m.get("freeTierEligible", False)):
            for v in ORPHEUS_VOICES:
                voices.append({**v, "provider": "groq", "model": orpheus_m["id"], "freeTierEligible": bool(orpheus_m.get("freeTierEligible")), "available": True})
        if gemini_tts_m and (not free_only or gemini_tts_m.get("freeTierEligible", False)):
            for v in GEMINI_TTS_VOICES:
                voices.append({**v, "provider": "gemini", "model": gemini_tts_m["id"], "freeTierEligible": bool(gemini_tts_m.get("freeTierEligible")), "available": True})
        voices.extend(BROWSER_VOICES)

        return {
            "stt": {
                "provider": "groq" if groq_ok else "browser",
                "available": groq_ok,
                "models": stt_models,
                "browserFallback": True,
            },
            "tts": {
                "orpheusAvailable": bool(orpheus_m and (not free_only or orpheus_m.get("freeTierEligible", False))),
                "orpheusModel": orpheus_m["id"] if orpheus_m else None,
                "geminiTtsAvailable": bool(gemini_tts_m and (not free_only or gemini_tts_m.get("freeTierEligible", False))),
                "geminiTtsModel": gemini_tts_m["id"] if gemini_tts_m else None,
                "browserFallback": True,
            },
            "voices": voices,
            "languages": [
                {"code": "en-IN", "label": "English (India)"},
                {"code": "en-US", "label": "English (US)"},
                {"code": "hi-IN", "label": "हिन्दी · Hindi"},
                {"code": "te-IN", "label": "తెలుగు · Telugu"},
                {"code": "ta-IN", "label": "தமிழ் · Tamil"},
                {"code": "es-ES", "label": "Español"},
                {"code": "fr-FR", "label": "Français"},
                {"code": "auto", "label": "Auto-detect"},
            ],
            "speeds": [0.75, 0.9, 1.0, 1.15, 1.25, 1.5],
        }

    def synthesize(self, text: str, voice_id: str = "browser:auto", speed: float = 1.0, style: str = "neutral", free_only: bool = True) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        clean = (text or "").strip()[:1200]
        if not clean:
            return None, "Text is required for TTS."
        spd = max(0.5, min(2.0, float(speed or 1.0)))

        if voice_id.startswith("browser:"):
            return {"fallback": "browser", "text": clean, "speed": spd, "style": style}, None

        if voice_id.startswith("orpheus:"):
            orpheus_m = self._find_orpheus_model()
            if not orpheus_m:
                return None, "Groq Orpheus TTS model is not currently available on your Groq account. Use browser voices."
            if free_only and not orpheus_m.get("freeTierEligible", False):
                return None, "Orpheus TTS blocked by Free Only mode."
            voice_name = voice_id.split(":", 1)[1]
            api_key, base_url = get_provider_credentials("groq")
            try:
                from .providers import get_http_client, httpx
                if httpx is None:
                    return None, "httpx required for binary TTS streaming."
                client = get_http_client(timeout=30.0)
                resp = client.post(
                    f"{base_url}/audio/speech",
                    headers=build_auth_headers("groq", api_key),
                    json={"model": orpheus_m["id"], "voice": voice_name, "input": clean, "response_format": "wav"},
                    timeout=30.0,
                )
                if resp.status_code >= 400:
                    return None, f"Orpheus TTS error ({resp.status_code}): {resp.text[:200]}"
                b64 = base64.b64encode(resp.content).decode("ascii")
                return {"audioDataUrl": f"data:audio/wav;base64,{b64}", "provider": "groq", "model": orpheus_m["id"], "voice": voice_name}, None
            except Exception as e:
                return None, f"Orpheus TTS failed: {e}"

        if voice_id.startswith("gemini:"):
            gemini_tts_m = self._find_gemini_tts_model()
            if not gemini_tts_m:
                return None, "Gemini TTS model is not currently available on your configured Gemini key. Use browser voices."
            if free_only and not gemini_tts_m.get("freeTierEligible", False):
                return None, "Gemini TTS blocked by Free Only mode."
            voice_name = voice_id.split(":", 1)[1]
            api_key, _ = get_provider_credentials("gemini")
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{gemini_tts_m['id']}:generateContent?key={api_key}"
            prompt_text = f"Speak in a {style} tone: {clean}" if style and style != "neutral" else clean
            payload = {
                "contents": [{"parts": [{"text": prompt_text}]}],
                "generationConfig": {
                    "responseModalities": ["AUDIO"],
                    "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice_name}}},
                },
            }
            code, _, data, err = http_json_request("POST", url, payload=payload, timeout=35.0)
            if err or code >= 400:
                return None, f"Gemini TTS error ({code}): {err}"
            try:
                part = data["candidates"][0]["content"]["parts"][0]["inlineData"]
                mime = part.get("mimeType") or "audio/L16;codec=pcm;rate=24000"
                return {"audioDataUrl": f"data:{mime};base64,{part['data']}", "provider": "gemini", "model": gemini_tts_m["id"], "voice": voice_name}, None
            except Exception:
                return None, "Gemini TTS returned an unexpected payload."

        return {"fallback": "browser", "text": clean, "speed": spd, "style": style}, None
