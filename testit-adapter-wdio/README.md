# Test IT TMS adapter for WebdriverIO / Appium

![Test IT](https://raw.githubusercontent.com/testit-tms/adapters-js/main/images/banner.png)

WebdriverIO / Appium adapter for Test IT. Under WDIO, Mocha/Jasmine reporters are
forced to NOOP — **this service owns TMS lifecycle** (setup / results / teardown)
and FAIL session artifacts. Outside WDIO, use `AppiumListener` as a companion next
to your framework adapter.

Cross-language contract: [docs/appium-companion-contract.md](../docs/appium-companion-contract.md).

## Supported runners

| Runner | Support |
|--------|---------|
| WebdriverIO | **Primary.** `services: [['testit-adapter-wdio', options]]` — lifecycle + FAIL artifacts. Do **not** set `mochaOpts.reporter` to `testit-adapter-mocha`. |
| Pure Appium helper (`AppiumListener`) | Same package: manual `onFail` / `withCommand` for custom wiring |
| Jest / Playwright / Cypress / … | Use their Test IT adapters; this package targets WDIO |

## Getting Started

### Installation

```
npm install testit-adapter-wdio
```

### Adapter connection

`wdio.conf.js` — register the service:

```js
exports.config = {
  // ...
  services: [
    [
      "testit-adapter-wdio",
      {
        saveScreenshots: true,
        savePageSource: true,
        saveLogs: ["driver"],
        includeAppiumSteps: true,
      },
    ],
  ],
};
```

Or register the class directly:

```js
const TestitWdioService = require("testit-adapter-wdio");

services: [[TestitWdioService, { saveScreenshots: true, savePageSource: true }]];
```

In specs, use `step` / `listener` from this package (mocha `addSteps` is unavailable under WDIO):

```js
const { step, listener } = require("testit-adapter-wdio");

await step("openPage", async () => {
  await listener.withCommand("openPage", async () => {
    await browser.url("https://testit.software/");
  });
});
```

Metadata can be set on the Mocha context (`this.displayName`, `this.labels`, …) in `beforeEach` / the test.

## Configuration

Settings are applied through `testit-js-commons` (same `tms.config.json` / env).
#### Log level

The adapter includes a custom logger; the default level is `warn`. Set another level at runtime with the `LOG_LEVEL` environment variable: `error`, `warn`, `info`, or `debug`.

| Description                                                                                                                                                                                                                                                                                                                                                                            | File property                     | Environment variable                       |
|----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|-----------------------------------|--------------------------------------------|
| Location of the TMS instance                                                                                                                                                                                                                                                                                                                                                           | url                               | TMS_URL                                    |
| API secret key <br/>[How to getting API secret key?](https://github.com/testit-tms/.github/tree/main/configuration#privatetoken)                                                                                                                                                                                                                                                       | privateToken                      | TMS_PRIVATE_TOKEN                          |
| ID of project in TMS instance <br/>[How to getting project ID?](https://github.com/testit-tms/.github/tree/main/configuration#projectid)                                                                                                                                                                                                                                               | projectId                         | TMS_PROJECT_ID                             |
| ID of configuration in TMS instance <br/>[How to getting configuration ID?](https://github.com/testit-tms/.github/tree/main/configuration#configurationid)                                                                                                                                                                                                                             | configurationId                   | TMS_CONFIGURATION_ID                       |
| ID of the created test run in TMS instance.<br/>It's necessary for **adapterMode** 1                                                                                                                                                                                                                                                                                                | testRunId                         | TMS_TEST_RUN_ID                            |
| Parameter for specifying the name of test run in TMS instance (**It's optional**). <br/>If it is not provided, it is created automatically                                                                                                                                                                                                                                             | testRunName                       | TMS_TEST_RUN_NAME                          |
| Tags of the test run in TMS (**It's optional**). Comma-separated list or JSON array of strings. Applied on create (adapterMode 2) or merged at startup for an existing run. Not the same as autotest tags.                                                                                                                                                                          | testRunTags                       | TMS_TEST_RUN_TAGS                          |
| Links of the test run in TMS (**It's optional**). JSON array of objects with required `url` and optional `title`, `description`, `type`. Applied on create or merged at startup so a CI job URL is visible while the run is In Progress. Link types: `Related`, `BlockedBy`, `Defect`, `Issue`, `Requirement`, `Repository`. | testRunLinks                      | TMS_TEST_RUN_LINKS                         |
| Adapter mode. Default value - 1. The adapter supports following modes:<br>1 - in this mode, the adapter sends all results to the test run without filtering or [with filtering CLI](#run-with-filter)<br/>2 - in this mode, the adapter creates a new test run and sends results to the new test run | adapterMode                       | TMS_ADAPTER_MODE                           |
| Mode of automatic creation test cases (**It's optional**). Default value - false. The adapter supports following modes:<br/>true - in this mode, the adapter will create a test case linked to the created autotest (not to the updated autotest)<br/>false - in this mode, the adapter will not create a test case                                                                    | automaticCreationTestCases        | TMS_AUTOMATIC_CREATION_TEST_CASES          |
| Mode of automatic updation links to test cases (**It's optional**). Default value - false. The adapter supports following modes:<br/>true - in this mode, the adapter will update links to test cases<br/>false - in this mode, the adapter will not update link to test cases                                                                                                         | automaticUpdationLinksToTestCases | TMS_AUTOMATIC_UPDATION_LINKS_TO_TEST_CASES |
| Logger level, default value is `warn`, available values: [`error`, `warn`, `info`, `debug`] | | LOG_LEVEL |

### Companion options

| Option | Default | Description |
|--------|---------|-------------|
| `saveScreenshots` | `true` | Attach PNG screenshot on failure |
| `savePageSource` | `true` | Attach page / XML source on failure |
| `saveLogs` | `[]` | Log types to attach on failure |
| `includeAppiumSteps` | `false` | Enable `beforeCommand` / `afterCommand` / `withCommand` UI steps |
| `attachFn` | — | Custom attach callback |
| `tmsOptions` | — | Optional partial TMS config override |

Namespace is derived as a path **relative to `process.cwd()`** (e.g. `tests`).
When `includeAppiumSteps` is on, the service merges `listener` UI steps under framework `step()`.

### File

1. Adapter configuration file: `tms.config.json`

```json
{
  "url": "URL",
  "privateToken": "USER_PRIVATE_TOKEN",
  "projectId": "PROJECT_ID",
  "configurationId": "CONFIGURATION_ID",
  "testRunId": "TEST_RUN_ID",
  "adapterMode": 0,
  "testRunTags": ["smoke", "nightly"],
  "testRunLinks": [{"url": "https://gitlab.example.com/group/project/-/jobs/12345", "title": "CI Job", "type": "Related"}],
  "automaticCreationTestCases": false,
  "automaticUpdationLinksToTestCases": false
}
```

2. You can set adapter config to environment variables: `.env`.

```dotenv
TMS_PRIVATE_TOKEN=YourPrivateToken
TMS_URL=URL
TMS_PROJECT_ID=YourProjectId;
TMS_CONFIGURATION_ID=YourConfigurationId;
TMS_TEST_RUN_ID=TestRunId;
TMS_TEST_RUN_NAME=TestRunName; # optional
TMS_TEST_RUN_TAGS=smoke,nightly; # optional
TMS_TEST_RUN_LINKS=[{"url":"https://gitlab.example.com/group/project/-/jobs/12345","title":"CI Job","type":"Related"}]; # optional
TMS_ADAPTER_MODE=1; # or 2
TMS_CONFIG_FILE=pathToAnotherConfigFile; #optional
TMS_AUTOMATIC_CREATION_TEST_CASES=false; # or true, optional
TMS_AUTOMATIC_UPDATION_LINKS_TO_TEST_CASES=false; # or true, optional
```

#### Run with filter
To create filter by autotests you can use the Test IT CLI (use adapterMode 1 for run with filter):

```
$ export TMS_TOKEN=<YOUR_TOKEN>
$ testit autotests_filter 
  --url https://tms.testit.software \
  --configuration-id 5236eb3f-7c05-46f9-a609-dc0278896464 \
  --testrun-id 6d4ac4b7-dd67-4805-b879-18da0b89d4a8 \
  --framework <your-framework> \
  --output tmp/filter.txt

$ export TMS_TEST_RUN_ID=6d4ac4b7-dd67-4805-b879-18da0b89d4a8
$ export TMS_ADAPTER_MODE=1

$ npm test
```

## Usage

### WDIO service

The service runs TMS `setup` / `loadAutotest` / `loadTestRun` / `teardown`. On failed
tests it also captures artifacts from `browser` and attaches them via `Additions`
(or `attachFn` / `context.addAttachments`).

### Pure Appium helper

```js
const { AppiumListener } = require("testit-adapter-wdio");

const listener = new AppiumListener()
  .saveScreenshots(true)
  .savePageSource(true)
  .saveLogs("driver")
  .includeAppiumSteps(true)
  .setDriver(driver)
  .setAttachFn((paths) => this.addAttachments(paths));

await listener.withCommand("tap login", async () => {
  // driver interaction
});

const { steps, stepResults } = listener.snapshotSteps();
listener.resetSteps();

await listener.onFail();
```

| Method | Description |
|--------|-------------|
| `beforeCommand(title)` / `afterCommand(passed)` | Manual UI step boundaries |
| `withCommand(title, fn)` | Async helper around a command |
| `snapshotSteps()` / `resetSteps()` | Collect steps for WDIO / custom lifecycle hooks |
| `onFail()` | Attach configured artifacts |

### Appium UI steps

`includeAppiumSteps(true)` only **allows** UI steps. Driver commands are not intercepted
automatically — use `beforeCommand` / `afterCommand` or `withCommand(title, fn)`.
Under WDIO the service merges framework `step()` results with `listener` UI steps on `afterTest`.

### Framework steps (WDIO)

Use `step(title, fn)` from this package. Nest `listener.withCommand` inside `step` for
Appium UI children. Mocha `addSteps` does not run under WDIO.

## Examples

### Simple test

```js
it("appium_example", async () => {
  await browser.url("https://testit.software/");
  const title = await $("//h1");
  await title.waitForDisplayed({ timeout: 20000 });
});
```

# Contributing

You can help to develop the project. Any contributions are **greatly appreciated**.

* If you have suggestions for adding or removing projects, feel free to [open an issue](https://github.com/testit-tms/adapters-js/issues/new) to discuss it, or directly create a pull request after you edit the *README.md* file with necessary changes.
* Please make sure you check your spelling and grammar.
* Create individual PR for each suggestion.
* Please also read through the [Code Of Conduct](https://github.com/testit-tms/adapters-js/blob/master/CODE_OF_CONDUCT.md) before posting your first idea as well.

# License

Distributed under the Apache-2.0 License. See [LICENSE](https://github.com/testit-tms/adapters-js/blob/master/LICENSE.md) for more information.
