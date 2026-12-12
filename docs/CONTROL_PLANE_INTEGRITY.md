# Control-plane integrity and release gate

Source changes on this branch are deliberately fail-closed. The new service-only
build request RPC is required before hosted builds may work. It validates the
actor inside the database transaction, uses an application lock and a partial
unique index, writes an audit event atomically, and treats ambiguous dispatch as
an active job requiring reconciliation. An exact active request is reused;
another platform or source is rejected until the existing request is reconciled.
A successful HTTP dispatch response is not a completed build.

The CLI generated `supabase/migrations/20261212160434_control_plane_integrity.sql` in isolated CI run
48995132224. The exact candidate SQL was applied to disposable Supabase and
all 12 pgTAP assertions passed. The generated migration is now committed.
The workflow tests the committed migration from a clean database.
Before applying to an explicitly authorised hosted environment, review existing
data, RLS, grants, advisors and backups. No hosted database migration is
performed by this PR. Existing conflicting
active jobs or invalid tenant associations must be reconciled rather than deleted.

Production promotion is intentionally blocked in both the server and workflow
until exact provider upload/build identity, trusted artifact hashes, independent
QA evidence, replay-safe approvals and protected signing are implemented and
tested. An operator environment flag alone is insufficient. No live builds,
store submissions, model calls or credential changes are needed for these tests.

Remaining gates: runner claim and callback reconciliation, signed webhooks,
app-level permissions, real store evidence, audited runner isolation, provider
configuration, device and browser tests, commercial billing and external API.
