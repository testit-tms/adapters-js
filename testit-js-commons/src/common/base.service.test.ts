import { BaseService } from "./base.service";
import { AdapterConfig } from "./types";

const innerCallApi = jest.fn();

jest.mock("../adapters-api/dist/index", () => ({
  ApiClient: {
    instance: {
      basePath: "",
      authentications: { PrivateToken: { apiKeyPrefix: "", apiKey: "" } },
      callApi: (...args: unknown[]) => innerCallApi(...args),
    },
  },
}), { virtual: true });

function makeConfig(): AdapterConfig {
  return {
    url: "http://localhost:8080",
    privateToken: "token",
    projectId: "11111111-1111-1111-1111-111111111111",
    configurationId: "22222222-2222-2222-2222-222222222222",
    testRunId: "33333333-3333-3333-3333-333333333333",
  };
}

describe("TMS callApi retry", () => {
  beforeAll(() => {
    new BaseService(makeConfig());
  });

  beforeEach(() => {
    innerCallApi.mockReset();
  });

  it("retries JSON calls on ECONNRESET", async () => {
    const err = Object.assign(new Error("socket hang up"), { code: "ECONNRESET" });
    innerCallApi.mockRejectedValueOnce(err).mockResolvedValueOnce({ ok: true });

    const AdaptersApi = require("../adapters-api/dist/index");
    const result = await AdaptersApi.ApiClient.instance.callApi("/adapters/autoTests", "POST");

    expect(result).toEqual({ ok: true });
    expect(innerCallApi).toHaveBeenCalledTimes(2);
  });

  it("does not retry multipart uploads with the same stream", async () => {
    const err = Object.assign(new Error("socket hang up"), { code: "ECONNRESET" });
    innerCallApi.mockRejectedValue(err);

    const AdaptersApi = require("../adapters-api/dist/index");
    await expect(
      AdaptersApi.ApiClient.instance.callApi(
        "/adapters/attachments",
        "POST",
        {},
        {},
        {},
        { file: {} },
        null,
        ["PrivateToken"],
        ["multipart/form-data"],
      ),
    ).rejects.toMatchObject({ code: "ECONNRESET" });

    expect(innerCallApi).toHaveBeenCalledTimes(1);
  });
});
