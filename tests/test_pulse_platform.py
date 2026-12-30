"""Comprehensive unit & mocked integration tests for Pulse AI Pro Multi-Provider Platform."""

from __future__ import annotations

import os
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock

from pulse_platform import (
    INTELLIGENCE_MODES,
    PROVIDER_SPECS,
    ModelRegistry,
    ProviderHealthStore,
    ResponseCache,
    SmartRouter,
    VoiceEngine,
    compress_context,
    execute_stream,
    execute_sync,
    parse_retry_after,
)
from pulse_platform.providers import is_trial_gate_open, mask_env_presence


def make_env(**overrides):
    base = {
        "PULSE_ENV": "production",
        "GROQ_API_KEY": "",
        "GEMINI_API_KEY": "",
        "OPENROUTER_API_KEY": "",
        "CLOUDFLARE_API_TOKEN": "",
        "CLOUDFLARE_ACCOUNT_ID": "",
        "NVIDIA_API_KEY": "",
        "NVIDIA_ALLOW_TRIAL": "false",
        "COHERE_API_KEY": "",
        "COHERE_ALLOW_TRIAL": "false",
        "CEREBRAS_API_KEY": "",
        "CEREBRAS_CREDITS_ACTIVE": "false",
        "OLLAMA_ENABLED": "false",
    }
    base.update(overrides)
    return base


