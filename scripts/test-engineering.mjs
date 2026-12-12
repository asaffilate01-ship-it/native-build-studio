import assert from "node:assert/strict";
import test from "node:test";
import { canonicalGitHubRepository, repositoryAllowed, classifyPackage, createReadinessEvidence, createAgentBrief, agentTasks } from "../src/lib/engineering.ts";

test("only canonical and explicitly tenant-authorised repositories are inspected", () => {
  assert.equal(canonicalGitHubRepository("https://github.com/Example/App.git"), "example/app");
  const allowed = JSON.stringify({ first: ["example/app"], second: ["example/other"] });
  assert.equal(repositoryAllowed(allowed, "first", "example/app"), true);
  assert.equal(repositoryAllowed(allowed, "second", "example/app"), false);
  assert.equal(repositoryAllowed(allowed, "missing", "example/app"), false);
  assert.equal(repositoryAllowed("invalid", "first", "example/app"), false);
  for (const value of ["../app", "https://token@github.com/example/app", "https://example.com/a/b", "example/app?x=1"]) {
    assert.throws(() => canonicalGitHubRepository(value));
  }
});
test("engine recommendations are conservative for SSR and real React Native", () => {
  assert.equal(classifyPackage({ dependencies: { expo: "*", "react-native": "*" } }).engine, "expo");
  assert.equal(classifyPackage({ dependencies: { "react-dom": "*" } }).engine, "capacitor");
  assert.equal(classifyPackage({ dependencies: { "react-dom": "*", "@tanstack/react-start": "*" } }).engine, "manual");
  assert.equal(classifyPackage({ dependencies: { "react-native": "*" } }).engine, "manual");
  assert.equal(classifyPackage({ scripts: { build: "do not execute" } }).hasBuildScript, true);
  assert.throws(() => classifyPackage({ dependencies: [] }));
});
const app = { slug: "customer", suite: "example", app_role: "customer", display_name: "Example", engine: "capacitor", ios_bundle_id: "uk.example.app", android_package: "uk.example.app", version: "1.0.0", token: "never export", source_repo: "private repo" };
test("Dokuvera evidence is minimised and never claims independent verification", () => {
  const result = createReadinessEvidence(app, [{ check_key: "ios", category: "QA", state: "done", notes: "secret notes" }], "2026-12-10T00:00:00Z");
  assert.equal(result.totals.done, 1);
  assert.equal(result.verification, "manual_checklist_not_independent_device_or_store_verification");
  assert.doesNotMatch(JSON.stringify(result), /never export|secret notes|private repo/);
});
test("every agent brief is role-aware, advisory and denies mutation and release", () => {
  for (const task of Object.keys(agentTasks)) {
    const brief = createAgentBrief(task, app);
    assert.match(brief, /Role: customer/);
    assert.match(brief, /Never request or disclose credentials/);
    assert.match(brief, /Do not claim tests/);
    assert.doesNotMatch(brief, /never export|private repo/);
  }
});


import { parseDiscoveryRequest, discoverAllowedPage, verifyRepositoryMetadata } from "../src/lib/repository-discovery.ts";
const org = "11111111-1111-4111-8111-111111111111";
const otherOrg = "22222222-2222-4222-8222-222222222222";
test("repository discovery is tenant scoped, canonical, paginated and bounded", () => {
  const list = Array.from({length: 12}, (_, i) => "example/app-" + String(i).padStart(2, "0"));
  const config = JSON.stringify({[org]: [...list, "https://github.com/Example/App-00.git"], [otherOrg]: ["private/other"]});
  const input = parseDiscoveryRequest({orgId: org, search: "", page: 0});
  const first = discoverAllowedPage(config, input);
  assert.equal(first.total, 12);
  assert.equal(first.repositories.length, 10);
  assert.equal(discoverAllowedPage(config, {...input, page: 1}).repositories.length, 2);
  assert.equal(discoverAllowedPage(config, {...input, search: "private"}).total, 0);
  assert.throws(() => discoverAllowedPage(config, {...input, orgId: "missing"}));
  assert.throws(() => discoverAllowedPage(JSON.stringify({[org]: ["https://user@github.com/a/b"]}), input));
  assert.throws(() => parseDiscoveryRequest({orgId: org, search: "", page: -1}));
});
test("metadata does not trust redirects, mismatched identity or unverified state", () => {
  const metadata = {full_name: "Example/App", default_branch: "main", private: true, archived: false, disabled: false, secret: "discard"};
  const result = verifyRepositoryMetadata("example/app", metadata);
  assert.deepEqual(result, {repository: "example/app", state: "verified", defaultBranch: "main", private: true});
  assert.equal(verifyRepositoryMetadata("example/app", {...metadata, archived: true}).state, "archived");
  assert.throws(() => verifyRepositoryMetadata("example/app", {...metadata, full_name: "other/app"}));
  assert.throws(() => verifyRepositoryMetadata("example/app", {...metadata, private: "yes"}));
});
