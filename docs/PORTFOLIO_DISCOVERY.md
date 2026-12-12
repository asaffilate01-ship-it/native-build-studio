# Portfolio onboarding and mobile navigation

The portfolio can discover only repositories explicitly authorised in the
organisation's server-controlled `FACTORY_SOURCE_REPOSITORY_ALLOWLIST`.
The existing read-only `FACTORY_SOURCE_INSPECT_TOKEN` must be configured
server-side. No API key or global repository listing is sent to the browser.
Discovery checks organisation membership and operator roles, uses ten results
per page with bounded concurrent metadata requests, rejects redirects and
verifies repository identity. Unavailable and archived repositories cannot
be selected. No sources are installed, cloned or executed.

Use **Portfolio → Discover → Use source** to prefill a role application's
repository and actual default branch. A human still chooses app identity,
role, framework, native engine and runner and saves the application. Run the
registered source inspector separately; metadata access is not build approval.

The new mobile navigation links to Launchpad, Portfolio, Builds and Planner
plus More; safe-area padding protects content on mobile/PWA while the existing
desktop sidebar remains. Real-device and browser visual QA are still required.

Next integration milestones: a GitHub App installation flow and scoped token
refresh, repository and tenant mapping review, project-specific native pilots,
a dedicated native operator app, independent provider/runner verification.
No external connection is enabled, no credentials are added and no build is
triggered by this change.