class TestPulsePlatform(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.state_file = Path(self.tmp.name) / "state.json"
        self.health = ProviderHealthStore(failure_threshold=2, base_cooldown_seconds=10.0, state_file=self.state_file)
        self.registry = ModelRegistry(self.health, ttl_seconds=900)
        self.router = SmartRouter(self.registry, self.health)
        self.cache = ResponseCache(max_entries=10)
        self.voice = VoiceEngine(self.registry)

    def tearDown(self):
        self.tmp.cleanup()

    def test_all_eight_providers_and_ten_modes_registered(self):
        for pid in ("groq", "gemini", "openrouter", "cloudflare", "nvidia", "cohere", "cerebras", "ollama"):
            self.assertIn(pid, PROVIDER_SPECS)
        self.assertEqual(len(INTELLIGENCE_MODES), 10)
        ids = {m["id"] for m in INTELLIGENCE_MODES}
        for required in ("pulse-auto", "pulse-instant", "pulse-balanced", "pulse-deep-think", "pulse-research", "pulse-coding", "pulse-vision", "pulse-voice", "pulse-creative", "manual"):
            self.assertIn(required, ids)

    def test_retry_after_parsing(self):
        self.assertEqual(parse_retry_after("42"), 42.0)
        self.assertEqual(parse_retry_after("0"), 1.0)
        self.assertEqual(parse_retry_after("9999", max_seconds=300.0), 300.0)
        self.assertEqual(parse_retry_after("invalid", default_seconds=17.0), 17.0)
        self.assertEqual(parse_retry_after(None, default_seconds=12.0), 12.0)

    def test_circuit_breaker_rate_limit_cooldown_and_recovery(self):
        self.assertTrue(self.health.is_available("groq"))
        cd = self.health.record_failure("groq", "openai/gpt-oss-20b", 429, "Rate limit exceeded", retry_after="5")
        self.assertEqual(cd, 5.0)
        self.assertFalse(self.health.is_available("groq"))
        snap = self.health.get_provider_snapshot("groq")
        self.assertEqual(snap["circuitState"], "open")
        self.assertEqual(snap["totalRateLimits"], 1)
        # Simulate cooldown elapsed -> half_open
        self.assertTrue(self.health.is_available("groq", now=time.time() + 10.0))
        self.health.record_success("groq", "openai/gpt-oss-20b", latency_ms=220.0, ttft_ms=90.0, tps=150.0)
        self.assertEqual(self.health.get_provider_snapshot("groq")["circuitState"], "closed")

    def test_invalid_key_opens_circuit_breaker_longer(self):
        cd = self.health.record_failure("openrouter", "openrouter/free", 401, "Invalid API key")
        self.assertGreaterEqual(cd, 60.0)
        self.assertFalse(self.health.is_available("openrouter"))

    def test_trial_and_credit_gates_strictly_enforced(self):
        with mock.patch.dict(os.environ, make_env(PULSE_ENV="production", NVIDIA_API_KEY="nv-test", NVIDIA_ALLOW_TRIAL="true", COHERE_API_KEY="ch-test", COHERE_ALLOW_TRIAL="true", CEREBRAS_API_KEY="cb-test", CEREBRAS_CREDITS_ACTIVE="false"), clear=True):
            ok_nv, _ = is_trial_gate_open("nvidia")
            ok_co, _ = is_trial_gate_open("cohere")
            ok_cb, _ = is_trial_gate_open("cerebras")
            self.assertFalse(ok_nv)
            self.assertFalse(ok_co)
            self.assertFalse(ok_cb)
        with mock.patch.dict(os.environ, make_env(PULSE_ENV="development", NVIDIA_API_KEY="nv-test", NVIDIA_ALLOW_TRIAL="true", CEREBRAS_API_KEY="cb-test", CEREBRAS_CREDITS_ACTIVE="true"), clear=True):
            self.assertTrue(is_trial_gate_open("nvidia")[0])
            self.assertTrue(is_trial_gate_open("cerebras")[0])

    def test_smart_router_picks_groq_20b_fast_and_120b_reasoning(self):
        with mock.patch.dict(os.environ, make_env(GROQ_API_KEY="g-test", GEMINI_API_KEY="gem-test"), clear=True):
            p_fast = self.router.plan([{"role": "user", "content": "Hi!"}], mode="pulse-auto")
            self.assertIsNone(p_fast.error)
            self.assertEqual(p_fast.candidates[0].provider, "groq")
            self.assertEqual(p_fast.candidates[0].model, "openai/gpt-oss-20b")

            p_reason = self.router.plan([{"role": "user", "content": "Analyze the architecture trade-offs and derive step by step how to optimize distributed consensus."}], mode="pulse-deep-think")
            self.assertEqual(p_reason.candidates[0].provider, "groq")
            self.assertEqual(p_reason.candidates[0].model, "openai/gpt-oss-120b")

    def test_smart_router_picks_gemini_for_vision_and_multilingual(self):
        with mock.patch.dict(os.environ, make_env(GROQ_API_KEY="g-test", GEMINI_API_KEY="gem-test"), clear=True):
            p_vis = self.router.plan([{"role": "user", "content": [{"type": "text", "text": "What is in this photo?"}, {"type": "image_url", "image_url": {"url": "data:image/jpeg;base64,AA=="}}]}], mode="pulse-auto")
            self.assertEqual(p_vis.effective_intent, "vision")
            self.assertEqual(p_vis.candidates[0].provider, "gemini")
            self.assertTrue(p_vis.candidates[0].supports_vision)

    def test_free_only_blocks_paid_openrouter_model(self):
        with mock.patch.dict(os.environ, make_env(OPENROUTER_API_KEY="or-test"), clear=True):
            self.registry.set_discovered_models("openrouter", [
                {"id": "openai/gpt-4o", "provider": "openrouter", "isChatModel": True, "freeTierEligible": False, "available": True, "inputModalities": ["text"]},
                {"id": "deepseek/deepseek-r1:free", "provider": "openrouter", "isChatModel": True, "freeTierEligible": True, "reasoning": True, "available": True, "inputModalities": ["text"]},
            ], source="mock")
            # Paid manual selection MUST be blocked
            p_paid = self.router.plan([{"role": "user", "content": "hello"}], mode="manual", manual_provider="openrouter", manual_model="openai/gpt-4o")
            self.assertIsNotNone(p_paid.error)
            self.assertIn("Free Only", p_paid.error)
            # Auto MUST pick only :free model
            p_auto = self.router.plan([{"role": "user", "content": "hello"}], mode="pulse-auto")
            self.assertIsNone(p_auto.error)
            self.assertEqual(p_auto.candidates[0].model, "deepseek/deepseek-r1:free")

    def test_no_free_provider_available_gives_clear_error(self):
        with mock.patch.dict(os.environ, make_env(), clear=True):
            plan = self.router.plan([{"role": "user", "content": "hello"}], mode="pulse-auto")
            self.assertIsNotNone(plan.error)
            self.assertIn("No eligible free AI provider", plan.error)

    def test_openrouter_discovery_filters_zero_pricing(self):
        mock_payload = {
            "data": [
                {"id": "paid/model", "pricing": {"prompt": "0.00001", "completion": "0.00002"}, "context_length": 128000},
                {"id": "free/model:free", "pricing": {"prompt": "0", "completion": "0"}, "context_length": 64000, "supported_parameters": ["tools", "reasoning"]},
            ]
        }
        with mock.patch.dict(os.environ, make_env(OPENROUTER_API_KEY="or-test"), clear=True), \
             mock.patch("pulse_platform.discovery.http_json_request", return_value=(200, {}, mock_payload, None)):
            res = self.registry.discover_provider("openrouter")
            self.assertTrue(res["ok"])
            by_id = {m["id"]: m for m in self.registry.get_provider_models("openrouter")}
            self.assertFalse(by_id["paid/model"]["freeTierEligible"])
            self.assertTrue(by_id["free/model:free"]["freeTierEligible"])
            self.assertTrue(by_id["free/model:free"]["toolCalling"])
            self.assertTrue(by_id["openrouter/free"]["freeTierEligible"])

    def test_streaming_fallback_and_no_duplicate_after_partial_output(self):
        with mock.patch.dict(os.environ, make_env(GROQ_API_KEY="g-test", GEMINI_API_KEY="gem-test"), clear=True):
            plan = self.router.plan([{"role": "user", "content": "Say hi"}], mode="pulse-instant")
            calls = []

            def mock_stream_failover(cand, body):
                calls.append(cand.provider)
                if cand.provider == "groq":
                    yield "error", {"status": 429, "error": "Too many requests", "retryAfter": "30"}
                else:
                    yield "delta", "Hello "
                    yield "delta", "from fallback!"

            events = list(execute_stream(plan, [{"role": "user", "content": "Say hi"}], self.health, cache=self.cache, stream_fn=mock_stream_failover))
            ev_names = [e["event"] for e in events]
            self.assertIn("fallback", ev_names)
            self.assertIn("done", ev_names)
            done = [e["data"] for e in events if e["event"] == "done"][0]
            self.assertEqual(done["reply"], "Hello from fallback!")
            self.assertEqual(done["provider"], "gemini")
            self.assertFalse(self.health.is_available("groq"))

            # Reset and verify partial stream NEVER switches provider or duplicates answer!
            self.health.reset_provider("groq")
            calls.clear()

            def mock_stream_partial_fail(cand, body):
                calls.append(cand.provider)
                yield "delta", "Partial "
                yield "error", {"status": 503, "error": "Connection reset"}

            events2 = list(execute_stream(plan, [{"role": "user", "content": "Say hi again"}], self.health, stream_fn=mock_stream_partial_fail))
            self.assertEqual(len(calls), 1)
            self.assertEqual(events2[-1]["event"], "error")
            self.assertTrue(events2[-1]["data"]["partial"])

    def test_response_cache_hit_and_context_compression(self):
        with mock.patch.dict(os.environ, make_env(GROQ_API_KEY="g-test"), clear=True):
            plan = self.router.plan([{"role": "user", "content": "What is 2+2?"}], mode="pulse-instant")
            hits = []

            def fake_stream(cand, body):
                hits.append(1)
                yield "delta", "4"

            r1, e1 = execute_sync(plan, [{"role": "user", "content": "What is 2+2?"}], self.health, cache=self.cache, stream_fn=fake_stream)
            r2, e2 = execute_sync(plan, [{"role": "user", "content": "What is 2+2?"}], self.health, cache=self.cache, stream_fn=fake_stream)
            self.assertIsNone(e1)
            self.assertIsNone(e2)
            self.assertEqual(len(hits), 1)
            self.assertTrue(r2["cacheHit"])

        # Context compression
        long_msgs = [{"role": "system", "content": "You are Pulse."}]
        for i in range(20):
            long_msgs.append({"role": "user", "content": ("x" * 1500) + f" turn-{i}"})
        comp, did_compress = compress_context(long_msgs, max_chars=5000, keep_recent=4)
        self.assertTrue(did_compress)
        self.assertLess(len(comp), len(long_msgs))
        self.assertEqual(comp[0]["role"], "system")

    def test_voice_capabilities_and_no_secret_exposure(self):
        with mock.patch.dict(os.environ, make_env(GROQ_API_KEY="gsk_supersecret123456"), clear=True):
            self.registry.set_discovered_models("groq", [
                {"id": "whisper-large-v3-turbo", "provider": "groq", "isStt": True, "available": True, "freeTierEligible": True},
                {"id": "canopylabs/orpheus-v1-english", "provider": "groq", "isTts": True, "available": True, "freeTierEligible": True},
            ], source="mock")
            caps = self.voice.get_capabilities(free_only=True)
            self.assertTrue(caps["stt"]["available"])
            self.assertTrue(caps["tts"]["orpheusAvailable"])
            self.assertEqual(mask_env_presence("groq"), "env_configured")
            self.assertNotIn("gsk_supersecret", mask_env_presence("groq"))


if __name__ == "__main__":
    unittest.main()
