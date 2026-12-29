import * as dotenv from "dotenv";
import { Utils } from "../../common/utils/utils";
import { AdapterConfig, EnvironmentOptions, AdapterMode, Link } from "../../common/types";
import { IConfigComposer } from "./config.type";
import { parseTestRunLinks, parseTestRunTags } from "./test-run-metadata.util";
import logger from "../../logger";

export const DEFAULT_CONFIG_FILE = "tms.config.json";

export class ConfigComposer implements IConfigComposer {
  public compose(base?: Partial<AdapterConfig>): AdapterConfig {
    const processEnvironment: Partial<EnvironmentOptions> = parseProcessEnvConfig();
    const dotEnvironment: Partial<EnvironmentOptions> | undefined = parseDotEnvConfig();
    const environment: Partial<EnvironmentOptions> = this.mergeEnv(dotEnvironment, processEnvironment);
    const configPath = dotEnvironment?.TMS_CONFIG_FILE ?? processEnvironment.TMS_CONFIG_FILE ?? DEFAULT_CONFIG_FILE;
    const content: string = Utils.readFile(configPath);
    let config: AdapterConfig;

    if (content !== "") {
      let fileConfig: AdapterConfig;
      try {
        fileConfig = JSON.parse(content);
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        const message = `Failed to parse configuration file "${configPath}": ${detail}`;
        logger.error(message);
        throw new Error(message);
      }

      if (fileConfig.privateToken) {
        logger.warn(`
        The configuration file specifies a private token. It is not safe. 
        Use TMS_PRIVATE_TOKEN environment variable`);
      }

      config = this.mergeAll(fileConfig, environment, base);
    } else {
      config = this.merge(environment, base);
    }

    this.validateConfig(config);

    logger.debug("[config] composed", {
      adapterMode: config.adapterMode,
      importRealtime: config.importRealtime,
      syncStorageEnabled: config.syncStorageEnabled,
      hasTestRunId: Boolean(config.testRunId),
      projectId: config.projectId,
      testRunTags: config.testRunTags?.length ?? 0,
      testRunLinks: config.testRunLinks?.length ?? 0,
    });

    return config;
  }

  public mergeAll(file: AdapterConfig, env?: Partial<EnvironmentOptions>, base?: Partial<AdapterConfig>): AdapterConfig {
    return {
      url: normalizeUrl(this.resolveAllProperties(file.url, env?.TMS_URL, base?.url)),
      projectId: this.resolveAllProperties(file.projectId, env?.TMS_PROJECT_ID, base?.projectId),
      testRunId: this.resolveAllProperties(file.testRunId, env?.TMS_TEST_RUN_ID, base?.testRunId),
      testRunName: this.resolveAllProperties(file.testRunName, env?.TMS_TEST_RUN_NAME, base?.testRunName) == "" ? undefined : this.resolveAllProperties(file.testRunName, env?.TMS_TEST_RUN_NAME, base?.testRunName),
      privateToken: this.resolveAllProperties(file.privateToken, env?.TMS_PRIVATE_TOKEN, base?.privateToken),
      adapterMode: base?.adapterMode ?? stringToAdapterMode(env?.TMS_ADAPTER_MODE) ?? file?.adapterMode ?? 0,
      configurationId: this.resolveAllProperties(file.configurationId, env?.TMS_CONFIGURATION_ID, base?.configurationId),
      automaticCreationTestCases: file.automaticCreationTestCases ?? stringToBoolean(env?.TMS_AUTOMATIC_CREATION_TEST_CASES) ?? base?.automaticCreationTestCases ?? false,
      automaticUpdationLinksToTestCases: file.automaticUpdationLinksToTestCases ?? stringToBoolean(env?.TMS_AUTOMATIC_UPDATION_LINKS_TO_TEST_CASES) ?? base?.automaticUpdationLinksToTestCases ?? false,
      certValidation: file.certValidation ?? stringToBoolean(env?.TMS_CERT_VALIDATION) ?? base?.certValidation ?? true,
      syncStorageEnabled: file.syncStorageEnabled ?? stringToBoolean(env?.TMS_SYNC_STORAGE_ENABLED) ?? base?.syncStorageEnabled ?? true,
      syncStoragePort: this.resolveAllProperties(file.syncStoragePort, env?.TMS_SYNC_STORAGE_PORT, base?.syncStoragePort) || "49152",
      importRealtime: file.importRealtime ?? stringToBoolean(env?.TMS_IMPORT_REALTIME) ?? base?.importRealtime ?? false,
      testRunTags: this.resolveTestRunTags(file.testRunTags, env?.TMS_TEST_RUN_TAGS, base?.testRunTags),
      testRunLinks: this.resolveTestRunLinks(file.testRunLinks, env?.TMS_TEST_RUN_LINKS, base?.testRunLinks),
    };
  }

