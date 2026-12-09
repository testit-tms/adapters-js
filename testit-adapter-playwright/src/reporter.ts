import { FullConfig } from "@playwright/test";
import {
  Reporter,
  Suite,
  TestCase,
  TestResult,
  TestStep,
} from "@playwright/test/reporter";
import {
  ConfigComposer,
  StrategyFactory,
  IStrategy,
  Utils,
  Additions,
  Attachment,
  AdapterConfig,
  AutotestResult,
  logger,
} from "testit-js-commons";
import { Converter } from "./converter";
import { metadataFromAnnotations } from "./annotations";
import { MetadataMessage } from "./labels";
import { applyMetadataTo, releaseTestMetadata, resolveTestMetadata } from "./metadata-store";
import { processAttachmentExtensions, resolveAttachmentParentStep, stepAttachRegexp } from "./utils";
import { Result, ResultAttachment } from "./models/result";
import path from "path";

export type ReporterOptions = {
  detail?: boolean;
  outputFolder?: string;
  suiteTitle?: boolean;
  environmentInfo?: Record<string, string>;
  tmsOptions?: AdapterConfig;
};
type ReporterAdapterConfig = AdapterConfig & { importRealtime?: boolean };

class TmsReporter implements Reporter {
  config!: FullConfig;
  suite!: Suite;
  options: ReporterOptions;
  strategy: IStrategy;
  private readonly additions: Additions;
  private testCache = new Array<TestCase>();
  private stepsMap = new Map<TestStep, TestCase>();
  private attachmentStepsCache = new Array<TestStep>();
  private attachmentsMap = new Map<Attachment, TestStep>();
  private loadTestPromises = new Array<Promise<void>>();
  private setupPromise: Promise<void> = Promise.resolve();
  private readonly adapterConfig: ReporterAdapterConfig;
  private bufferedResults: Array<{ test: TestCase; result: Result }> = [];
  /** Autotests already registered in this reporter run (avoid AlreadyExists on retry PUT). */
  private readonly registeredExternalIds = new Set<string>();

  constructor(options: ReporterOptions) {
    this.options = { suiteTitle: true, detail: true, ...options };
    const config = new ConfigComposer().compose(options.tmsOptions) as ReporterAdapterConfig;
    this.adapterConfig = config;
    this.strategy = StrategyFactory.create(config);
    this.additions = new Additions(config);
    logger.debug("[playwright] reporter init", { importRealtime: Boolean(config.importRealtime) });
  }

  onBegin(config: FullConfig, suite: Suite): void {
    this.config = config;
    this.suite = suite;
    this.setupPromise = this.strategy.setup();
  }

  onTestBegin(test: TestCase): void {
    this.testCache.push(test);
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    const currentResult: Result = {
      status: result.status,
      attachments: this._processAttachmentsWithExtensions(result),
      duration: result.duration,
      errors: result.errors,
      error: result.error,
      retry: result.retry,
      steps: result.steps,
    };
    if (this.adapterConfig.importRealtime) {
      logger.debug("[playwright] onTestEnd realtime", {
        title: test.title,
        status: result.status,
        retry: result.retry,
      });
      this.loadTestPromises.push(this.runLoadTest(test, currentResult));
      return;
    }
    this.bufferedResults.push({ test, result: currentResult });
  }

  // fix issues with trace and video files on playwright
  private _processAttachmentsWithExtensions(result: TestResult): ResultAttachment[] {
    return result.attachments.map(processAttachmentExtensions);
  }

  private metadataContext(test: TestCase) {
    const titlePath =
      typeof (test as TestCase & { titlePath?: () => string[] }).titlePath === "function"
        ? (test as TestCase & { titlePath: () => string[] }).titlePath()
        : [test.title];
    return {
      testId: test.id,
      file: test.location.file,
      titlePath,
      title: test.title,
    };
  }

  onStepBegin(test: TestCase, _result: TestResult, step: TestStep): void {
    if (!this.testCache.includes(test)) {
      return;
    }
    if (step.title.match(stepAttachRegexp)) {
      this.attachmentStepsCache.push(step);
      return;
    }
    if (step.category !== "test.step") {
      return;
    }
    if (step.parent) {
      return;
    }
    if (this.stepsMap.get(step)) {
      return;
    }
    this.stepsMap.set(step, test);
  }

