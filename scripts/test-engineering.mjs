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
