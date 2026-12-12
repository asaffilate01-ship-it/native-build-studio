#!/usr/bin/env bash
# Generates an unapplied migration using the installed Supabase CLI. Never contacts a hosted database.
set -euo pipefail
cd "$(dirname "$0")/.."
command -v supabase >/dev/null || { echo "Install the Supabase CLI first." >&2; exit 1; }
if compgen -G 'supabase/migrations/*_control_plane_integrity.sql' >/dev/null; then
  echo "Control-plane integrity migration already exists; review it instead of overwriting." >&2
  exit 1
fi
supabase migration new control_plane_integrity
shopt -s nullglob
files=(supabase/migrations/*_control_plane_integrity.sql)
[[ "${#files[@]}" -eq 1 ]] || { echo "Unexpected migration output" >&2; exit 1; }
cp supabase/pending/control_plane_integrity.sql "${files[0]}"
printf 'Generated %s (not applied)\n' "${files[0]}"
