import { captureArtifacts } from "./artifacts";
import type { AppiumCompanionOptions, AttachFn, DriverLike } from "./types";

export type AppiumStepDefinition = {
  title: string;
  description: string;
  steps: AppiumStepDefinition[];
};

export type AppiumStepResult = {
  title: string;
  description: string;
  steps: AppiumStepResult[];
  outcome: "Passed" | "Failed";
  startedOn: Date;
  completedOn: Date;
  duration: number;
};

type OpenStep = {
  title: string;
  startedOn: Date;
};

/**
 * Thin companion helper for pure Appium / WebDriver clients (non-WDIO).
 */
export class AppiumListener {
  private driver?: DriverLike;
  private options: AppiumCompanionOptions;
  private attachFn?: AttachFn;
  private readonly steps: AppiumStepDefinition[] = [];
  private readonly stepResults: AppiumStepResult[] = [];
  private openStep?: OpenStep;

  constructor(options: AppiumCompanionOptions = {}) {
    this.options = {
      saveScreenshots: options.saveScreenshots ?? false,
      savePageSource: options.savePageSource ?? false,
      saveLogs: options.saveLogs ?? [],
      includeAppiumSteps: options.includeAppiumSteps ?? false,
    };
  }

  setDriver(driver: DriverLike): this {
    this.driver = driver;
    return this;
  }

  setAttachFn(attachFn: AttachFn): this {
    this.attachFn = attachFn;
    return this;
  }

  saveScreenshots(enabled = true): this {
    this.options.saveScreenshots = enabled;
    return this;
  }

  savePageSource(enabled = true): this {
    this.options.savePageSource = enabled;
    return this;
  }

  saveLogs(logTypes: string | string[]): this {
    this.options.saveLogs = Array.isArray(logTypes) ? logTypes : [logTypes];
    return this;
  }

  includeAppiumSteps(enabled = true): this {
    this.options.includeAppiumSteps = enabled;
    return this;
  }

  get includeSteps(): boolean {
    return Boolean(this.options.includeAppiumSteps);
  }

  beforeCommand(title: string): void {
    if (!this.includeSteps) {
      return;
    }
    this.openStep = { title, startedOn: new Date() };
  }

  afterCommand(passed: boolean): void {
    if (!this.includeSteps || !this.openStep) {
      return;
    }
    const completedOn = new Date();
    const { title, startedOn } = this.openStep;
    this.openStep = undefined;
    this.steps.push({ title, description: "", steps: [] });
    this.stepResults.push({
      title,
      description: "",
      steps: [],
      outcome: passed ? "Passed" : "Failed",
      startedOn,
      completedOn,
      duration: completedOn.getTime() - startedOn.getTime(),
    });
  }

  async withCommand<T>(title: string, fn: () => Promise<T> | T): Promise<T> {
    this.beforeCommand(title);
    try {
      const result = await fn();
      this.afterCommand(true);
      return result;
    } catch (error) {
      this.afterCommand(false);
      throw error;
    }
  }

  snapshotSteps(): { steps: AppiumStepDefinition[]; stepResults: AppiumStepResult[] } {
    return {
      steps: this.steps.map((s) => ({ ...s, steps: [...(s.steps || [])] })),
      stepResults: this.stepResults.map((s) => ({
        ...s,
        steps: [...(s.steps || [])],
      })),
    };
  }

  resetSteps(): void {
    this.steps.length = 0;
    this.stepResults.length = 0;
    this.openStep = undefined;
  }

  async onFail(): Promise<string[]> {
    if (!this.driver) {
      return [];
    }
    const paths = await captureArtifacts(this.driver, this.options);
    if (paths.length && this.attachFn) {
      await this.attachFn(paths);
    }
    return paths;
  }
}
