# Appium companion contract (cross-language)

Same contract as Java/Python/.NET companions. Package: `testit-adapter-wdio`.

## Roles

- Framework adapter (`testit-adapter-mocha`, Jest, …): lifecycle, modes, sync-storage, metadata
- `testit-js-commons`: client / strategy / `Additions`
- `testit-adapter-wdio`: FAIL artifacts from Appium / WDIO session

## Toggles

| Option | Default | Description |
|--------|---------|-------------|
| `saveScreenshots` | `true` (service) | PNG on failure |
| `savePageSource` | `true` (service) | page/XML source on failure |
| `saveLogs` | `[]` | log types on failure |
| `includeAppiumSteps` | `false` | enable `beforeCommand` / `afterCommand` / `withCommand` UI steps |
| `attachFn` | — | custom attach; else `context.addAttachments` |

## APIs

- WDIO: default export `TestitWdioService` (`afterTest`)
- Pure client: `AppiumListener` + `onFail()`
- UI steps: `includeAppiumSteps(true)` then `beforeCommand` / `afterCommand` or `withCommand(title, fn)`; collect via `snapshotSteps()` / `resetSteps()`

UI steps are not automatic. Framework steps (Mocha `addSteps`) remain in the framework adapter and can wrap Appium UI steps.

## Non-goals

No `StrategyFactory`, adapter modes, or sync-storage in this package.
