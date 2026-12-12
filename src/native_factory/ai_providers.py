"""Explicit, bounded, advisory-only text planning via approved providers."""
from __future__ import annotations

import json
import os
import re
import urllib.error
import urllib.request
from dataclasses import dataclass

from .models import ConfigError

PROVIDERS = {
    "openai": ("OPENAI_API_KEY", "OPENAI_MODEL"),
    "anthropic": ("ANTHROPIC_API_KEY", "ANTHROPIC_MODEL"),
    "gemini": ("GEMINI_API_KEY", "GEMINI_MODEL"),
}
MAX_RESPONSE_BYTES = 1_000_000
MAX_PROMPT_CHARS = 24_000


@dataclass(frozen=True)
class ProviderConfig:
    provider: str
    model: str
    api_key: str
    max_output_tokens: int


def provider_config() -> ProviderConfig:
    if os.getenv("FACTORY_AI_ENABLED", "").strip().lower() != "true":
        raise ConfigError("External AI planning is disabled. Export a prompt instead.")
    provider = os.getenv("FACTORY_AI_PROVIDER", "openai").strip().lower()
    if provider not in PROVIDERS:
        raise ConfigError("Choose openai, anthropic or gemini as FACTORY_AI_PROVIDER.")
    key_var, model_var = PROVIDERS[provider]
    api_key = os.getenv(key_var, "").strip()
    model = os.getenv(model_var, "").strip()
    if not api_key or not re.fullmatch(r"[A-Za-z0-9_.:-]{1,160}", model):
        raise ConfigError(f"Configure {key_var} and a valid {model_var} on the server.")
    try:
        maximum = int(os.getenv("FACTORY_AI_MAX_OUTPUT_TOKENS", "2500"))
    except ValueError as exc:
        raise ConfigError("Invalid AI output limit.") from exc
    if not 256 <= maximum <= 8192:
        raise ConfigError("AI output limit must be between 256 and 8192 tokens.")
    return ProviderConfig(provider, model, api_key, maximum)


def provider_status() -> dict[str, str | bool]:
    try:
        config = provider_config()
    except ConfigError:
        return {"configured": False, "provider": "not configured"}
    return {"configured": True, "provider": config.provider}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        # Prevent credential forwarding even if a provider returns a redirect.
        return None


def planning_request(config: ProviderConfig, prompt: str) -> urllib.request.Request:
    if not prompt.strip() or len(prompt) > MAX_PROMPT_CHARS:
        raise ConfigError("Planning prompt must contain 1–24000 characters.")
    instruction = (
        "Advisory drafting only. Do not execute tools, request credentials, publish, "
        "or claim tests or compliance without evidence."
    )
    if config.provider == "openai":
        url = "https://api.openai.com/v1/responses"
        headers = {"Authorization": f"Bearer {config.api_key}"}
        body = {"model": config.model, "instructions": instruction, "input": prompt,
                "max_output_tokens": config.max_output_tokens, "store": False}
    elif config.provider == "anthropic":
        url = "https://api.anthropic.com/v1/messages"
        headers = {"x-api-key": config.api_key, "anthropic-version": "2023-06-01"}
        body = {"model": config.model, "system": instruction,
                "messages": [{"role": "user", "content": prompt}],
                "max_tokens": config.max_output_tokens}
    elif config.provider == "gemini":
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{config.model}:generateContent"
        headers = {"x-goog-api-key": config.api_key}
        body = {"systemInstruction": {"parts": [{"text": instruction}]},
                "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                "generationConfig": {"maxOutputTokens": config.max_output_tokens,
                                     "candidateCount": 1}}
    else:
        raise ConfigError("Unapproved AI provider.")
    return urllib.request.Request(
        url, data=json.dumps(body).encode("utf-8"), method="POST",
        headers={**headers, "Content-Type": "application/json"},
    )


def response_text(provider: str, payload: dict) -> str:
    try:
        parts: list[str] = []
        if provider == "openai":
            if payload.get("status") not in (None, "completed"):
                raise ConfigError("Provider returned an incomplete planning response.")
            if isinstance(payload.get("output_text"), str):
                parts.append(payload["output_text"])
            else:
                for item in payload.get("output", []):
                    for content in item.get("content", []):
                        if content.get("type") == "output_text":
                            parts.append(content.get("text", ""))
        elif provider == "anthropic":
            if payload.get("stop_reason") not in (None, "end_turn", "stop_sequence"):
                raise ConfigError("Provider returned an incomplete planning response.")
            parts = [block.get("text", "") for block in payload.get("content", [])
                     if block.get("type") == "text"]
        elif provider == "gemini":
            candidates = payload.get("candidates", [])
            if candidates:
                candidate = candidates[0]
                if candidate.get("finishReason") not in (None, "STOP"):
                    raise ConfigError("Provider returned an incomplete planning response.")
                parts = [part.get("text", "") for part in candidate.get("content", {}).get("parts", [])
                         if not part.get("thought", False)]
        else:
            raise ConfigError("Unapproved AI provider.")
        result = "\n".join(part for part in parts if isinstance(part, str) and part.strip())
        if not result.strip():
            raise ConfigError("Provider did not return planning text.")
        return result
    except (AttributeError, TypeError, IndexError) as exc:
        raise ConfigError("Provider returned invalid planning data.") from exc


def generate_plan(prompt: str) -> str:
    config = provider_config()
    request = planning_request(config, prompt)
    opener = urllib.request.build_opener(NoRedirect())
    try:
        with opener.open(request, timeout=120) as response:
            data = response.read(MAX_RESPONSE_BYTES + 1)
        if len(data) > MAX_RESPONSE_BYTES:
            raise ConfigError("AI planning response exceeded the size limit.")
        payload = json.loads(data)
    except urllib.error.HTTPError as exc:
        # No raw provider body, key, model prompt, or retry is exposed.
        raise ConfigError(f"AI planning request failed (HTTP {exc.code}).") from exc
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        raise ConfigError("Could not reach the configured AI provider.") from exc
    except (ValueError, UnicodeError) as exc:
        if isinstance(exc, ConfigError):
            raise
        raise ConfigError("AI provider returned invalid JSON.") from exc
    if not isinstance(payload, dict):
        raise ConfigError("AI provider returned invalid planning data.")
    return response_text(config.provider, payload)
