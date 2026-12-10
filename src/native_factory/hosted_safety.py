"""Fail-closed source approval for trusted, private hosted build infrastructure."""
from __future__ import annotations

import re

from .models import ConfigError

REPO = re.compile(r"(?:https://github\.com/)?([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)")
SHA = re.compile(r"[0-9a-fA-F]{40}")


def canonical_repository(value: str) -> str:
    match = REPO.fullmatch(value.strip().removesuffix(".git"))
    if not match:
        raise ConfigError("Hosted builds require an HTTPS GitHub owner/repository")
    repository = match.group(1).lower()
    if any(part in (".", "..") for part in repository.split("/")):
        raise ConfigError("Invalid GitHub repository")
    return repository


def verify_hosted_source(repository: str, sha: str, approved_source: str) -> str:
    """Match both repository and exact commit against an operator-controlled variable."""
    if not SHA.fullmatch(sha):
        raise ConfigError("Hosted builds require the full 40-character source commit")
    source, separator, approved_sha = approved_source.strip().rpartition("@")
    if not separator or not SHA.fullmatch(approved_sha):
        raise ConfigError("Set FACTORY_APPROVED_SOURCE to an approved owner/repository@full-sha")
    identity = f"{canonical_repository(repository)}@{sha.lower()}"
    approved = f"{canonical_repository(source)}@{approved_sha.lower()}"
    if identity != approved:
        raise ConfigError("Source repository or commit has not been approved for hosted execution")
    return identity
