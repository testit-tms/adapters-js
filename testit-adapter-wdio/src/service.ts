import { captureArtifacts } from "./artifacts";
import type { AppiumCompanionOptions, AttachFn, DriverLike } from "./types";

export interface TestitWdioServiceOptions extends AppiumCompanionOptions {
  /**
   * Optional attach callback. When omitted, the service tries
   * `context.addAttachments` from Mocha/Jest Test IT adapters.
   */
  attachFn?: AttachFn;
}

/**
 * WebdriverIO service companion. Lifecycle stays in mocha/jest Test IT reporters;
 * this service only captures Appium artifacts on failed tests.
 */
export default class TestitWdioService {
  private options: TestitWdioServiceOptions;

  constructor(options: TestitWdioServiceOptions = {}) {
    this.options = {
      saveScreenshots: options.saveScreenshots ?? true,
      savePageSource: options.savePageSource ?? true,
      saveLogs: options.saveLogs ?? [],
      includeAppiumSteps: options.includeAppiumSteps ?? false,
      attachFn: options.attachFn,
    };
  }

  async afterTest(
    _test: unknown,
    context: { addAttachments?: AttachFn },
    result: { passed?: boolean; error?: Error }
  ): Promise<void> {
    if (result?.passed) {
      return;
    }
    const driver = (global as { browser?: DriverLike }).browser;
    if (!driver) {
      return;
    }
    const paths = await captureArtifacts(driver, this.options);
    if (!paths.length) {
      return;
    }
    const attach =
      this.options.attachFn ??
      (typeof context?.addAttachments === "function" ? context.addAttachments.bind(context) : undefined);
    if (attach) {
      await attach(paths);
    }
  }
}
