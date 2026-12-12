# Hosted safety gates — production pilot only

The public repository must not execute confidential native builds. The workflows
require a private factory, main, a full source commit, explicit GitHub variables
`FACTORY_HOSTED_BUILDS_ENABLED=true` and `FACTORY_TRUSTED_RUNNER_READY=true`,
and a protected per-app environment variable `FACTORY_APPROVED_SOURCE=owner/repo@sha`.
The web bridge additionally requires a private target confirmed by GitHub's API
and server-only `FACTORY_HOSTED_BUILDS_ENABLED=true`. No settings are enabled by
this commit. A separate production gate requires `FACTORY_PROMOTION_ENABLED=true`
and a control-plane approval ID. **Leave production promotion off** until
immutable store upload identifiers, approval-to-build binding, replay protection,
and actual provider status are verified. Local direct promotion cannot use the
hosted workflow without an approval ID; use the protected control plane.

Do not treat these gates as a sandbox. Source installation and static export now
inherit a limited environment; explicit role data is still passed. Build tooling,
EAS configuration and same-user processes may still access runner files or
credentials; separate the untrusted compile runner and private signing runner,
with audited artifact digests and no shared writable filesystem, before enabling
the infrastructure. Use disposable hosted runners or dedicated isolated machines.
No blanket forwarding of VITE_ values is done; supply public app configuration
through approved source configuration and never use client-side keys as secrets.
GitHub variables are operator assertions, not proof of isolation. Configure
branch/environment protection and minimum-scope GitHub tokens separately.

The original source repository and commit are checked twice, including after
hydration on the actual build runner. Repository dispatch events without an
approved full SHA are rejected. Automated source updates require a new reviewed
source approval; they cannot grant approval themselves. Avoid running workflows
on arbitrary branch refs. A blocked direct workflow may require reconciliation
of a previously queued database job; no live jobs are triggered in CI.

Keep production disabled until a successful private pilot, verified store
delivery and tenant/RLS tests. The existing database approval row is not yet
proof of a store delivery. No credentials or real external actions are included.
