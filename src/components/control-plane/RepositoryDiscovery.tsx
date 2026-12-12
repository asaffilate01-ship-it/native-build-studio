import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { GitBranch, Search } from "lucide-react";
import { discoverOrganisationRepositories } from "@/lib/repository-discovery.functions";
import { StatusPill } from "./primitives";

export function RepositoryDiscovery({ orgId, onSelect }: {
  orgId: string;
  onSelect: (repository: string, branch: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const discover = useServerFn(discoverOrganisationRepositories);
  const query = useMutation({ mutationFn: ({ page, term }: { page: number; term: string }) =>
    discover({ data: { orgId, search: term, page } }) });
  const result = query.data;
  const run = (page: number, term: string) => { setSubmittedSearch(term); query.mutate({ page, term }); };

  return <section className="panel space-y-4 p-4 sm:p-6" aria-label="Authorised repository discovery">
    <div className="flex items-start gap-3">
      <div className="rounded-lg border border-border bg-muted p-2"><GitBranch aria-hidden className="size-5" /></div>
      <div className="min-w-0">
        <h2 className="text-lg font-semibold">Discover authorised repositories</h2>
        <p className="mt-1 text-sm text-muted-foreground">Review GitHub metadata for this organisation's configured repositories. Selecting a source only prepares the registration form; it does not clone, run, approve or build it.</p>
      </div>
    </div>
    <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(event) => {
      event.preventDefault(); run(0, search.trim());
    }}>
      <label className="sr-only" htmlFor="repository-search">Search authorised repositories</label>
      <input id="repository-search" type="search" value={search} maxLength={100}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Repository name or owner" className="min-h-11 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm" />
      <button type="submit" disabled={query.isPending}
        className="flex min-h-11 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">
        <Search aria-hidden className="size-4" />{query.isPending ? "Checking…" : "Discover"}
      </button>
    </form>
    {query.error ? <p className="text-sm text-destructive" role="alert">{query.error.message}</p> : null}
    {result && !query.isPending && !query.error ? <>
      <p role="status" className="text-xs text-muted-foreground">{result.total} authorised matches · checked {new Date(result.inspectedAt).toLocaleString("en-GB")}. Metadata access is not build readiness.</p>
      {!result.items.length ? <p className="text-sm text-muted-foreground">No repositories match this search.</p> : null}
      <div className="divide-y divide-border rounded-md border border-border">
        {result.items.map((item) => <div key={item.repository} className="flex flex-wrap items-center justify-between gap-3 p-3">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="break-all font-mono text-sm">{item.repository}</p>
            <p className="break-all text-xs text-muted-foreground">{item.defaultBranch ?? "Branch not verified"}{item.private === null ? "" : item.private ? " · Private" : " · Public"}</p>
            <StatusPill tone={item.state === "verified" ? "info" : "warning"}>{item.state === "verified" ? "Metadata accessible" : item.state === "archived" ? "Archived or disabled" : "Access unverified"}</StatusPill>
          </div>
          {item.state === "verified" && item.defaultBranch ? <button type="button"
            onClick={() => onSelect(item.repository, item.defaultBranch!)}
            className="min-h-11 rounded-md border border-border px-3 text-sm font-medium">Use source</button> : null}
        </div>)}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" disabled={result.page === 0 || query.isPending} onClick={() => run(result.page - 1, submittedSearch)}
          className="min-h-11 rounded-md border border-border px-3 text-sm disabled:opacity-40">Previous</button>
        <span className="text-xs text-muted-foreground">Page {result.page + 1} of {Math.max(1, Math.ceil(result.total / result.pageSize))}</span>
        <button type="button" disabled={(result.page + 1) * result.pageSize >= result.total || query.isPending} onClick={() => run(result.page + 1, submittedSearch)}
          className="min-h-11 rounded-md border border-border px-3 text-sm disabled:opacity-40">Next</button>
      </div>
    </> : null}
  </section>;
}
