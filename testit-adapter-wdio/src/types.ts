export type AttachFn = (
  pathsOrContent: string | string[] | Buffer,
  fileName?: string
) => Promise<unknown> | unknown;

export interface AppiumCompanionOptions {
  saveScreenshots?: boolean;
  savePageSource?: boolean;
  saveLogs?: string[];
  includeAppiumSteps?: boolean;
}

export interface DriverLike {
  takeScreenshot?: () => Promise<string>;
  getPageSource?: () => Promise<string>;
  getLogs?: (logType: string) => Promise<unknown[]>;
  getUrl?: () => Promise<string>;
}
