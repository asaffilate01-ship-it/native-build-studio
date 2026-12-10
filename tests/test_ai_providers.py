import json
import os
import unittest
from unittest.mock import MagicMock, patch

from native_factory.ai_providers import (
    ProviderConfig,
    generate_plan,
    planning_request,
    provider_config,
    response_text,
)
from native_factory.models import ConfigError


class AIProviderTests(unittest.TestCase):
    def test_disabled_by_default(self):
        with patch.dict(os.environ, {}, clear=True), self.assertRaises(ConfigError):
            provider_config()

    def test_provider_requests_use_fixed_hosts_and_no_tools(self):
        for provider, host in (
            ("openai", "https://api.openai.com/v1/responses"),
            ("anthropic", "https://api.anthropic.com/v1/messages"),
            ("gemini", "https://generativelanguage.googleapis.com/v1beta/models/model:generateContent"),
        ):
            with self.subTest(provider=provider):
                request = planning_request(ProviderConfig(provider, "model", "secret", 1200), "Review")
                self.assertEqual(request.full_url, host)
                body = json.loads(request.data)
                self.assertNotIn("tools", body)
                self.assertNotIn("secret", request.full_url)
                self.assertNotIn("secret", str(body))
                self.assertIn("Review", str(body))
                if provider == "openai":
                    self.assertFalse(body["store"])

    def test_config_rejects_unsafe_model_and_budget(self):
        env = {"FACTORY_AI_ENABLED": "true", "FACTORY_AI_PROVIDER": "gemini",
               "GEMINI_API_KEY": "secret", "GEMINI_MODEL": "../unsafe"}
        with patch.dict(os.environ, env, clear=True), self.assertRaises(ConfigError):
            provider_config()
        env.update({"GEMINI_MODEL": "model", "FACTORY_AI_MAX_OUTPUT_TOKENS": "1000000"})
        with patch.dict(os.environ, env, clear=True), self.assertRaises(ConfigError):
            provider_config()

    def test_parse_completed_provider_responses(self):
        self.assertEqual(response_text("openai", {"status": "completed", "output": [
            {"content": [{"type": "output_text", "text": "Plan"}]}]}), "Plan")
        self.assertEqual(response_text("anthropic", {"stop_reason": "end_turn",
            "content": [{"type": "text", "text": "Plan"}]}), "Plan")
        self.assertEqual(response_text("gemini", {"candidates": [{"finishReason": "STOP",
            "content": {"parts": [{"thought": True, "text": "hidden"}, {"text": "Plan"}]}}]}), "Plan")
        for provider, payload in (
            ("openai", {"status": "incomplete", "output_text": "partial"}),
            ("anthropic", {"stop_reason": "max_tokens", "content": [{"type": "text", "text": "partial"}]}),
            ("gemini", {"candidates": []}),
        ):
            with self.subTest(provider=provider), self.assertRaises(ConfigError):
                response_text(provider, payload)

    def test_generate_plan_mocks_network_and_requires_explicit_enablement(self):
        config = {"FACTORY_AI_ENABLED": "true", "OPENAI_MODEL": "model", "OPENAI_API_KEY": "secret"}
        response = MagicMock()
        response.__enter__.return_value.read.return_value = b'{"status":"completed","output_text":"Plan"}'
        with (
            patch.dict(os.environ, config, clear=True),
            patch("native_factory.ai_providers.urllib.request.build_opener") as opener,
        ):
            opener.return_value.open.return_value = response
            self.assertEqual(generate_plan("Review"), "Plan")
            self.assertEqual(opener.return_value.open.call_count, 1)
