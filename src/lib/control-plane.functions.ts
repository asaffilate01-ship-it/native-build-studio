import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { definitivelyRejected, parseBuildRequest, PRODUCTION_BLOCKED } from "./build-request";

type Role = "owner" | "release_owner" | "product_owner" | "member";

type QueueBuildInput = {
  appId: string;
  platform: "ios" | "android" | "all";
  submitToInternal: boolean;
  uploadMetadata: boolean;
  sourceSha?: string | undefined;
};

function githubSettings() {
  const token = process.env.FACTORY_GITHUB_TOKEN?.trim();
  const repository = process.env.FACTORY_GITHUB_REPOSITORY?.trim();
  const ref = process.env.FACTORY_GITHUB_REF?.trim() || "main";
  if (ref !== "main") throw new Error("Hosted builds require the factory main branch.");
  if (!token || !repository || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)) {
    throw new Error(
      "The build bridge is not configured. Set FACTORY_GITHUB_TOKEN and FACTORY_GITHUB_REPOSITORY as server-only secrets.",
    );
  }
  return { token, repository, ref };
}

async function requirePrivateFactory(promotion: boolean) {
  if (process.env.FACTORY_HOSTED_BUILDS_ENABLED !== "true" ||
      (promotion && process.env.FACTORY_PROMOTION_ENABLED !== "true")) {
    throw new Error("Hosted builds or production promotion are disabled pending infrastructure verification.");
  }
  const { token, repository } = githubSettings();
  const response = await fetch(`https://api.github.com/repos/${repository}`, {
    headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15000),
    redirect: "error",
  });
  if (!response.ok) throw new Error("Unable to verify private factory repository.");
  const metadata: { private?: boolean } = await response.json();
  if (metadata.private !== true) throw new Error("Hosted builds require a private factory repository.");
}

class WorkflowDispatchError extends Error {
  constructor(message: string, readonly rejected: boolean) { super(message); }
}

async function dispatchWorkflow(workflow: string, inputs: Record<string, string>) {
  const { token, repository, ref } = githubSettings();
  const response = await fetch(
    `https://api.github.com/repos/${repository}/actions/workflows/${workflow}/dispatches`,
    {
      method: "POST",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      body: JSON.stringify({ ref, inputs }),
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    },
  );
  if (!response.ok) {
    throw new WorkflowDispatchError(`GitHub workflow dispatch returned HTTP ${response.status}. Check the scoped connection and workflow.`, definitivelyRejected(response.status));
  }
  return `https://github.com/${repository}/actions`;
}

/**
 * Queue a native build. Privileged: the browser never dispatches GitHub
 * workflows directly. This server boundary verifies organisation role,
 * records the job and writes an audit event.
 */
export const queueBuild = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: QueueBuildInput) => parseBuildRequest(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: app, error: appError } = await supabase
      .from("native_apps")
      .select("id, slug, org_id, active, display_name")
      .eq("id", data.appId)
      .maybeSingle();

    if (appError) throw new Error(appError.message);
    if (!app || !app.active) throw new Error("Unknown or inactive app.");

    const { data: membership } = await supabase
      .from("organisation_members")
      .select("role")
      .eq("org_id", app.org_id)
      .eq("user_id", userId)
      .maybeSingle();

    const role = membership?.role as Role | undefined;
    if (!role || !["owner", "release_owner"].includes(role)) {
      throw new Error("Only an owner or release owner may queue builds.");
    }

    await requirePrivateFactory(false);

    // Service-only transaction re-checks membership, locks the application,
    // and creates the request plus its audit event. Missing migration fails closed.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: requests, error: requestError } = await supabaseAdmin.rpc("create_native_build_request", {
      p_app_id: app.id,
      p_actor_id: userId,
      p_platform: data.platform,
      p_source_sha: data.sourceSha,
      p_submit: data.submitToInternal,
      p_metadata: data.uploadMetadata,
    });
    const job = requests?.[0];
    if (requestError || !job) {
      if (requestError?.code === "55000") throw new Error("Another build for this app is active. Reconcile it before requesting a different build.");
      throw new Error("Build request could not be recorded. Check the control-plane integrity migration and permissions.");
    }
    if (!job.created) {
      return { jobId: job.job_id, runnerUrl: job.runner_url ?? "", reused: true };
    }

    let runnerUrl: string;
    try {
      runnerUrl = await dispatchWorkflow("build-app.yml", {
        app_slug: app.slug,
        control_plane_job_id: job.job_id,
        platform: data.platform,
        submit: data.submitToInternal ? "true" : "false",
        metadata: data.uploadMetadata ? "true" : "false",
        source_sha: data.sourceSha,
      });
    } catch (dispatchError) {
      const rejected = dispatchError instanceof WorkflowDispatchError && dispatchError.rejected;
      const failure = rejected
        ? "GitHub rejected dispatch. Review connection settings."
        : "Dispatch outcome uncertain. Reconcile GitHub before any new request.";
      const { error: updateError } = await supabaseAdmin.from("native_build_jobs")
        .update(rejected ? { status: "failed", finished_at: new Date().toISOString(), failure_summary: failure }
          : { failure_summary: failure })
        .eq("id", job.job_id).eq("app_id", app.id).eq("org_id", app.org_id).eq("status", "queued");
      if (updateError) throw new Error("Dispatch could not be reconciled. Do not retry until an operator checks the recorded job.");
      throw new Error(failure);
    }
    // Do not overwrite a runner's authoritative status or exact run URL.
    const { error: updateError } = await supabaseAdmin.from("native_build_jobs")
      .update({ runner_url: runnerUrl })
      .eq("id", job.job_id).eq("app_id", app.id).eq("org_id", app.org_id).eq("status", "queued").is("runner_url", null);
    if (updateError) throw new Error("GitHub accepted dispatch, but the queue link could not be saved. Reconcile the existing request; do not retry.");
    return { jobId: job.job_id, runnerUrl, reused: false };
  });

