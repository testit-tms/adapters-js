import { parseVersionConstraint } from "./syncstorage.version";
import { selectLatest } from "./syncstorage.release-resolver";

const TAGS = [
  "v0.4.3-tms-6.0",
  "v0.4.3",
  "v0.4.2-tms-5.8",
  "v0.4.2",
  "v0.4.1-tms-5.8",
  "v0.4.1",
  "v0.4.0-tms-5.8",
  "v0.4.0",
  "v0.3.12-tms-5.8",
  "v0.3.12",
  "v0.3.8-rc-tms-5.7",
];

describe("selectLatest", () => {
  it("numeric floor picks latest numeric on minor line", () => {
    const floor = parseVersionConstraint("v0.4.0");
    expect(selectLatest(floor, TAGS)).toBe("v0.4.3");
  });

  it("numeric floor ignores tms tags and higher floor", () => {
    const floor = parseVersionConstraint("v0.4.4");
    expect(selectLatest(floor, TAGS)).toBeUndefined();
  });

  it("tms-6.0 floor picks only tms-6.0", () => {
    const floor = parseVersionConstraint("v0.4.0-tms-6.0");
    expect(selectLatest(floor, TAGS)).toBe("v0.4.3-tms-6.0");
  });

  it("tms-5.8 floor does not pick tms-6.0 or numeric", () => {
    const floor = parseVersionConstraint("v0.4.1-tms-5.8");
    expect(selectLatest(floor, TAGS)).toBe("v0.4.2-tms-5.8");
  });

  it("does not cross minor line", () => {
    const floor = parseVersionConstraint("v0.3.0");
    expect(selectLatest(floor, TAGS)).toBe("v0.3.12");
  });

  it("skips unparseable prerelease tags", () => {
    const floor = parseVersionConstraint("v0.3.0-tms-5.7");
    expect(selectLatest(floor, TAGS)).toBeUndefined();
  });
});
