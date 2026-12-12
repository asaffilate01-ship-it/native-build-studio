import { Link, useNavigate } from "@tanstack/react-router";
import { useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOrg, roleLabels } from "@/hooks/useOrg";
import { cn } from "@/lib/utils";
import { Home, Layers, Hammer, Sparkles, Menu } from "lucide-react";

const navGroups = [
  { label: "Workspace", items: [
  { to: "/launchpad", label: "Launchpad", hint: "Set up, upload, check and run" },
  { to: "/portfolio", label: "Portfolio", hint: "Suites, role apps and IDs" },
  { to: "/planner", label: "App planner", hint: "Plan versions and approvals" },
  ] },
  { label: "Prepare", items: [
  { to: "/readiness", label: "Readiness & QA", hint: "Device and release checks" },
  { to: "/listing", label: "Store listing", hint: "Copy, declarations, artwork" },
  ] },
  { label: "Build & release", items: [
  { to: "/builds", label: "Build queue", hint: "Jobs, runners, artefacts" },
  { to: "/delivery", label: "Connections & delivery", hint: "Source inspection and mapping" },
  { to: "/audit", label: "Audit", hint: "Who did what, and when" },
  ] },
] as const;

const mobileItems = [
  { to: "/launchpad", label: "Home", icon: Home },
  { to: "/portfolio", label: "Apps", icon: Layers },
  { to: "/builds", label: "Builds", icon: Hammer },
  { to: "/planner", label: "AI", icon: Sparkles },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { memberships, currentOrg, currentOrgId, setCurrentOrgId, role, user } = useOrg();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const queryClient = useQueryClient();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState(false);

  const signOut = async () => {
    setSigningOut(true);
    setSignOutError(false);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      queryClient.clear();
      await navigate({ to: "/auth", replace: true });
    } catch {
      setSignOutError(true);
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[17rem_1fr]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
      >
        Skip to content
      </a>

      <aside
        className="sticky top-0 z-30 max-h-[100dvh] overflow-y-auto border-b border-sidebar-border bg-sidebar lg:h-screen lg:border-b-0 lg:border-r"
        onKeyDown={(event) => {
          if (event.key === "Escape" && menuOpen) {
            setMenuOpen(false);
            menuButton.current?.focus();
          }
        }}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4">
          <Link to="/portfolio" className="flex items-center gap-2.5">
            <span
              aria-hidden
              className="grid h-8 w-8 place-items-center rounded-md bg-primary font-display text-sm font-bold text-primary-foreground"
            >
              NF
            </span>
            <span className="font-display text-sm font-semibold leading-tight text-sidebar-foreground">
              Native Build Studio
              <span className="block text-xs font-normal text-muted-foreground">Control plane</span>
            </span>
          </Link>
          <button
            type="button"
            ref={menuButton}
            className="min-h-11 rounded-md border border-sidebar-border px-3 py-2 text-sm lg:hidden"
            aria-expanded={menuOpen}
            aria-controls="primary-navigation"
            onClick={() => setMenuOpen((v) => !v)}
          >
            {menuOpen ? "Close" : "Menu"}
          </button>
        </div>

        <div className={cn("px-3 pb-4", menuOpen ? "block" : "hidden lg:block")}>
          {memberships.length > 1 ? (
            <div className="mb-3 px-2">
              <label
                className="mb-1 block text-xs font-medium text-muted-foreground"
                htmlFor="org-switch"
              >
                Organisation
              </label>
              <select
                id="org-switch"
                value={currentOrgId ?? ""}
                onChange={(event) => setCurrentOrgId(event.target.value)}
                className="w-full rounded-md border border-sidebar-border bg-background px-2.5 py-2 text-sm"
              >
                {memberships.map((m) => (
                  <option key={m.org_id} value={m.org_id}>
                    {m.organisations?.name ?? "Organisation"}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <nav id="primary-navigation" aria-label="Primary">
            {navGroups.map((group) => (
              <div key={group.label} className="mb-4">
                <p className="mb-1 px-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{group.label}</p>
                <ul className="space-y-1">
              {group.items.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    onClick={() => setMenuOpen(false)}
                    className="block min-h-11 rounded-md px-3 py-2 text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent focus-visible:bg-sidebar-accent"
                    activeProps={{
                      className:
                        "block min-h-11 rounded-md px-3 py-2 text-sm bg-sidebar-accent text-sidebar-accent-foreground border-l-2 border-primary",
                    }}
                  >
                    <span className="font-medium">{item.label}</span>
                    <span className="block text-xs text-muted-foreground">{item.hint}</span>
                  </Link>
                </li>
              ))}
                </ul>
              </div>
            ))}
          </nav>

          <div className="mt-5 space-y-2 border-t border-sidebar-border px-3 pt-4">
            <p className="text-xs text-muted-foreground">Signed in as</p>
            <p className="break-words text-sm">{user?.email}</p>
            {currentOrg ? (
              <p className="text-xs text-muted-foreground">
                {currentOrg.organisations?.name} · {role ? roleLabels[role] : "—"}
              </p>
            ) : null}
            <button
              type="button"
              onClick={signOut}
              disabled={signingOut}
              className="mt-1 min-h-11 w-full rounded-md border border-sidebar-border px-3 py-2 text-sm hover:bg-sidebar-accent disabled:opacity-60"
            >
              {signingOut ? "Signing out…" : "Sign out"}
            </button>
            {signOutError ? <p role="alert" className="text-sm text-destructive">Sign-out could not be completed. Please try again.</p> : null}
          </div>
        </div>
      </aside>

      <main id="main" tabIndex={-1} className="min-w-0 px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-8 sm:pt-10 lg:pb-10">
        <div className="mx-auto flex max-w-6xl flex-col gap-6">{children}</div>
      </main>
      <nav aria-label="Mobile primary navigation" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-sidebar-border bg-sidebar pb-[env(safe-area-inset-bottom)] lg:hidden">
        {mobileItems.map(({ to, label, icon: Icon }) => <Link key={to} to={to} onClick={() => setMenuOpen(false)}
          className="flex min-h-16 flex-col items-center justify-center gap-1 px-1 py-2 text-xs font-medium text-muted-foreground focus-visible:outline-primary"
          activeProps={{ className: "flex min-h-16 flex-col items-center justify-center gap-1 border-t-2 border-primary bg-sidebar-accent px-1 py-2 text-xs font-semibold text-sidebar-foreground" }}>
          <Icon aria-hidden className="size-5" />{label}
        </Link>)}
        <button type="button" aria-expanded={menuOpen} aria-controls="primary-navigation" onClick={() => {
          setMenuOpen((open) => !open);
          menuButton.current?.focus();
        }} className="flex min-h-16 flex-col items-center justify-center gap-1 px-1 py-2 text-xs font-medium text-muted-foreground focus-visible:outline-primary">
          <Menu aria-hidden className="size-5" />More
        </button>
      </nav>
    </div>
  );
}
