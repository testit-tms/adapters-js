import {
  Additions,
  Attachment,
  AutotestPost,
  AutotestResult,
  ConfigComposer,
  IAdditions,
  IStrategy,
  Link,
  StrategyFactory,
  logger,
  type AdapterConfig,
  type Metadata,
} from "testit-js-commons";
import { captureArtifacts } from "./artifacts";
import { startDriverKeepAlive } from "./sessionKeepAlive";
import {
  resetFrameworkSteps,
  snapshotFrameworkSteps,
} from "./frameworkSteps";
import { AppiumListener } from "./listener";
import { resolveClassName, resolveNamespace } from "./namespace";
import type { AppiumCompanionOptions, AttachFn, DriverLike } from "./types";

export interface TestitWdioServiceOptions extends AppiumCompanionOptions {
  attachFn?: AttachFn;
  tmsOptions?: Partial<AdapterConfig>;
  appiumListener?: AppiumListener;
}

export type WdioTestMeta = Metadata & {
  addAttachments?: AttachFn;
  addLinks?: (links: Link | Link[]) => void;
  addMessage?: (message: string) => void;
};

type WdioTest = {
  title?: string;
  file?: string;
};

type WdioTestResult = {
  passed?: boolean;
  error?: Error;
  duration?: number;
};

/** Package-level listener so specs can `require("testit-adapter-wdio").listener`. */
export const sharedAppiumListener = new AppiumListener();

/**
 * WebdriverIO service: TMS lifecycle + Appium FAIL artifacts.
 * Mocha/Jasmine reporters are NOOP under WDIO — this service is the integration point.
 */
export default class TestitWdioService {
  private options: TestitWdioServiceOptions;
  private strategy?: IStrategy;
  private additions?: IAdditions;
  private importRealtime = false;
  private pendingResults: AutotestResult[] = [];
  private attachmentsQueue: Promise<Attachment[]>[] = [];
  private currentTestAttachments: Attachment[] = [];
  private listener: AppiumListener;

  constructor(options: TestitWdioServiceOptions = {}) {
    this.options = {
      saveScreenshots: options.saveScreenshots ?? true,
      savePageSource: options.savePageSource ?? true,
      saveLogs: options.saveLogs ?? [],
      includeAppiumSteps: options.includeAppiumSteps ?? false,
      attachFn: options.attachFn,
      tmsOptions: options.tmsOptions,
      appiumListener: options.appiumListener,
    };
    this.listener = options.appiumListener ?? sharedAppiumListener;
    if (this.options.includeAppiumSteps) {
      this.listener.includeAppiumSteps(true);
    }
    if (this.options.saveScreenshots) {
      this.listener.saveScreenshots(true);
    }
    if (this.options.savePageSource) {
      this.listener.savePageSource(true);
    }
  }

  async before(): Promise<void> {
    const config = new ConfigComposer().compose(this.options.tmsOptions);
    this.importRealtime = Boolean(config.importRealtime);
    this.strategy = StrategyFactory.create(config);
    this.additions = new Additions(config);
    await this.strategy.setup();
    logger.log(`[wdio] TMS setup done, adapterMode=${config.adapterMode}`);
  }

  beforeTest(_test: WdioTest, context: WdioTestMeta): void {
    if (!context) {
      return;
    }
    context.addAttachments = this.addAttachments;
    context.addLinks = this.addLinks;
    context.addMessage = this.addMessage;
    this.currentTestAttachments = [];
  }

