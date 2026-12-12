import { canonicalGitHubRepository } from "./engineering.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const DISCOVERY_PAGE_SIZE = 10;

export type DiscoveryRequest = { orgId: string; search: string; page: number };

export function parseDiscoveryRequest(value: unknown): DiscoveryRequest {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid discovery request.");
  const { orgId, search, page } = value as Record<string, unknown>;
  if (typeof orgId !== "string" || !UUID.test(orgId)) throw new Error("Select an organisation.");
  if (typeof search !== "string" || search.length > 100 || /[\x00-\x1f\x7f]/.test(search)) throw new Error("Invalid repository search.");
  if (typeof page !== "number" || !Number.isSafeInteger(page) || page < 0 || page > 99) throw new Error("Invalid page.");
  return { orgId: orgId.toLowerCase(), search: search.trim().toLowerCase(), page };
}

/** The client cannot supply repositories; only the server-owned tenant allowlist can. */
export function discoverAllowedPage(raw: string, request: DiscoveryRequest) {
  let map: unknown;
  try { map = JSON.parse(raw); } catch { throw new Error("Repository discovery is not configured."); }
  if (!map || typeof map !== "object" || Array.isArray(map) || !Object.hasOwn(map, request.orgId)) {
    throw new Error("Repository discovery is not configured for this organisation.");
  }
  const list = (map as Record<string, unknown>)[request.orgId];
  if (!Array.isArray(list) || list.length > 1000) throw new Error("Invalid organisation repository configuration.");
  const canonical = [...new Set(list.map((entry: unknown) => {
    if (typeof entry !== "string") throw new Error("Invalid organisation repository configuration.");
    return canonicalGitHubRepository(entry);
  }))].sort();
  const matches = canonical.filter((repository) => repository.includes(request.search));
  const start = request.page * DISCOVERY_PAGE_SIZE;
  return { repositories: matches.slice(start, start + DISCOVERY_PAGE_SIZE), total: matches.length, page: request.page, pageSize: DISCOVERY_PAGE_SIZE };
}

export type RepositoryDiscoveryItem = {
  repository: string;
  state: "verified" | "archived" | "unavailable";
  defaultBranch: string | null;
  private: boolean | null;
};

export function verifyRepositoryMetadata(repository: string, value: unknown): RepositoryDiscoveryItem {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid GitHub metadata.");
  const { full_name, default_branch, private: visibility, archived, disabled } = value as Record<string, unknown>;
  if (typeof full_name !== "string" || canonicalGitHubRepository(full_name) !== repository ||
      typeof default_branch !== "string" || !default_branch || default_branch.length > 200 ||
      /[\x00-\x1f\x7f]/.test(default_branch) || typeof visibility !== "boolean" ||
      typeof archived !== "boolean" || typeof disabled !== "boolean") throw new Error("Invalid GitHub metadata.");
  return { repository, state: archived || disabled ? "archived" : "verified", defaultBranch: default_branch, private: visibility };
}
