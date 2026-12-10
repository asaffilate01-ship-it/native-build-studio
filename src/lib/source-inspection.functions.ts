import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const inspectRegisteredSource = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { appId: string }) => {
    if (!input || typeof input.appId !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.appId)) {
      throw new Error("Select a registered role app.");
    }
    return input;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: app, error } = await supabase.from("native_apps")
      .select("id, org_id, source_repo, source_ref, engine, active")
      .eq("id", data.appId).maybeSingle();
    if (error || !app || !app.active) throw new Error("Active app not available.");
    const { data: member, error: membershipError } = await supabase.from("organisation_members")
      .select("role").eq("org_id", app.org_id).eq("user_id", userId).maybeSingle();
    if (membershipError || !member || !["owner", "release_owner", "product_owner"].includes(member.role)) {
      throw new Error("Only authorised application operators may inspect registered source.");
    }
    const { inspectSourceMetadata } = await import("./source-metadata.server");
    return inspectSourceMetadata(app);
  });
