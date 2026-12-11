# Playwright: declaration-time metadata (fixture / pre-body failures)

## Problem

Autotest identity (`externalId`, `namespace`, `classname`, `workItemIds`, …) was typically set via `testit.*()` **inside** the test body. Those calls attach `application/vnd.tms.metadata+json`.

If Playwright fails **before** the body (built-in fixtures, custom fixture before `await use()`, worker-scoped `beforeAll`, …), `testit.*` never runs. The reporter then sends:

- `externalId = hash(test.title)`
- `displayName = test.title`
- `namespace` / `classname` from file/`describe` path

That does not match an autotest already created with explicit metadata → duplicates and a broken namespace → classname tree in Test IT.

## Fix

1. **`testit.annotations({ ... })`** builds Playwright `TestAnnotation[]` (`type: testit.*`, `description: value`).
2. Users put them on the test options: `test(title, { annotation: testit.annotations({...}) }, body)`.
3. Reporter reads `test.annotations` in `getAutotestData` **before** attachments/store and applies them via `metadataFromAnnotations` + `applyMetadataTo`.
4. Runtime body metadata still overrides declaration when both exist.

Declaration metadata is available on `TestCase` without executing the body (same idea as Allure metadata on the test declaration).

## Recommended markup

Move **identity** fields to declaration annotations. Keep result-only APIs (`addMessage`, `addLinks`, `addAttachment`, `step`) in the body.

```js
test('Мой тест', {
  annotation: testit.annotations({
    externalId: 'stable_id',
    namespace: 'Suite',
    classname: 'Module',
    workItemIds: ['12345'],
  }),
}, async ({ prepared }) => { /* ... */ });
```

## Merge order

1. Defaults (`hash(title)`, title as displayName/externalKey)
2. Declaration annotations
3. Runtime `tms-metadata.json` attachments + in-process metadata store

## Tests

- `src/annotations.test.ts` — build/parse annotations, round-trip, priority with empty runtime
- `src/metadata-store.test.ts` — store keys, merge, release, `applyMetadataTo`
