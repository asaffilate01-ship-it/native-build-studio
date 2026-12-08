import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";

const manifest = JSON.parse(await readFile(new URL("../public/manifest.webmanifest", import.meta.url)));
const worker = await readFile(new URL("../public/factory-sw.js", import.meta.url), "utf8");

test("manifest has same-origin start and real icon assets", async () => {
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.scope, "/");
  assert.equal(manifest.display, "standalone");
  for (const icon of manifest.icons) {
    assert.ok(icon.src.startsWith("/"));
    assert.ok((await readFile(new URL("../public" + icon.src, import.meta.url))).length > 0);
  }
});

test("worker never intercepts writes, API requests or cross-origin navigation", () => {
  const handlers = {};
  vm.runInNewContext(worker, {
    self: { location: { origin: "https://studio.example" }, addEventListener: (name, handler) => { handlers[name] = handler; } },
    URL, Response, fetch: () => { throw new Error("unexpected fetch"); },
  });
  for (const request of [
    { method: "POST", mode: "navigate", url: "https://studio.example/builds" },
    { method: "GET", mode: "cors", url: "https://studio.example/api" },
    { method: "GET", mode: "navigate", url: "https://other.example/" },
  ]) {
    handlers.fetch({ request, respondWith: () => assert.fail("unexpected interception") });
  }
});

test("worker returns network result or public fallback without writing response cache", async () => {
  const handlers = {};
  const fallback = new Response("offline");
  let online = true;
  vm.runInNewContext(worker, {
    self: { location: { origin: "https://studio.example" }, addEventListener: (name, handler) => { handlers[name] = handler; } },
    URL, Response,
    caches: { match: async (key) => { assert.equal(key, "/factory-offline.html"); return fallback; } },
    fetch: async () => { if (!online) throw Error("offline"); return new Response("private live response"); },
  });
  const request = { method: "GET", mode: "navigate", url: "https://studio.example/builds" };
  let result;
  handlers.fetch({ request, respondWith: (value) => { result = value; } });
  assert.equal(await (await result).text(), "private live response");
  online = false;
  handlers.fetch({ request, respondWith: (value) => { result = value; } });
  assert.equal(await (await result).text(), "offline");
});