type SubmitTestedBuildInput = {
  appId: string;
  platform: "ios" | "android";
  testedBuildNumber: number;
  sourceSha: string;
  qaNotes: string;
  confirmation: string;
};

/** Submit the exact build that passed QA; this never creates a replacement binary. */
export const submitTestedBuild = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: SubmitTestedBuildInput) => {
    if (!input?.appId) throw new Error("An app must be selected.");
    if (!["ios", "android"].includes(input.platform)) throw new Error("Invalid platform.");
    if (!Number.isInteger(input.testedBuildNumber) || input.testedBuildNumber < 1) {
      throw new Error("Enter the exact positive TestFlight build number or Play version code.");
    }
    if (!/^[0-9a-fA-F]{40}$/.test(input.sourceSha.trim())) {
      throw new Error("Enter the tested source commit SHA.");
    }
    if (input.qaNotes.trim().length < 20) {
      throw new Error("Add meaningful real-device QA evidence (at least 20 characters).");
    }
    return input;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: app, error: appError } = await supabase
      .from("native_apps")
      .select("id, slug, org_id, active")
      .eq("id", data.appId)
      .maybeSingle();
    if (appError) throw new Error(appError.message);
    if (!app || !app.active) throw new Error("Unknown or inactive app.");

    const { data: membership } = await supabase
      .from("organisation_members")
      .select("role")
      .eq("org_id", app.org_id)
      .eq("user_id", userId)
      .maybeSingle();
    const role = membership?.role as Role | undefined;
    if (!role || !["owner", "release_owner"].includes(role)) {
      throw new Error("Only an owner or release owner may submit tested builds.");
    }
    if (data.confirmation.trim() !== `SUBMIT ${app.slug}`) {
      throw new Error(`Confirmation must be exactly: SUBMIT ${app.slug}`);
    }

    // Never turn manually entered build numbers or QA notes into production authority.
    throw new Error(PRODUCTION_BLOCKED);
  });

type PlanDecisionInput = {
  planId: string;
  status: "approved" | "superseded";
};

/** Approve or supersede a plan version. Product owners and owners only. */
export const decidePlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: PlanDecisionInput) => {
    if (!input?.planId) throw new Error("A plan must be selected.");
    if (!["approved", "superseded"].includes(input.status)) throw new Error("Invalid decision.");
    return input;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: plan, error: planError } = await supabase
      .from("native_app_plans")
      .select("id, org_id, app_id, version, status")
      .eq("id", data.planId)
      .maybeSingle();

    if (planError) throw new Error(planError.message);
    if (!plan) throw new Error("Plan not found.");

    const { data: membership } = await supabase
      .from("organisation_members")
      .select("role")
      .eq("org_id", plan.org_id)
      .eq("user_id", userId)
      .maybeSingle();

    const role = membership?.role as Role | undefined;
    if (!role || !["owner", "product_owner"].includes(role)) {
      throw new Error("Only an owner or product owner may approve or supersede a plan.");
    }

    const { error } = await supabase
      .from("native_app_plans")
      .update({
        status: data.status,
        approved_by: data.status === "approved" ? userId : null,
        approved_at: data.status === "approved" ? new Date().toISOString() : null,
      })
      .eq("id", plan.id);

    if (error) throw new Error(error.message);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("audit_events").insert({
      org_id: plan.org_id,
      actor_id: userId,
      actor_email: (context.claims as { email?: string } | null)?.email ?? "",
      action: data.status === "approved" ? "plan.approved" : "plan.superseded",
      target: `plan v${plan.version}`,
      detail: { plan_id: plan.id },
    });

    return { ok: true };
  });

type RecordEventInput = {
  orgId: string;
  action: string;
  target?: string;
  detail?: Record<string, string | number | boolean | null>;
};

/** Write an audit event for a member action performed in the browser. */
export const recordAuditEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: RecordEventInput) => {
    if (!input?.orgId || !input?.action)
      throw new Error("An organisation and action are required.");
    return input;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: membership } = await supabase
      .from("organisation_members")
      .select("role")
      .eq("org_id", data.orgId)
      .eq("user_id", userId)
      .maybeSingle();

    if (!membership) throw new Error("You are not a member of this organisation.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("audit_events").insert({
      org_id: data.orgId,
      actor_id: userId,
      actor_email: (context.claims as { email?: string } | null)?.email ?? "",
      action: data.action.slice(0, 120),
      target: (data.target ?? "").slice(0, 200),
      detail: data.detail ?? {},
    });

    return { ok: true };
  });