  public merge(env?: Partial<EnvironmentOptions>, base?: Partial<AdapterConfig>): AdapterConfig {
    return {
      url: normalizeUrl(this.resolveProperties(env?.TMS_URL, base?.url)),
      projectId: this.resolveProperties(env?.TMS_PROJECT_ID, base?.projectId),
      testRunId: this.resolveProperties(env?.TMS_TEST_RUN_ID, base?.testRunId),
      testRunName: this.resolveProperties(env?.TMS_TEST_RUN_NAME, base?.testRunName) == "" ? undefined : this.resolveProperties(env?.TMS_TEST_RUN_NAME, base?.testRunName),
      privateToken: this.resolveProperties(env?.TMS_PRIVATE_TOKEN, base?.privateToken),
      adapterMode: base?.adapterMode ?? stringToAdapterMode(env?.TMS_ADAPTER_MODE) ?? 0,
      configurationId: this.resolveProperties(env?.TMS_CONFIGURATION_ID, base?.configurationId),
      automaticCreationTestCases: stringToBoolean(env?.TMS_AUTOMATIC_CREATION_TEST_CASES) ?? base?.automaticCreationTestCases ?? false,
      automaticUpdationLinksToTestCases: stringToBoolean(env?.TMS_AUTOMATIC_UPDATION_LINKS_TO_TEST_CASES) ?? base?.automaticUpdationLinksToTestCases ?? false,
      certValidation: stringToBoolean(env?.TMS_CERT_VALIDATION) ?? base?.certValidation ?? true,
      syncStorageEnabled: stringToBoolean(env?.TMS_SYNC_STORAGE_ENABLED) ?? base?.syncStorageEnabled ?? true,
      syncStoragePort: this.resolveProperties(env?.TMS_SYNC_STORAGE_PORT, base?.syncStoragePort) || "49152",
      importRealtime: stringToBoolean(env?.TMS_IMPORT_REALTIME) ?? base?.importRealtime ?? false,
      testRunTags: this.resolveTestRunTags(undefined, env?.TMS_TEST_RUN_TAGS, base?.testRunTags),
      testRunLinks: this.resolveTestRunLinks(undefined, env?.TMS_TEST_RUN_LINKS, base?.testRunLinks),
    };
  }

  public mergeEnv(dotEnv?: Partial<EnvironmentOptions>, processEnv?: Partial<EnvironmentOptions>): Partial<EnvironmentOptions> {
    return {
      TMS_URL: this.resolveProperties(dotEnv?.TMS_URL, processEnv?.TMS_URL),
      TMS_PROJECT_ID: this.resolveProperties(dotEnv?.TMS_PROJECT_ID, processEnv?.TMS_PROJECT_ID),
      TMS_TEST_RUN_ID: this.resolveProperties(dotEnv?.TMS_TEST_RUN_ID, processEnv?.TMS_TEST_RUN_ID),
      TMS_TEST_RUN_NAME: this.resolveProperties(dotEnv?.TMS_TEST_RUN_NAME, processEnv?.TMS_TEST_RUN_NAME),
      TMS_PRIVATE_TOKEN: this.resolveProperties(dotEnv?.TMS_PRIVATE_TOKEN, processEnv?.TMS_PRIVATE_TOKEN),
      TMS_ADAPTER_MODE: dotEnv?.TMS_ADAPTER_MODE ?? processEnv?.TMS_ADAPTER_MODE,
      TMS_CONFIGURATION_ID: this.resolveProperties(dotEnv?.TMS_CONFIGURATION_ID, processEnv?.TMS_CONFIGURATION_ID),
      TMS_AUTOMATIC_CREATION_TEST_CASES: dotEnv?.TMS_AUTOMATIC_CREATION_TEST_CASES ?? processEnv?.TMS_AUTOMATIC_CREATION_TEST_CASES,
      TMS_AUTOMATIC_UPDATION_LINKS_TO_TEST_CASES: dotEnv?.TMS_AUTOMATIC_UPDATION_LINKS_TO_TEST_CASES ?? processEnv?.TMS_AUTOMATIC_UPDATION_LINKS_TO_TEST_CASES,
      TMS_CERT_VALIDATION: dotEnv?.TMS_CERT_VALIDATION ?? processEnv?.TMS_CERT_VALIDATION,
      TMS_SYNC_STORAGE_ENABLED: dotEnv?.TMS_SYNC_STORAGE_ENABLED ?? processEnv?.TMS_SYNC_STORAGE_ENABLED,
      TMS_SYNC_STORAGE_PORT: this.resolveProperties(dotEnv?.TMS_SYNC_STORAGE_PORT, processEnv?.TMS_SYNC_STORAGE_PORT),
      TMS_IMPORT_REALTIME: dotEnv?.TMS_IMPORT_REALTIME ?? processEnv?.TMS_IMPORT_REALTIME,
      TMS_TEST_RUN_TAGS: this.resolveProperties(dotEnv?.TMS_TEST_RUN_TAGS, processEnv?.TMS_TEST_RUN_TAGS),
      TMS_TEST_RUN_LINKS: this.resolveProperties(dotEnv?.TMS_TEST_RUN_LINKS, processEnv?.TMS_TEST_RUN_LINKS),
    };
  }

