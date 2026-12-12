# Engineering portfolio, connections and QA

## Source inspection
Configure server-only FACTORY_SOURCE_INSPECT_TOKEN with a fine-grained token
with Contents: read on approved repositories. Configure
FACTORY_SOURCE_REPOSITORY_ALLOWLIST as a JSON object mapping organisation UUIDs
to arrays of GitHub owner/repo names. Never prefix these with VITE_.
The Connections & delivery screen reads only the selected active app, checks
organisation role and the operator-maintained allowlist, resolves the source ref
to a full commit SHA, and reads only root package.json at that commit. No cloning,
execution, mutation, secret transfer or approval occurs. SSR detection is
conservative; a static export must be verified independently. This is not a
GitHub App installation or automatic discovery of unregistered repositories.

## Readiness, device QA and Dokuvera
The expanded checklist includes real iOS/Android devices, tablet orientations,
PWA, desktop accessibility, tenant negative tests and exact tested-build
evidence. Restoring missing items does not overwrite recorded states. JSON
exports include only declared identity, checklist keys/categories/states and
timestamp, never notes, credentials, links or logs. Exported completion is
operator-recorded, not independent evidence. Use a private authorised document
workspace. No Dokuvera endpoint has been confirmed; upload, retention, consent,
idempotency and tenant mapping must be agreed before implementing a live bridge.

## AI workspace
Nine deterministic specialist briefs cover architecture, design, build, QA,
security, compliance, release, documentation and costs. Review and export them
to a chosen LLM manually. They do not claim a live OpenAI, Claude, Gemini or MCP
connection, or execute tools. Before a managed agent integration: use server-side
credentials, tenant-specific read allowlists, explicit approvals, budgets,
redacted context, structured validated outputs and no signing or publishing tools.

## Remaining verification
CI checks pure metadata and evidence helpers. Live Supabase role/RLS, GitHub
token scope, browser and real-device testing, production infrastructure and
provider integrations remain necessary. No production data or provider accounts
are changed by this source PR.
