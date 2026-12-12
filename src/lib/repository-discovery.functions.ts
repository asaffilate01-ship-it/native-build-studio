import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { parseDiscoveryRequest, type DiscoveryRequest } from "./repository-discovery";

export const discoverOrganisationRepositories = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: DiscoveryRequest) => parseDiscoveryRequest(value))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: member, error } = await supabase.from("organisation_members")
      .select("role").eq("org_id", data.orgId).eq("user_id", userId).maybeSingle();
    if (error || !member || !["owner", "release_owner", "product_owner"].includes(member.role)) {
      throw new Error("Only authorised application operators may discover repositories.");
    }
    const { discoverRepositories } = await import("./repository-discovery.server");
    return discoverRepositories(data);
  });
