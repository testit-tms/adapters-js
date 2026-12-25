import {
  AnnotationType,
  annotations,
  metadataFromAnnotations,
} from "./annotations";
import { applyMetadataTo } from "./metadata-store";
import type { MetadataMessage } from "./labels";

describe("testit.annotations (declaration-time metadata)", () => {
  it("builds scalar annotations for stable identity fields", () => {
    const anns = annotations({
      externalId: "stable_id",
      displayName: "My test",
      title: "Card title",
      description: "desc",
      namespace: "Suite",
      classname: "Module",
      layer: "API",
      externalKey: "key-1",
    });

    expect(anns).toEqual(
      expect.arrayContaining([
        { type: AnnotationType.externalId, description: "stable_id" },
        { type: AnnotationType.displayName, description: "My test" },
        { type: AnnotationType.title, description: "Card title" },
        { type: AnnotationType.description, description: "desc" },
        { type: AnnotationType.namespace, description: "Suite" },
        { type: AnnotationType.classname, description: "Module" },
        { type: AnnotationType.layer, description: "API" },
        { type: AnnotationType.externalKey, description: "key-1" },
      ]),
    );
  });

  it("emits one workItemId annotation per id", () => {
    const anns = annotations({ workItemIds: ["111", "222"] });
    expect(anns).toEqual([
      { type: AnnotationType.workItemId, description: "111" },
      { type: AnnotationType.workItemId, description: "222" },
    ]);
  });

  it("serializes labels from string[] into Label objects", () => {
    const anns = annotations({ labels: ["a", "b"] });
    expect(anns).toHaveLength(1);
    expect(anns[0].type).toBe(AnnotationType.labels);
    expect(JSON.parse(anns[0].description)).toEqual([{ name: "a" }, { name: "b" }]);
  });

  it("serializes tags, links and params as JSON", () => {
    const anns = annotations({
      tags: ["smoke"],
      links: [{ url: "https://example.com", title: "Ex" }],
      params: { browser: "chromium" },
    });

    const byType = Object.fromEntries(anns.map((a) => [a.type, a.description]));
    expect(JSON.parse(byType[AnnotationType.tags])).toEqual(["smoke"]);
    expect(JSON.parse(byType[AnnotationType.links])).toEqual([
      { url: "https://example.com", title: "Ex" },
    ]);
    expect(JSON.parse(byType[AnnotationType.params])).toEqual({ browser: "chromium" });
  });

  it("skips empty / blank scalars", () => {
    expect(annotations({ externalId: "  ", namespace: undefined })).toEqual([]);
  });

  it("round-trips through metadataFromAnnotations", () => {
    const declared = annotations({
      externalId: "stable_id",
      namespace: "Suite",
      classname: "Module",
      workItemIds: ["42"],
      labels: ["L1"],
      layer: "API",
    });

    expect(metadataFromAnnotations(declared)).toEqual({
      externalId: "stable_id",
      namespace: "Suite",
      classname: "Module",
      workItemIds: ["42"],
      labels: [{ name: "L1" }],
      layer: "API",
    });
  });

  it("ignores non-testit annotations", () => {
    expect(
      metadataFromAnnotations([
        { type: "skip", description: "flaky" },
        { type: AnnotationType.externalId, description: "keep" },
      ]),
    ).toEqual({ externalId: "keep" });
  });

  it("returns empty object for missing annotations", () => {
    expect(metadataFromAnnotations(undefined)).toEqual({});
    expect(metadataFromAnnotations(null)).toEqual({});
    expect(metadataFromAnnotations([])).toEqual({});
  });

  it("tolerates invalid JSON on structured annotations", () => {
    expect(
      metadataFromAnnotations([{ type: AnnotationType.labels, description: "not-json" }]),
    ).toEqual({});
  });
});

describe("metadata merge priority (declaration vs runtime)", () => {
  function defaults(title: string): MetadataMessage {
    return {
      externalId: `hash(${title})`,
      displayName: title,
      addAttachments: [],
      externalKey: title,
    };
  }

  it("declaration wins over hash fallback when body never ran", () => {
    const data = defaults("Мой тест");
    applyMetadataTo(
      data,
      metadataFromAnnotations(
        annotations({
          externalId: "stable_id",
          namespace: "Suite",
          classname: "Module",
          workItemIds: ["99"],
        }),
      ),
    );

    expect(data.externalId).toBe("stable_id");
    expect(data.namespace).toBe("Suite");
    expect(data.classname).toBe("Module");
    expect(data.workItemIds).toEqual(["99"]);
  });

  it("runtime metadata overrides declaration (same fields)", () => {
    const data = defaults("Мой тест");
    applyMetadataTo(
      data,
      metadataFromAnnotations(
        annotations({
          externalId: "from_declaration",
          namespace: "DeclNS",
          classname: "DeclClass",
        }),
      ),
    );
    applyMetadataTo(data, {
      externalId: "from_runtime",
      classname: "RuntimeClass",
    });

    expect(data.externalId).toBe("from_runtime");
    expect(data.namespace).toBe("DeclNS");
    expect(data.classname).toBe("RuntimeClass");
  });

  it("keeps declaration when runtime patch is empty (fixture failure case)", () => {
    const data = defaults("Мой тест");
    applyMetadataTo(
      data,
      metadataFromAnnotations(
        annotations({
          externalId: "stable_id",
          namespace: "Suite",
          classname: "Module",
        }),
      ),
    );
    // No attachments / store — nothing to apply
    applyMetadataTo(data, {});

    expect(data.externalId).toBe("stable_id");
    expect(data.namespace).toBe("Suite");
    expect(data.classname).toBe("Module");
  });
});