  async onEnd(): Promise<void> {
    try {
      await this.setupPromise.catch((err: any) => {
        logger.error("TMS Playwright setup failed:", err?.body ?? err?.error ?? err);
      });
      if (!this.adapterConfig.importRealtime) {
        logger.debug("[playwright] onEnd batch flush", { count: this.bufferedResults.length });
        await this.flushBufferedByRetryStreams();
      } else {
        logger.debug("[playwright] onEnd await realtime", { pending: this.loadTestPromises.length });
      }
      await Promise.allSettled(this.loadTestPromises);
      await this.addSkippedResults();
    } catch (err: any) {
      logger.error("TMS Playwright onEnd failed:", err?.body ?? err?.error ?? err);
    } finally {
      await this.strategy.teardown().catch((err: any) => {
        logger.error("TMS Playwright teardown failed:", err?.body ?? err?.error ?? err);
      });
    }
  }

  /**
   * Group buffered attempts by Playwright retry index and POST one testResults batch per stream.
   * Same externalId never appears twice in one stream; retries of different tests share a stream.
   */
  private async flushBufferedByRetryStreams(): Promise<void> {
    await this.setupPromise.catch(() => undefined);

    const byRetry = new Map<number, Array<{ test: TestCase; result: Result }>>();
    for (const item of this.bufferedResults) {
      const retry = item.result.retry ?? 0;
      const group = byRetry.get(retry) ?? [];
      group.push(item);
      byRetry.set(retry, group);
    }

    const retries = [...byRetry.keys()].sort((a, b) => a - b);
    const testsToRelease = new Map<string, TestCase>();

    for (const retry of retries) {
      const group = byRetry.get(retry) ?? [];
      const autotestResults: AutotestResult[] = [];

      for (const { test, result } of group) {
        try {
          const prepared = await this.prepareTestResult(test, result);
          if (prepared) {
            autotestResults.push(prepared);
          }
          testsToRelease.set(test.id, test);
        } catch (err: any) {
          logger.log(
            "Error preparing test result. \n",
            test.title,
            err?.body ?? err?.error ?? err,
          );
        }
      }

      if (autotestResults.length === 0) {
        continue;
      }

      logger.debug("[playwright] flush retry stream", {
        retry,
        count: autotestResults.length,
      });
      await this.strategy.loadTestRun(autotestResults).catch((err: any) => {
        logger.log("Error loadTestRun for retry stream. \n", retry, err?.body ?? err?.error ?? err);
      });
    }

    for (const test of testsToRelease.values()) {
      releaseTestMetadata(this.metadataContext(test));
    }
  }

  async addSkippedResults(): Promise<void> {
    const unprocessedCases = this.suite
      .allTests()
      .filter((testCase: any) => !this.testCache.includes(testCase));

    await Promise.all(
      unprocessedCases.map((testCase: any) =>
        this.loadTest(testCase, {
          status: "skipped",
          attachments: [],
          duration: 0,
          errors: [],
          retry: 0,
          steps: [],
        }).catch((err: any) => {
          logger.error(
            "TMS Playwright loadTest (skipped) failed:",
            testCase?.title,
            err?.body ?? err?.error ?? err,
          );
        }),
      ),
    );
  }

  private runLoadTest(test: TestCase, result: Result): Promise<void> {
    return this.setupPromise
      .then(() => this.loadTest(test, result))
      .catch((err) => {
        logger.log("Error processing test result. \n", err?.body ?? err?.error ?? err);
      });
  }

  printsToStdio(): boolean {
    return false;
  }

  private getDictionariesByTest(test: TestCase): string[] {
    const file = test.location?.file;
    if (!file) {
      return [];
    }

    const rootDir = this.config?.rootDir;
    const relative = rootDir ? path.relative(rootDir, file) : file;
    if (!relative || relative.startsWith("..")) {
      return path.basename(file) ? [path.basename(file)] : [];
    }

    return relative.split(/[/\\]/).filter(Boolean);
  }

  private async getAutotestData(
    test: TestCase,
    result: Result
  ) {
    const autotestData: MetadataMessage = {
      externalId: Utils.getHash(test.title),
      displayName: test.title,
      addAttachments: [],
      externalKey: test.title,
    };

    // Declaration-time annotations survive fixture / beforeAll failures (body never runs).
    applyMetadataTo(autotestData, metadataFromAnnotations(test.annotations));

    for (const attachment of result.attachments) {
      if (this.isMetadataAttachment(attachment)) {
        continue;
      }

      if (!attachment.body) {
        if (attachment.path && attachment.name !== "screenshot") {
          let content: Buffer;
          try {
            content = Utils.readBufferSync(attachment.path);
          } catch (err: any) {
            if (err?.code === "ENOENT") {
              continue;
            }
            throw err;
          }
          try {
            const ids: any = await this.additions.addAttachments(content, attachment.name);
            autotestData.addAttachments?.push(...ids);
          } catch (err: any) {
            logger.log("Error uploading file attachment. \n", err?.body ?? err?.error ?? err);
          }
        }
        
        continue;
      }
  
      if (attachment.name.match(stepAttachRegexp)) {
        const step = this.attachmentStepsCache.find((step: TestStep) => step.title === attachment.name);
        try {
          const ids: any[] = await this.additions.addAttachments(
            attachment.body,
            attachment.name.replace(stepAttachRegexp, "")
          );
          const parentStep = resolveAttachmentParentStep(step);
          if (parentStep) {
            this.attachmentsMap.set(ids[0], parentStep);
            continue;
          }
          autotestData.addAttachments?.push(...ids);
        } catch (err: any) {
          logger.log("Error uploading text attachment. \n", err?.body ?? err?.error ?? err);
        }
      }
    }

    this.applyMetadataAttachments(autotestData, result.attachments);

    const stored = resolveTestMetadata(this.metadataContext(test));
    if (stored) {
      applyMetadataTo(autotestData, stored);
      logger.debug("[playwright] metadata from store", {
        title: test.title,
        namespace: autotestData.namespace,
        classname: autotestData.classname,
      });
    }

    return autotestData;
  }

