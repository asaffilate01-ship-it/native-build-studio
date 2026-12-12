/** Runtime validation at the untrusted browser/server boundary. */
export type BuildRequest = {
  appId: string;
  platform: "ios" | "android" | "all";
  submitToInternal: boolean;
  uploadMetadata: boolean;
  sourceSha: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHA = /^[0-9a-f]{40}$/i;

export function parseBuildRequest(input: unknown): BuildRequest {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Invalid build request.");
  const value = input as Record<string, unknown>;
  const { appId, platform, submitToInternal, uploadMetadata, sourceSha } = value;
  if (typeof appId !== "string" || !UUID.test(appId)) throw new Error("Select a registered application.");
  if (platform !== "ios" && platform !== "android" && platform !== "all") throw new Error("Invalid platform.");
  if (typeof submitToInternal !== "boolean" || typeof uploadMetadata !== "boolean") {
    throw new Error("Choose explicit build and metadata delivery options.");
  }
  if (uploadMetadata && !submitToInternal) throw new Error("Metadata upload requires internal distribution.");
  if (typeof sourceSha !== "string" || !SHA.test(sourceSha.trim())) {
    throw new Error("Enter the full 40-character approved source commit SHA.");
  }
  return { appId: appId.toLowerCase(), platform, submitToInternal, uploadMetadata, sourceSha: sourceSha.trim().toLowerCase() };
}

/** Network errors and ambiguous upstream responses require reconciliation, never blind retries. */
export function definitivelyRejected(status: number): boolean {
  return [400, 401, 403, 404, 422].includes(status);
}

export const PRODUCTION_BLOCKED =
  "Production promotion is unavailable until a verified provider upload, immutable build evidence and independent QA approval are bound to the release.";