  async afterTest(
    test: WdioTest,
    context: WdioTestMeta,
    result: WdioTestResult
  ): Promise<void> {
    if (!this.strategy || !this.additions) {
      return;
    }

    const stopKeepAlive = startDriverKeepAlive(
      (global as { browser?: DriverLike }).browser
    );
    try {
      const passed = Boolean(result?.passed);
      if (!passed) {
        await this.captureAndAttach(context);
      }

      const framework = snapshotFrameworkSteps();
      resetFrameworkSteps();
      const appium = this.options.includeAppiumSteps
        ? this.listener.snapshotSteps()
        : { steps: [], stepResults: [] };
      this.listener.resetSteps();

      const steps = framework.steps.map((fw, i) => {
        const child = appium.steps[i];
        return {
          ...fw,
          steps: child
            ? [{ ...child, steps: [...(child.steps || [])] }]
            : [...(fw.steps || [])],
        };
      });
      const stepResults = framework.stepResults.map((fw, i) => {
        const child = appium.stepResults[i];
        return {
          ...fw,
          steps: child
            ? [{ ...child, steps: [...(child.steps || [])] }]
            : [...(fw.steps || [])],
        };
      });

      const title = test.title ?? "unknown";
      const externalId = context?.externalId ?? title;
      const outcome = passed ? "Passed" : "Failed";
      const duration = result?.duration ?? 0;

      const autotestPost: AutotestPost = {
        externalId,
        name: context?.displayName ?? title,
        description: context?.description,
        title: context?.title,
        links: context?.links,
        labels: context?.labels?.map((label) => ({ name: label })),
        layer: context?.layer,
        namespace: context?.namespace ?? resolveNamespace(test.file),
        classname: context?.classname ?? resolveClassName(test.file),
        steps,
        setup: [],
        teardown: [],
        workItemIds: this.resolveWorkItemIds(context),
        externalKey: title,
      };

      const testRunResult: AutotestResult = {
        autoTestExternalId: externalId,
        outcome,
        startedOn: new Date(Date.now() - duration),
        completedOn: new Date(),
        duration,
        stepResults,
        setupResults: [],
        teardownResults: [],
        attachments: [...this.currentTestAttachments],
        links: [...(this.additions.links ?? [])],
        message: result?.error?.message
          ? [...(this.additions.messages ?? []), result.error.message].join("\n")
          : (this.additions.messages ?? []).join("\n"),
        traces: result?.error?.stack,
        parameters: context?.parameters,
        properties: context?.properties,
      };

      try {
        await this.strategy.loadAutotest(autotestPost, outcome);
        if (this.importRealtime) {
          await this.strategy.loadTestRun([testRunResult]);
        } else {
          this.pendingResults.push(testRunResult);
        }
      } catch (err: unknown) {
        const body = (err as { body?: unknown })?.body ?? err;
        logger.log("Error loading autotest/result. \n", body);
      }

      this.additions.clear();
      this.clearContext(context);
      this.currentTestAttachments = [];
    } finally {
      stopKeepAlive();
    }
  }

  async after(): Promise<void> {
    if (!this.strategy) {
      return;
    }
    try {
      await Promise.all(this.attachmentsQueue).catch((err: unknown) => {
        const body = (err as { body?: unknown })?.body ?? err;
        logger.log("Error loading attachments. \n", body);
      });
      if (!this.importRealtime) {
        await this.strategy.loadTestRun(this.pendingResults);
      }
      await this.strategy.teardown();
      logger.log(`[wdio] TMS teardown done, results=${this.pendingResults.length}`);
    } catch (err: unknown) {
      const body = (err as { body?: unknown })?.body ?? err;
      logger.log("Error during TMS teardown. \n", body);
    }
  }

  private async captureAndAttach(context: WdioTestMeta): Promise<void> {
    const driver = (global as { browser?: DriverLike }).browser;
    if (!driver) {
      return;
    }
    try {
      const paths = await captureArtifacts(driver, this.options);
      if (!paths.length) {
        return;
      }
      const attach =
        this.options.attachFn ??
        (typeof context?.addAttachments === "function"
          ? context.addAttachments.bind(context)
          : this.addAttachments);
      await attach(paths);
    } catch (err: unknown) {
      const body = (err as { body?: unknown })?.body ?? err;
      logger.log("Error capturing Appium artifacts. \n", body);
    }
  }

  private addAttachments = (
    pathsOrContent: string | string[] | Buffer,
    fileName?: string
  ): Promise<Attachment[]> => {
    if (!this.additions) {
      return Promise.resolve([]);
    }

    const additions = this.additions as Additions;
    const promise: Promise<Attachment[]> = Array.isArray(pathsOrContent)
      ? additions.addAttachments(pathsOrContent)
      : additions.addAttachments(pathsOrContent, fileName);

    promise
      .then((attachments) => {
        this.currentTestAttachments.push(...attachments);
      })
      .catch((err: unknown) => {
        const body =
          (err as { body?: unknown; error?: unknown })?.body ??
          (err as { error?: unknown })?.error ??
          err;
        logger.log("Error loading attachment. \n", body);
      });

    this.attachmentsQueue.push(promise);
    return promise;
  };

  private addLinks = (links: Link | Link[]): void => {
    if (!this.additions) {
      return;
    }
    const additions = this.additions as Additions;
    if (Array.isArray(links)) {
      additions.addLinks(links);
    } else {
      additions.addLinks(links);
    }
  };

  private addMessage = (message: string): void => {
    this.additions?.addMessage(message);
  };

  private resolveWorkItemIds(ctx?: Metadata): string[] | undefined {
    if (ctx?.workItemsIds?.length) {
      logger.warn("workItemsIds is deprecated. Use workItemId with a single globalId instead.");
    }
    if (ctx?.workItemId) {
      return [ctx.workItemId];
    }
    return ctx?.workItemsIds;
  }

  private clearContext(ctx?: WdioTestMeta): void {
    if (!ctx) {
      return;
    }
    ctx.externalId = undefined;
    ctx.displayName = undefined;
    ctx.title = undefined;
    ctx.description = undefined;
    ctx.links = [];
    ctx.labels = [];
    ctx.layer = undefined;
    ctx.classname = undefined;
    ctx.namespace = undefined;
    ctx.workItemId = undefined;
    ctx.workItemsIds = [];
    ctx.parameters = {};
    ctx.properties = {};
  }
}
