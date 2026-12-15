# Appium companion contract (cross-language)

Same contract as Java/Python/.NET companions. Package: `testit-adapter-wdio`.

## Roles

- Framework adapters (`testit-adapter-mocha`, Jest, …): lifecycle, modes, sync-storage, metadata — when the runner hosts them natively
- `testit-js-commons`: client / strategy / `Additions`
- `testit-adapter-wdio`:
  - **Under WDIO:** TMS lifecycle host (setup / loadAutotest / loadTestRun / teardown) **and** FAIL artifacts. Mocha/Jasmine reporters are NOOP by WDIO design, so lifecycle cannot live in `testit-adapter-mocha`.
  - **Pure Appium / custom client:** FAIL artifacts via `AppiumListener` / `onFail()`; lifecycle stays in the framework adapter

## Toggles

| Option | Default | Description |
|--------|---------|-------------|
| `saveScreenshots` | `true` (service) | PNG on failure |
| `savePageSource` | `true` (service) | page/XML source on failure |
| `saveLogs` | `[]` | log types on failure |
| `includeAppiumSteps` | `false` | enable `beforeCommand` / `afterCommand` / `withCommand` UI steps |
| `attachFn` | — | custom attach; else service `Additions` |
| `tmsOptions` | — | optional partial TMS config override |

## APIs

- WDIO: default export `TestitWdioService` (`before` / `beforeTest` / `afterTest` / `after`)
- Framework steps under WDIO: `step(title, fn)` (mocha `addSteps` is unavailable)
- Shared listener: `listener` / `sharedAppiumListener` for `withCommand`
- Pure client: `AppiumListener` + `onFail()`
- UI steps: `includeAppiumSteps(true)` then `beforeCommand` / `afterCommand` or `withCommand(title, fn)`

Namespace for autotests uses a path **relative to `process.cwd()`** (e.g. `tests`), not an absolute filesystem path.

## Non-goals

- Do not register `testit-adapter-mocha` as `mochaOpts.reporter` under WDIO — it will never run
- Outside WDIO, this package does not replace framework adapters for Jest / Playwright / Cypress / …
