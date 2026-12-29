import { ConfigComposer } from "./config.helper";
import { Utils } from "../../common/utils/utils";

describe("ConfigComposer sync-storage defaults", () => {
  const env = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...env };
    delete process.env.TMS_SYNC_STORAGE_ENABLED;
    delete process.env.TMS_SYNC_STORAGE_PORT;
    delete process.env.TMS_IMPORT_REALTIME;
    delete process.env.TMS_CONFIG_FILE;
  });

  afterAll(() => {
    process.env = env;
  });

  it("should enable sync-storage by default", () => {
    const config = new ConfigComposer().merge(undefined, {
      url: "http://localhost:8080",
      privateToken: "token",
      projectId: "11111111-1111-1111-1111-111111111111",
      configurationId: "22222222-2222-2222-2222-222222222222",
      testRunId: "33333333-3333-3333-3333-333333333333",
    });

    expect(config.syncStorageEnabled).toBe(true);
    expect(config.syncStoragePort).toBe("49152");
    expect(config.importRealtime).toBe(false);
  });

  it("should allow disabling sync-storage via env", () => {
    const config = new ConfigComposer().merge(
      {
        TMS_SYNC_STORAGE_ENABLED: "false",
        TMS_SYNC_STORAGE_PORT: "59999",
      },
      {
        url: "http://localhost:8080",
        privateToken: "token",
        projectId: "11111111-1111-1111-1111-111111111111",
        configurationId: "22222222-2222-2222-2222-222222222222",
        testRunId: "33333333-3333-3333-3333-333333333333",
      }
    );

    expect(config.syncStorageEnabled).toBe(false);
    expect(config.syncStoragePort).toBe("59999");
  });

  it("should keep importRealtime false by default", () => {
    const config = new ConfigComposer().merge(undefined, {
      url: "http://localhost:8080",
      privateToken: "token",
      projectId: "11111111-1111-1111-1111-111111111111",
      configurationId: "22222222-2222-2222-2222-222222222222",
      testRunId: "33333333-3333-3333-3333-333333333333",
    });

    expect(config.importRealtime).toBe(false);
  });

  it("should allow enabling importRealtime via env", () => {
    const config = new ConfigComposer().merge(
      {
        TMS_IMPORT_REALTIME: "true",
      },
      {
        url: "http://localhost:8080",
        privateToken: "token",
        projectId: "11111111-1111-1111-1111-111111111111",
        configurationId: "22222222-2222-2222-2222-222222222222",
        testRunId: "33333333-3333-3333-3333-333333333333",
      }
    );

    expect(config.importRealtime).toBe(true);
  });

  it("should remove trailing slashes from URLs in env and file configs", () => {
    const composer = new ConfigComposer();
    const base = {
      url: "http://localhost:8080///",
      privateToken: "token",
      projectId: "11111111-1111-1111-1111-111111111111",
      configurationId: "22222222-2222-2222-2222-222222222222",
      testRunId: "33333333-3333-3333-3333-333333333333",
    };

    expect(composer.merge({ TMS_URL: "http://localhost:8080/" }, base).url).toBe("http://localhost:8080");
    expect(composer.mergeAll({ ...base, url: "http://localhost:8080///" }).url).toBe("http://localhost:8080");
  });

  it("should fail with the config filename and JSON parse error", () => {
    process.env.TMS_CONFIG_FILE = "invalid-config.json";
    const readFile = jest.spyOn(Utils, "readFile").mockReturnValue('{"url":,}');
    const consoleError = jest.spyOn(console, "error").mockImplementation();

    expect(() => new ConfigComposer().compose()).toThrow(
      'Failed to parse configuration file "invalid-config.json":'
    );
    expect(consoleError).toHaveBeenCalledWith(
      expect.any(String),
      expect.stringContaining('Failed to parse configuration file "invalid-config.json":')
    );

    readFile.mockRestore();
    consoleError.mockRestore();
  });
});
