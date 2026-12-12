import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOrg, canEditApps } from "@/hooks/useOrg";
import { useApps } from "@/hooks/useApps";
import { RepositoryDiscovery } from "@/components/control-plane/RepositoryDiscovery";
import {
  EmptyState,
  ErrorState,
  Field,
  LoadingState,
  PageHeader,
  StatusPill,
  statusTone,
} from "@/components/control-plane/primitives";

export const Route = createFileRoute("/_authenticated/portfolio")({
  head: () => ({
    meta: [
      { title: "Portfolio — Native Factory Control Plane" },
      {
        name: "description",
        content: "Suites, role apps, permanent bundle IDs, source repositories and latest builds.",
      },
      { property: "og:title", content: "Portfolio — Native Factory Control Plane" },
      {
        property: "og:description",
        content: "Every role app in your suite, with its permanent identity.",
      },
    ],
  }),
  component: PortfolioPage,
});

const emptyForm = {
  suite: "",
  app_role: "customer",
  slug: "",
  display_name: "",
  source_repo: "",
  source_ref: "main",
  engine: "capacitor",
  runner: "github-macos",
  ios_bundle_id: "",
  android_package: "",
  credential_scope: "default",
  legal_owner: "",
  public_brand: "",
  apple_team_id: "",
  apple_app_id: "",
  google_developer_name: "",
};

