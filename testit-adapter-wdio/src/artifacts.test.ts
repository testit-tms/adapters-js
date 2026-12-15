import * as assert from "assert";
import * as fs from "fs";
import { captureArtifacts, capturePageSource, captureScreenshot } from "./artifacts";
import type { DriverLike } from "./types";

async function run(): Promise<void> {
  const driver: DriverLike = {
    takeScreenshot: async () => Buffer.from("png").toString("base64"),
    getPageSource: async () => "<hierarchy/>",
    getLogs: async () => [{ message: "hello" }],
  };

  const screenshot = await captureScreenshot(driver);
  assert.ok(screenshot);
  assert.ok(fs.existsSync(screenshot!));
  assert.deepStrictEqual(fs.readFileSync(screenshot!), Buffer.from("png"));

  const source = await capturePageSource(driver);
  assert.ok(source);
  assert.strictEqual(fs.readFileSync(source!, "utf8"), "<hierarchy/>");

  const paths = await captureArtifacts(driver, {
    saveScreenshots: true,
    savePageSource: true,
    saveLogs: ["driver"],
  });
  assert.strictEqual(paths.length, 3);

  const empty = await captureScreenshot({});
  assert.strictEqual(empty, undefined);
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
