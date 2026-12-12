import assert from "node:assert/strict";
import test from "node:test";
import { parseBuildRequest, definitivelyRejected, PRODUCTION_BLOCKED } from "../src/lib/build-request.ts";

const request = { appId: "12345678-1234-1234-1234-123456789ABC", platform: "all",
  submitToInternal: false, uploadMetadata: false, sourceSha: "A".repeat(40) };
test("normalises a full immutable source identity and explicit build options", () => {
  assert.deepEqual(parseBuildRequest({...request, extra: "discard"}), {
    ...request, appId: request.appId.toLowerCase(), sourceSha: "a".repeat(40),
  });
});
test("rejects invalid input, ambiguous coercions, short SHAs and implicit metadata uploads", () => {
  for (const invalid of [null, [], "app", {...request, appId: "other"},
    {...request, platform: "web"}, {...request, sourceSha: "abcdef0"},
    {...request, sourceSha: 123}, {...request, submitToInternal: "false"},
    {...request, uploadMetadata: null}, {...request, uploadMetadata: true}]) {
    assert.throws(() => parseBuildRequest(invalid));
  }
});
test("only definitive rejection can release an active request; timeout and server errors remain uncertain", () => {
  for (const code of [400,401,403,404,422]) assert.equal(definitivelyRejected(code), true);
  for (const code of [200,408,409,429,500,502,503,504,0]) assert.equal(definitivelyRejected(code), false);
  assert.match(PRODUCTION_BLOCKED, /verified provider upload/);
});
