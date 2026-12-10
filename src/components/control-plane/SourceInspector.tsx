import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { inspectRegisteredSource } from "@/lib/source-inspection.functions";
import type { NativeApp } from "@/hooks/useApps";
import { Field, StatusPill } from "./primitives";

export function SourceInspector({ apps }: { apps: NativeApp[] }) {
  const [selection, setSelection] = useState("");
  const active = apps.filter((app) => app.active);
  const app = active.find((item) => item.id === selection) ?? active[0];
  return (
    <section className="panel space-y-4 p-4 sm:p-6">
      <div>
        <h2 className="text-lg font-semibold">GitHub source inspection</h2>
        <p className="mt-1 text-sm text-muted-foreground">Read-only inspection of authorised repositories. Resolve the current commit and recommend a build engine without cloning, installing, executing or approving code.</p>
      </div>
      {app ? <>
        <Field label="Registered application">
          <select value={app.id} onChange={(event) => setSelection(event.target.value)}
            className="min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
            {active.map((item) => <option key={item.id} value={item.id}>{item.suite} · {item.display_name}</option>)}
          </select>
        </Field>
        <Inspection key={app.id} app={app} />
      </> : <p className="text-sm text-muted-foreground">Register an active role app in Portfolio first.</p>}
    </section>
  );
}

function Inspection({ app }: { app: NativeApp }) {
  const inspect = useServerFn(inspectRegisteredSource);
  const check = useMutation({ mutationFn: () => inspect({ data: { appId: app.id } }) });
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-3">
      <button type="button" disabled={check.isPending} onClick={() => { setCopied(false); check.mutate(); }}
        className="min-h-11 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">
        {check.isPending ? "Inspecting…" : "Inspect source"}
      </button>
      {check.error ? <p role="alert" className="text-sm text-destructive">{check.error.message}</p> : null}
      {check.data ? <div className="space-y-3 rounded-md border border-border p-4">
        <StatusPill tone="info">Metadata inspected — not build approval</StatusPill>
        <p className="break-all text-sm">{check.data.repository} · {check.data.ref}</p>
        <p className="text-sm">{check.data.reason}</p>
        <p className="text-sm">Configured: {check.data.configuredEngine} · Recommended: {check.data.engine} · Build script: {check.data.hasBuildScript ? "present" : "not detected"}</p>
        <code className="block break-all text-xs">{check.data.sha}</code>
        <button type="button" onClick={async () => {
          try { await navigator.clipboard.writeText(check.data.sha); setCopied(true); } catch { setCopied(false); }
        }} className="min-h-11 rounded-md border border-border px-3 text-sm">
          {copied ? "Copied" : "Copy full commit SHA"}
        </button>
        <p className="text-xs text-muted-foreground">Inspected {new Date(check.data.inspectedAt).toLocaleString("en-GB")}. Commit approval remains a separate operator action.</p>
      </div> : null}
    </div>
  );
}
