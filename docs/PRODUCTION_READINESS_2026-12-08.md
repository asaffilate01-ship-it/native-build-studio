# Native Build Studio — production gates (8 December 2026)

This is a source-based review, not evidence of a deployed control plane or successful store delivery. Main baseline: `30393a31082da291a3397dfb8de30f488d64b20a`. No live credentials, database writes, signed builds or store submissions are authorised by this document.

## P0: release and credential isolation

- Keep the production build factory and its artifacts private. This repository is currently public; the Capacitor workflow uploads binary artifacts. Do not run confidential signed builds until artifact access and log visibility have been checked. Move production signing to a private, protected build repository if appropriate.
- Separate untrusted source checkout/install/build from signing and deployment. The current workflow passes signing and Supabase credentials into a step executing source-defined commands; merely masking logs is insufficient. Allowlist approved repositories, immutable source commits and build commands, isolate execution, then hand off verified artifacts to a separate protected signing runner.
- Require main branch checks and protected per-brand release environments. Restrict GitHub App permissions, replace broad tokens with scoped credentials, and rotate any exposed secrets.
- Apply and independently test existing Supabase migrations, tenant membership, RLS, storage permissions and role-gated release operations. Never use a service-role key in the client.
- Make release approval bind to an immutable successful build, exact full commit, verified store upload ID and QA evidence; reconcile actual Apple/Google status. Never infer store approval from a queued or successful build.

## P1: product and cross-device UX

- Portfolio dashboard: searchable brand/suite/role inventory, connection health, missing requirements, last known evidence and clear next actions.
- Launchpad: repository discovery, source inspection, native capability and platform selection, staged setup, preflight and resume; errors should point to the relevant fix.
- Build queue: real-time runner state, redacted logs, immutable provenance, retry/cancel rules, signed artifact links in an authorised workspace, distinct internal testing and store approval.
- Mobile/PWA: install and offline fallback, 44px actions, safe areas, keyboard and accessibility. Desktop/tablet: responsive split workspaces. Test actual iOS and Android devices and browsers. Offline data and offline release actions are deliberately not supported.
- App Store/Play: listing, assets, privacy, deletion, permissions, developer account ownership and review credentials; measure actual store status before reporting availability.

## P2: connections and portfolio automation

| Connection | Intended scope | Prerequisite |
| --- | --- | --- |
| GitHub App / Actions | Select authorised source repos, inspect checks, dispatch immutable builds, reconcile jobs | Scoped installation, protected branch/environment, signed webhook and idempotency |
| Supabase | Tenant control plane, audited job state, private asset/evidence storage | Correct migrations, tenant isolation tests, server-only secrets |
| Expo/EAS | Genuine Expo sources, verified build and submission evidence | Linked EAS project, profile, scoped token and credentials |
| Capacitor / Mac / Fastlane | Embeddable web exports, iOS/Android signing and internal distribution | Isolated build/signing runner, private artifacts, brand-owned credentials |
| Apple / Google | Internal test distribution and exact tested build promotion | Brand-owned developer accounts, store identities, human approval |
| Dokuvera | Proposed private release evidence transfer, manifests, QA and approval records | Confirm actual API/repo, scoped credentials, retention and tenant mapping |
| OpenAI / other LLMs | Advisory build plans and summarised redacted errors | Server-side model access, data minimisation, budgets, schema validation |
| MCP / agent workers | Read-only discovery and checks; proposed PRs; bounded jobs | Tool allowlists, human approval for writes, credentials/signing/publishing excluded from model context |
| Other portfolio projects | Native role-specific apps from registered repositories | Confirm owner, bundle ID, web export or Expo engine, actual live QA |

Do not create credentials, publish binaries or claim API connectivity from configuration alone. Track configured, authenticated, tested, internal-delivered and production-verified as distinct states.
