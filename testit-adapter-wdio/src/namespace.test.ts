import assert from "node:assert/strict";
import { describe, it } from "node:test";
import path from "path";
import { resolveClassName, resolveNamespace } from "./namespace";

describe("resolveNamespace", () => {
  it("returns relative dir for absolute file under cwd", () => {
    const cwd = path.join("D:", "repo", "js-examples", "wdio");
    const file = path.join(cwd, "tests", "site.spec.js");
    assert.equal(resolveNamespace(file, cwd), "tests");
  });

  it("returns relative dir for relative file", () => {
    assert.equal(resolveNamespace("tests/site.spec.js"), "tests");
  });

  it("normalizes windows separators", () => {
    assert.equal(resolveNamespace("tests\\nested\\site.spec.js"), "tests/nested");
  });

  it("returns undefined without file", () => {
    assert.equal(resolveNamespace(undefined), undefined);
  });
});

describe("resolveClassName", () => {
  it("returns basename", () => {
    assert.equal(resolveClassName("tests/site.spec.js"), "site.spec.js");
  });
});
