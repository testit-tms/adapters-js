import { isAutotestSelectedForRun, parseTags } from "./utils";

describe("parseTags layer", () => {
  it("parses @Layer=API tag", () => {
    const parsed = parseTags([{ name: "@Layer=API" }]);
    expect(parsed.layer).toBe("API");
  });

  it("omits layer when tag absent", () => {
    const parsed = parseTags([{ name: "@Labels=smoke" }]);
    expect(parsed.layer).toBeUndefined();
  });

  it("accepts custom layer string", () => {
    const parsed = parseTags([{ name: "@Layer=my-custom-layer" }]);
    expect(parsed.layer).toBe("my-custom-layer");
  });
});

describe("parseSpaceInTag via parseTags", () => {
  it("keeps plain underscores in ExternalId", () => {
    const parsed = parseTags([{ name: "@ExternalId=With_external_id_annotation_success" }]);
    expect(parsed.externalId).toBe("With_external_id_annotation_success");
  });

  it("turns \\_ into a space", () => {
    const parsed = parseTags([{ name: "@ExternalId=With\\_spaced_id" }]);
    expect(parsed.externalId).toBe("With spaced_id");
  });

  it("keeps plain underscores in Description", () => {
    const parsed = parseTags([{ name: "@Description=Cannot_Write_With_Spaces" }]);
    expect(parsed.description).toBe("Cannot_Write_With_Spaces");
  });
});

describe("isAutotestSelectedForRun", () => {
  it("keeps every id when mode is not 0", () => {
    expect(isAutotestSelectedForRun("Add_links_success", undefined)).toBe(true);
  });

  it("keeps only ids present in the filled run", () => {
    const testsInRun = ["With_external_id_annotation_success"];
    expect(isAutotestSelectedForRun("With_external_id_annotation_success", testsInRun)).toBe(true);
    expect(isAutotestSelectedForRun("Add_attachments_success", testsInRun)).toBe(false);
  });
});
