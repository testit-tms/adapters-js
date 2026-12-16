import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import type { DriverLike } from "./types";

function tempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "testit-appium-"));
}

export async function captureScreenshot(driver: DriverLike): Promise<string | undefined> {
  if (!driver?.takeScreenshot) {
    return undefined;
  }
  try {
    const base64 = await driver.takeScreenshot();
    const filePath = path.join(tempDir(), "screenshot.png");
    fs.writeFileSync(filePath, Buffer.from(base64, "base64"));
    return filePath;
  } catch {
    return undefined;
  }
}

export async function capturePageSource(driver: DriverLike): Promise<string | undefined> {
  if (!driver?.getPageSource) {
    return undefined;
  }
  try {
    const source = await driver.getPageSource();
    const filePath = path.join(tempDir(), "page_source.xml");
    fs.writeFileSync(filePath, source, "utf8");
    return filePath;
  } catch {
    return undefined;
  }
}

export async function captureLogs(
  driver: DriverLike,
  logType: string
): Promise<string | undefined> {
  if (!driver?.getLogs) {
    return undefined;
  }
  try {
    const entries = await driver.getLogs(logType);
    if (!entries?.length) {
      return undefined;
    }
    const content = entries
      .map((entry) => (typeof entry === "string" ? entry : JSON.stringify(entry)))
      .join("\n\n");
    const filePath = path.join(tempDir(), `logs-${logType}.txt`);
    fs.writeFileSync(filePath, content, "utf8");
    return filePath;
  } catch {
    return undefined;
  }
}

export async function captureArtifacts(
  driver: DriverLike,
  options: {
    saveScreenshots?: boolean;
    savePageSource?: boolean;
    saveLogs?: string[];
  }
): Promise<string[]> {
  const paths: string[] = [];
  if (options.saveScreenshots) {
    const screenshot = await captureScreenshot(driver);
    if (screenshot) paths.push(screenshot);
  }
  if (options.savePageSource) {
    const source = await capturePageSource(driver);
    if (source) paths.push(source);
  }
  for (const logType of options.saveLogs ?? []) {
    const logs = await captureLogs(driver, logType);
    if (logs) paths.push(logs);
  }
  return paths;
}
