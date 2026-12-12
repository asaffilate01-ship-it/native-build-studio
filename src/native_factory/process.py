from __future__ import annotations

import os
import shlex
import subprocess
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from pathlib import Path


@dataclass
class ProcessRunner:
    dry_run: bool = False
    commands: list[str] = field(default_factory=list)

    def run(
        self,
        command: Sequence[str] | str,
        *,
        cwd: Path,
        env: Mapping[str, str] | None = None,
        shell: bool = False,
        capture: bool = False,
        restricted: bool = False,
    ) -> str:
        printable = command if isinstance(command, str) else shlex.join(command)
        self.commands.append(f"cd {shlex.quote(str(cwd))} && {printable}")
        if self.dry_run:
            return ""
        # Defence in depth only: a subprocess on the same host is not a sandbox.
        allowed = {"PATH", "HOME", "USER", "LOGNAME", "TMPDIR", "TMP", "TEMP", "SYSTEMROOT",
                   "COMSPEC", "PATHEXT", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "LANG", "CI"}
        merged_env = ({key: value for key, value in os.environ.items() if key.upper() in allowed}
                      if restricted else os.environ.copy())
        if env:
            merged_env.update(env)
        result = subprocess.run(
            command, cwd=cwd, env=merged_env, shell=shell, check=True,
            stdout=subprocess.PIPE if capture else None, text=True,
        )
        return result.stdout if capture else ""