  private resolveTestRunTags(
    file?: string[] | string,
    env?: string,
    base?: string[]
  ): string[] | undefined {
    if (base?.length) {
      return base;
    }
    const fromEnv = parseTestRunTags(env);
    if (fromEnv?.length) {
      return fromEnv;
    }
    return parseTestRunTags(file);
  }

  private resolveTestRunLinks(
    file?: Link[] | string,
    env?: string,
    base?: Link[]
  ): Link[] | undefined {
    if (base?.length) {
      return base;
    }
    const fromEnv = parseTestRunLinks(env);
    if (fromEnv?.length) {
      return fromEnv;
    }
    return parseTestRunLinks(file as Link[] | string | undefined);
  }

  private resolveAllProperties(file?: string, env?: string, base?: string): string {
    if (base && base.trim()) {
      return base;
    } else if (env && env.trim()) {
      return env;
    } else if (file && file.trim()) {
      return file;
    } else {
      return "";
    }
  }

  private resolveProperties(env?: string, base?: string): string {
    if (base && base.trim()) {
      return base;
    } else if (env && env.trim()) {
      return env;
    } else {
      return "";
    }
  }

  private validateConfig(config: AdapterConfig) {
    try {
      new URL(config.url);
    } catch (err) {
      logger.error(`Url is invalid`);
    }

    if (!config.privateToken) {
      logger.error(`Private Token is invalid`);
    }

    if (config.projectId.match('^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$') === null) {
      logger.error(`Project ID is invalid`);
    }

    if (config.configurationId.match('^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$') === null) {
      logger.error(`Configuration ID is invalid`);
    }

    if (config.adapterMode == 2) {
      if (config.testRunId.match('^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$') !== null) {
        logger.warn(`Adapter works in mode 2. Config should not contains test run id.`);
        config.testRunId = "";
      }
    } else if (config.adapterMode == 1) {
      if (config.testRunId.match('^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$') === null) {
        logger.error(`Adapter works in mode 1. Config should contains valid test run id.`);
      }
    } else {
      if (config.testRunId.match('^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$') === null) {
        logger.error(`Adapter works in mode 0. Config should contains valid test run id.`);
      }
    }
  }
}

function normalizeUrl(url: string): string {
  return url.replace(/\/+$/, "");
}

function parseDotEnvConfig(): Partial<EnvironmentOptions> | undefined {
  return dotenv.config({ path: ".env" }).parsed;
}

function parseProcessEnvConfig(): Partial<EnvironmentOptions> {
  return {
    TMS_URL: process.env.TMS_URL,
    TMS_PRIVATE_TOKEN: process.env.TMS_PRIVATE_TOKEN,
    TMS_PROJECT_ID: process.env.TMS_PROJECT_ID,
    TMS_CONFIGURATION_ID: process.env.TMS_CONFIGURATION_ID,
    TMS_TEST_RUN_ID: process.env.TMS_TEST_RUN_ID,
    TMS_TEST_RUN_NAME: process.env.TMS_TEST_RUN_NAME,
    TMS_ADAPTER_MODE: process.env.TMS_ADAPTER_MODE,
    TMS_CERT_VALIDATION: process.env.TMS_CERT_VALIDATION,
    TMS_AUTOMATIC_CREATION_TEST_CASES: process.env.TMS_AUTOMATIC_CREATION_TEST_CASES,
    TMS_AUTOMATIC_UPDATION_LINKS_TO_TEST_CASES: process.env.TMS_AUTOMATIC_UPDATION_LINKS_TO_TEST_CASES,
    TMS_CONFIG_FILE: process.env.TMS_CONFIG_FILE,
    TMS_SYNC_STORAGE_ENABLED: process.env.TMS_SYNC_STORAGE_ENABLED,
    TMS_SYNC_STORAGE_PORT: process.env.TMS_SYNC_STORAGE_PORT,
    TMS_IMPORT_REALTIME: process.env.TMS_IMPORT_REALTIME,
    TMS_TEST_RUN_TAGS: process.env.TMS_TEST_RUN_TAGS,
    TMS_TEST_RUN_LINKS: process.env.TMS_TEST_RUN_LINKS,
  };
}

function stringToAdapterMode(str: string | undefined): AdapterMode | undefined {
  switch (str) {
    case "2":
      return 2;
    case "1":
      return 1;
    case "0":
      return 0;
    default:
      return undefined;
  }
}

function stringToBoolean(str: string | undefined): boolean | undefined {
    switch (str?.toLowerCase()) {
    case "true":
      return true;
    case "false":
      return false;
    default:
      return undefined;
  }
}

export { parseTestRunTags, parseTestRunLinks, mergeTagLists, mergeLinkLists } from "./test-run-metadata.util";