function PortfolioPage() {
  const { currentOrgId, role } = useOrg();
  const queryClient = useQueryClient();
  const { data: apps, isLoading, error, refetch } = useApps(currentOrgId);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);

  const { data: latestBuilds, isLoading: buildsLoading, error: buildsError } = useQuery({
    queryKey: ["latest-builds", currentOrgId],
    enabled: Boolean(currentOrgId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("native_build_jobs")
        .select("app_id, status, platform, requested_at")
        .eq("org_id", currentOrgId!)
        .order("requested_at", { ascending: false })
        .limit(200);
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });

  const { data: readiness, isLoading: readinessLoading, error: readinessError } = useQuery({
    queryKey: ["readiness-summary", currentOrgId],
    enabled: Boolean(currentOrgId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("readiness_checks")
        .select("app_id, state")
        .eq("org_id", currentOrgId!);
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });

  const create = useMutation({
    mutationFn: async () => {
      const payload = { ...form, org_id: currentOrgId! };
      const { error } = await supabase.from("native_apps").insert(payload);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      setShowForm(false);
      setForm(emptyForm);
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey: ["apps"] });
    },
    onError: (mutationError: Error) => setFormError(mutationError.message),
  });

  const buildByApp = useMemo(() => {
    const map = new Map<string, NonNullable<typeof latestBuilds>[number]>();
    for (const build of latestBuilds ?? []) if (!map.has(build.app_id)) map.set(build.app_id, build);
    return map;
  }, [latestBuilds]);
  const checkByApp = useMemo(() => {
    const map = new Map<string, { total: number; cleared: number }>();
    for (const check of readiness ?? []) {
      const item = map.get(check.app_id) ?? { total: 0, cleared: 0 };
      item.total++;
      if (check.state === "done" || check.state === "not_applicable") item.cleared++;
      map.set(check.app_id, item);
    }
    return map;
  }, [readiness]);
  const activeCount = (apps ?? []).filter((app) => app.active).length;
  const fullyRecorded = readiness ? (apps ?? []).filter((app) => {
    const state = checkByApp.get(app.id);
    return state && state.total > 0 && state.total === state.cleared;
  }).length : null;
  const failed = latestBuilds ? [...buildByApp.values()].filter((item) => item.status === "failed").length : null;
  const suites = useMemo(() => {
    const grouped = new Map<string, typeof apps>();
    const term = search.trim().toLowerCase();
    (apps ?? []).filter((app) => {
      const matches = [app.display_name, app.slug, app.suite, app.app_role, app.source_repo, app.public_brand]
        .some((value) => value.toLowerCase().includes(term));
      if (!matches) return false;
      if (filter === "active") return app.active;
      if (filter === "inactive") return !app.active;
      if (filter === "expo" || filter === "capacitor") return app.engine === filter;
      if (filter === "failed") return buildByApp.get(app.id)?.status === "failed";
      return true;
    }).forEach((app) => {
      const list = grouped.get(app.suite) ?? [];
      grouped.set(app.suite, [...(list ?? []), app]);
    });
    return [...grouped.entries()];
  }, [apps, search, filter, buildByApp]);

  const set = (key: keyof typeof emptyForm) => (value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  return (
    <>
      <PageHeader
        title="Engineering portfolio"
        description="Every suite and role app, with its permanent technical identity, source repository and latest build. Bundle and package IDs are permanent; they are not the public seller name."
        actions={
          canEditApps(role) ? (
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
            >
              {showForm ? "Cancel" : "Add role app"}
            </button>
          ) : null
        }
      />

      {!isLoading && !error ? (
        <section aria-label="Portfolio summary" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {[
            { label: "Registered apps", value: apps?.length ?? 0, note: "Current organisation" },
            { label: "Active apps", value: activeCount, note: "Configuration status" },
            { label: "Recorded checks cleared", value: readinessLoading || readinessError || fullyRecorded === null ? "—" : fullyRecorded, note: "Manual checklist; not verified" },
            { label: "Latest failed builds", value: buildsLoading || buildsError || failed === null ? "—" : failed, note: "Across up to 200 recent jobs" },
          ].map((metric) => <article key={metric.label} className="panel min-w-0 space-y-2 p-4">
            <p className="text-xs text-muted-foreground">{metric.label}</p>
            <p className="font-display text-2xl font-semibold tabular-nums">{metric.value}</p>
            <p className="text-xs text-muted-foreground">{metric.note}</p>
          </article>)}
        </section>
      ) : null}
      <section className="panel space-y-3 p-4">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(10rem,.4fr)]">
          <Field label="Search portfolio">
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)}
              placeholder="Brand, role, repository…" className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm" />
          </Field>
          <Field label="Filter">
            <select value={filter} onChange={(event) => setFilter(event.target.value)}
              className="min-h-11 rounded-md border border-input bg-background px-3 text-sm">
              <option value="all">All applications</option><option value="active">Active</option>
              <option value="inactive">Inactive</option><option value="capacitor">Capacitor</option>
              <option value="expo">Expo</option><option value="failed" disabled={!latestBuilds || Boolean(buildsError)}>Recent failed build</option>
            </select>
          </Field>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <p role="status" className="text-muted-foreground">{suites.reduce((total, [, group]) => total + (group?.length ?? 0), 0)} applications shown</p>
          <button type="button" onClick={() => { setSearch(""); setFilter("all"); }} className="min-h-10 rounded-md border border-border px-3">Clear filters</button>
        </div>
      </section>
      {buildsError || readinessError ? <p role="alert" className="panel p-4 text-sm text-destructive">Some engineering evidence could not be loaded. Missing evidence is not a successful build.</p> : null}

      {canEditApps(role) && currentOrgId ? <RepositoryDiscovery key={currentOrgId} orgId={currentOrgId} onSelect={(repository, branch) => {
        setForm((previous) => ({ ...previous, source_repo: repository, source_ref: branch }));
        setFormError(null);
        setShowForm(true);
        window.requestAnimationFrame(() => document.getElementById("new-role-app")?.scrollIntoView({ block: "start" }));
      }} /> : null}

      {showForm ? (
        <form
          id="new-role-app"
          className="panel space-y-4 p-5"
          onSubmit={(event) => {
            event.preventDefault();
            create.mutate();
          }}
        >
          <h2 className="text-lg font-semibold">New role app</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Suite" hint="Reuse one suite across roles, e.g. example-platform.">
              <input
                required
                value={form.suite}
                onChange={(e) => set("suite")(e.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </Field>
            <Field label="Role" hint="customer, driver, kitchen…">
              <input
                required
                value={form.app_role}
                onChange={(e) => set("app_role")(e.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </Field>
            <Field label="Slug" hint="Lower case and hyphens, e.g. example-customer.">
              <input
                required
                value={form.slug}
                onChange={(e) => set("slug")(e.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2 text-sm font-mono"
              />
            </Field>
            <Field label="Display name">
              <input
                required
                value={form.display_name}
                onChange={(e) => set("display_name")(e.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </Field>
            <Field label="Source repository" hint="owner/repository">
              <input
                required
                value={form.source_repo}
                onChange={(e) => set("source_repo")(e.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2 text-sm font-mono"
              />
            </Field>
            <Field label="Branch">
              <input
                required
                value={form.source_ref}
                onChange={(e) => set("source_ref")(e.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2 text-sm font-mono"
              />
            </Field>
            <Field label="Engine">
              <select
                value={form.engine}
                onChange={(e) => set("engine")(e.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="capacitor">Capacitor</option>
                <option value="expo">Expo</option>
              </select>
            </Field>
            <Field label="Runner">
              <select
                value={form.runner}
                onChange={(e) => set("runner")(e.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="github-macos">GitHub-hosted macOS</option>
                <option value="mac">Self-managed Mac</option>
                <option value="eas">EAS Build</option>
              </select>
            </Field>
            <Field label="iOS bundle ID" hint="Permanent, e.g. uk.co.brand.customer">
              <input
                required
                value={form.ios_bundle_id}
                onChange={(e) => set("ios_bundle_id")(e.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2 text-sm font-mono"
              />
            </Field>
            <Field label="Android package" hint="Permanent, must match Play Console.">
              <input
                required
                value={form.android_package}
                onChange={(e) => set("android_package")(e.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2 text-sm font-mono"
              />
            </Field>
            <Field label="Legal owner" hint="The organisation that owns the developer accounts.">
              <input
                value={form.legal_owner}
                onChange={(e) => set("legal_owner")(e.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </Field>
            <Field label="Public brand">
              <input
                value={form.public_brand}
                onChange={(e) => set("public_brand")(e.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </Field>
            <Field label="Apple Team ID">
              <input
                value={form.apple_team_id}
                onChange={(e) => set("apple_team_id")(e.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2 text-sm font-mono"
              />
            </Field>
            <Field label="Apple App ID" hint="Numeric App Store Connect ID.">
              <input
                value={form.apple_app_id}
                onChange={(e) => set("apple_app_id")(e.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2 text-sm font-mono"
              />
            </Field>
            <Field label="Google developer name">
              <input
                value={form.google_developer_name}
                onChange={(e) => set("google_developer_name")(e.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </Field>
            <Field
              label="Credential scope"
              hint="Which GitHub environment holds this app's secrets."
            >
              <input
                value={form.credential_scope}
                onChange={(e) => set("credential_scope")(e.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2 text-sm font-mono"
              />
            </Field>
          </div>
          {formError ? (
            <p className="text-sm text-destructive" role="alert">
              {formError}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={create.isPending}
            className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
          >
            {create.isPending ? "Saving…" : "Save role app"}
          </button>
        </form>
      ) : null}

      {isLoading ? <LoadingState label="Loading your portfolio…" /> : null}
      {error ? (
        <ErrorState message={(error as Error).message} onRetry={() => void refetch()} />
      ) : null}

      {!isLoading && !error && !suites.length ? (
        <EmptyState
          title={apps?.length ? "No matching apps" : "No role apps yet"}
          description={apps?.length ? "Change your search or filter." : "Add the first role app for your suite, each with its own permanent bundle and package ID."}
        />
      ) : null}

      {suites.map(([suite, suiteApps]) => (
        <section key={suite} className="space-y-3">
          <h2 className="font-display text-lg font-semibold">
            {suite} <span className="ident">· {suiteApps?.length ?? 0} role app(s)</span>
          </h2>
          <div className="grid gap-3 lg:grid-cols-2">
            {(suiteApps ?? []).map((app) => {
              const build = buildByApp.get(app.id);
              const checks = checkByApp.get(app.id);
              const done = checks?.cleared ?? 0;
              return (
                <article key={app.id} className="panel flex flex-col gap-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold">{app.display_name}</h3>
                      <p className="ident">
                        {app.slug} · {app.app_role}
                      </p>
                    </div>
                    <StatusPill tone={app.active ? "success" : "neutral"}>
                      {app.active ? "Active" : "Inactive"}
                    </StatusPill>
                  </div>

                  <dl className="grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-xs text-muted-foreground">iOS bundle ID</dt>
                      <dd className="ident break-all text-foreground">{app.ios_bundle_id}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Android package</dt>
                      <dd className="ident break-all text-foreground">{app.android_package}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Source</dt>
                      <dd className="ident break-all text-foreground">
                        {app.source_repo}@{app.source_ref}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Brand owner</dt>
                      <dd className="text-foreground">{app.legal_owner || "Not recorded"}</dd>
                    </div>
                  </dl>

                  <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                    <StatusPill
                      tone={readiness && !readinessError && checks && done === checks.total ? "info" : "warning"}
                    >
                      Checklist {readinessLoading || readinessError ? "unknown" : checks ? `${done}/${checks.total}` : "not recorded"}
                    </StatusPill>
                    {build ? (
                      <StatusPill tone={statusTone(build.status)}>
                        Latest build {build.platform} · {build.status}
                      </StatusPill>
                    ) : (
                      <StatusPill>{buildsLoading || buildsError ? "Build state unknown" : "No build in recent jobs"}</StatusPill>
                    )}
                    <Link
                      to="/builds"
                      className="ml-auto rounded-md border border-border px-3 py-1.5 text-sm hover:bg-accent"
                    >
                      Open build queue
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}
