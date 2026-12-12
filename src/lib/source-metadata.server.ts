import { canonicalGitHubRepository, classifyPackage, repositoryAllowed } from "./engineering";

type RegisteredApp = { id: string; org_id: string; source_repo: string; source_ref: string; engine: string };

export async function inspectSourceMetadata(app: RegisteredApp) {
  const token = process.env.FACTORY_SOURCE_INSPECT_TOKEN?.trim();
  const allowlist = process.env.FACTORY_SOURCE_REPOSITORY_ALLOWLIST || "";
  if (!token || !allowlist) throw new Error("Read-only GitHub source inspection is not configured.");
  const repository = canonicalGitHubRepository(app.source_repo);
  if (!repositoryAllowed(allowlist, app.org_id, repository)) {
    throw new Error("This repository is not authorised for this organisation's inspection connection.");
  }
  const ref = app.source_ref.trim();
  if (!ref || ref.length > 200 || /[\x00-\x1f\x7f]/.test(ref)) throw new Error("Invalid source ref.");
  const headers = { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`, "X-GitHub-Api-Version": "2022-11-28" };
  const root = `https://api.github.com/repos/${repository}`;
  const get = (url: string, accept = headers.Accept) => fetch(url, {
    headers: { ...headers, Accept: accept }, redirect: "error", signal: AbortSignal.timeout(15000),
  });
  const commit = await get(`${root}/commits/${encodeURIComponent(ref)}`);
  if (!commit.ok) throw new Error(`GitHub source ref could not be verified (HTTP ${commit.status}).`);
  const metadata: { sha?: string } = await commit.json();
  const sha = metadata.sha;
  if (typeof sha !== "string" || !/^[0-9a-f]{40}$/i.test(sha)) throw new Error("GitHub did not return a full commit SHA.");
  const packageResponse = await get(`${root}/contents/package.json?ref=${sha}`, "application/vnd.github.raw+json");
  const common = { appId: app.id, repository, ref, sha, configuredEngine: app.engine, inspectedAt: new Date().toISOString() };
  if (packageResponse.status === 404) return { ...common, engine: "manual", hasBuildScript: false,
    serverRenderingDetected: false, reason: "Root package.json not found. Check repository layout and monorepo configuration." };
  if (!packageResponse.ok) throw new Error(`Package metadata could not be read (HTTP ${packageResponse.status}).`);
  const body = await packageResponse.text();
  if (body.length > 200000) throw new Error("Package metadata exceeds inspection limit.");
  let value: unknown;
  try { value = JSON.parse(body); } catch { throw new Error("Root package.json is invalid."); }
  return { ...common, ...classifyPackage(value) };
}