  private isMetadataAttachment(attachment: ResultAttachment): boolean {
    return (
      attachment.contentType === "application/vnd.tms.metadata+json" ||
      attachment.name === "tms-metadata.json"
    );
  }

  /** Playwright copies inline attach to disk — reporter often gets path only, not body. */
  private readAttachmentBuffer(attachment: ResultAttachment): Buffer | undefined {
    if (attachment.body) {
      return attachment.body;
    }
    if (!attachment.path) {
      return undefined;
    }
    try {
      return Utils.readBufferSync(attachment.path);
    } catch (err: any) {
      if (err?.code === "ENOENT") {
        return undefined;
      }
      throw err;
    }
  }

  /** Each testit.*() call may add a separate tms-metadata.json; merge all of them. */
  private applyMetadataAttachments(autotestData: MetadataMessage, attachments: Result["attachments"]): void {
    let merged: MetadataMessage = {};
    for (const attachment of attachments) {
      if (!this.isMetadataAttachment(attachment)) {
        continue;
      }
      const body = this.readAttachmentBuffer(attachment);
      if (!body) {
        continue;
      }
      merged = { ...merged, ...JSON.parse(body.toString()) };
    }

    applyMetadataTo(autotestData, merged);
  }

  /**
   * Build AutotestResult for one attempt. Registers autotest in TMS only once per externalId.
   */
  private async prepareTestResult(test: TestCase, result: Result): Promise<AutotestResult | undefined> {
    logger.debug("[playwright] prepareTestResult", {
      title: test.title,
      status: result.status,
      retry: result.retry,
    });

    const autotestData = await this.getAutotestData(test, result);

    const dictionaries = this.getDictionariesByTest(test);
    // Always `/` so Windows and Linux/macOS produce the same TMS namespace.
    const pathNamespace = dictionaries.slice(0, -1).join("/");
    const pathClassname = dictionaries[dictionaries.length - 1];
    // Prefer testit.namespace / testit.classname from metadata; file path only when missing.
    if (pathNamespace.length > 0 && autotestData.namespace == null) {
      autotestData.namespace = pathNamespace;
    }
    if (pathClassname?.length && autotestData.classname == null) {
      autotestData.classname = pathClassname;
    }

    const externalId = autotestData.externalId!;
    const autotest = Converter.convertTestCaseToAutotestPost(autotestData);
    const rawSteps =
      result.steps?.length
        ? result.steps
        : [...this.stepsMap.keys()].filter((step: TestStep) => this.stepsMap.get(step) === test);
    const tree = Converter.convertPlaywrightStepsTree(rawSteps, this.attachmentsMap);

    autotest.setup = tree.setup;
    autotest.steps = tree.steps;
    autotest.teardown = tree.teardown;

    if (!this.registeredExternalIds.has(externalId)) {
      await this.strategy.loadAutotest(
        autotest,
        Converter.convertStatus(result.status, test.expectedStatus),
      );
      this.registeredExternalIds.add(externalId);
    }

    const autotestResult = Converter.convertAutotestPostToAutotestResult(
      autotestData,
      test,
      result,
    );

    autotestResult.setupResults = tree.setupResults;
    autotestResult.stepResults = tree.stepResults;
    autotestResult.teardownResults = tree.teardownResults;
    
    return autotestResult;
  }

  private async loadTest(test: TestCase, result: Result): Promise<void> {
    logger.debug("[playwright] loadTest", {
      title: test.title,
      status: result.status,
      retry: result.retry,
    });
    try {
      const autotestResult = await this.prepareTestResult(test, result);
      if (autotestResult) {
        await this.strategy.loadTestRun([autotestResult]);
      }
    } finally {
      releaseTestMetadata(this.metadataContext(test));
    }
  }
}

export default TmsReporter;

export * from "./labels";
