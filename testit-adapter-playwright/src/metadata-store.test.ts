import {
  applyMetadataTo,
  metadataKey,
  metadataKeys,
  patchTestMetadataForRun,
  releaseTestMetadata,
  resolveTestMetadata,
} from "./metadata-store";
import type { MetadataMessage } from "./labels";

describe("metadata-store", () => {
  const ctx = {
    testId: "tid-1",
    file: "C:/repo/tests/sample.spec.ts",
    titlePath: ["Suite", "Мой тест"],
    title: "Мой тест",
  };

  afterEach(() => {
    releaseTestMetadata(ctx);
  });

  it("metadataKey joins resolved file and title path", () => {
    const key = metadataKey(ctx.file, ctx.titlePath);
    expect(key).toContain("sample.spec.ts");
    expect(key).toContain("Suite");
    expect(key).toContain("Мой тест");
  });

  it("metadataKeys includes testId, file paths and title hashes", () => {
    const keys = metadataKeys(ctx);
    expect(keys[0]).toBe("tid-1");
    expect(keys.some((k) => k.startsWith("hash:"))).toBe(true);
    expect(keys.some((k) => k.includes("sample.spec.ts"))).toBe(true);
  });

  it("patch + resolve merges chunks across alias keys", () => {
    patchTestMetadataForRun(ctx, { externalId: "stable_id" });
    patchTestMetadataForRun(ctx, { namespace: "Suite", classname: "Module" });

    expect(resolveTestMetadata(ctx)).toEqual({
      externalId: "stable_id",
      namespace: "Suite",
      classname: "Module",
    });
  });

  it("later patch overrides earlier value for the same field", () => {
    patchTestMetadataForRun(ctx, { externalId: "first" });
    patchTestMetadataForRun(ctx, { externalId: "second" });
    expect(resolveTestMetadata(ctx)?.externalId).toBe("second");
  });

  it("release clears all alias keys", () => {
    patchTestMetadataForRun(ctx, { externalId: "stable_id" });
    releaseTestMetadata(ctx);
    expect(resolveTestMetadata(ctx)).toBeUndefined();
  });

  it("applyMetadataTo copies known fields only when present", () => {
    const target: MetadataMessage = {
      externalId: "hash",
      displayName: "title",
    };
    applyMetadataTo(target, {
      externalId: "stable",
      namespace: "NS",
      addMessage: "hello",
      workItemIds: ["1"],
    });

    expect(target).toEqual({
      externalId: "stable",
      displayName: "title",
      namespace: "NS",
      addMessage: "hello",
      workItemIds: ["1"],
    });
  });

  it("applyMetadataTo does not wipe fields with empty source", () => {
    const target: MetadataMessage = {
      externalId: "keep",
      namespace: "keep-ns",
    };
    applyMetadataTo(target, {});
    expect(target.externalId).toBe("keep");
    expect(target.namespace).toBe("keep-ns");
  });
});
