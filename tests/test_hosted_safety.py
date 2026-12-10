import os
import unittest
from pathlib import Path
from unittest.mock import patch

from native_factory.hosted_safety import canonical_repository, verify_hosted_source
from native_factory.models import ConfigError
from native_factory.process import ProcessRunner


class HostedSafetyTests(unittest.TestCase):
    def test_exact_approved_repository_and_commit(self):
        sha = "a" * 40
        self.assertEqual(
            verify_hosted_source("https://github.com/Example/App.git", sha, f"example/app@{sha}"),
            f"example/app@{sha}",
        )

    def test_rejects_unapproved_or_unpinned_source(self):
        sha = "a" * 40
        for repo, ref, approval in (
            ("example/app", sha[:7], f"example/app@{sha}"),
            ("example/other", sha, f"example/app@{sha}"),
            ("example/app", sha, f"example/app@{'b' * 40}"),
            ("example/app", sha, ""),
        ):
            with self.subTest(repo=repo, ref=ref), self.assertRaises(ConfigError):
                verify_hosted_source(repo, ref, approval)

    def test_rejects_local_paths_and_credentialed_urls(self):
        for repo in ("../app", "http://github.com/a/b", "https://token@github.com/a/b",
                     "https://github.com/a/b?x=y", "a/.."):
            with self.subTest(repo=repo), self.assertRaises(ConfigError):
                canonical_repository(repo)

    def test_restricted_process_does_not_inherit_credentials(self):
        with (
            patch.dict(os.environ, {"APPLE_PRIVATE_KEY_B64": "secret", "SUPABASE_SERVICE_ROLE_KEY": "secret",
                                    "EXPO_TOKEN": "secret", "PATH": "/bin"}, clear=True),
            patch("native_factory.process.subprocess.run") as run,
        ):
            ProcessRunner().run(["example"], cwd=Path("."), restricted=True, env={"ROLE": "driver"})
            self.assertEqual(run.call_args.kwargs["env"], {"PATH": "/bin", "ROLE": "driver"})
