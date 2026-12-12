import { discoverAllowedPage, verifyRepositoryMetadata, type DiscoveryRequest, type RepositoryDiscoveryItem } from "./repository-discovery";

export async function discoverRepositories(request: DiscoveryRequest) {
  const token = process.env.FACTORY_SOURCE_INSPECT_TOKEN?.trim();
  if (!token) throw new Error("Read-only GitHub connection is not configured.");
  const result = discoverAllowedPage(process.env.FACTORY_SOURCE_REPOSITORY_ALLOWLIST || "", request);
  // At most ten requests per explicit user action, at most four concurrent.
  const items: RepositoryDiscoveryItem[] = [];
  const inspect = async (repository: string): Promise<RepositoryDiscoveryItem> => {
    try {
      const response = await fetch(`https://api.github.com/repos/${repository}`, {
        headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`, "X-GitHub-Api-Version": "2022-11-28" },
        redirect: "error", signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) throw new Error("Repository metadata unavailable.");
      const raw = await response.text();
      if (raw.length > 100000) throw new Error("Metadata limit exceeded.");
      return verifyRepositoryMetadata(repository, JSON.parse(raw));
    } catch {
      return { repository, state: "unavailable", defaultBranch: null, private: null };
    }
  };
  for (let index = 0; index < result.repositories.length; index += 4) {
    items.push(...await Promise.all(result.repositories.slice(index, index + 4).map(inspect)));
  }
  return { items, total: result.total, page: result.page, pageSize: result.pageSize, inspectedAt: new Date().toISOString() };
}
