import * as assert from "assert";
import { AppiumListener } from "./listener";

async function run(): Promise<void> {
  const disabled = new AppiumListener();
  await disabled.withCommand("ignored", async () => "ok");
  assert.deepStrictEqual(disabled.snapshotSteps(), { steps: [], stepResults: [] });

  const listener = new AppiumListener().includeAppiumSteps(true);
  await listener.withCommand("openPage", async () => undefined);
  try {
    await listener.withCommand("Search element by xpath", async () => {
      throw new Error("boom");
    });
  } catch {
    // expected
  }

  const snap = listener.snapshotSteps();
  assert.strictEqual(snap.steps.length, 2);
  assert.strictEqual(snap.steps[0].title, "openPage");
  assert.strictEqual(snap.steps[1].title, "Search element by xpath");
  assert.strictEqual(snap.stepResults[0].outcome, "Passed");
  assert.strictEqual(snap.stepResults[1].outcome, "Failed");

  listener.resetSteps();
  assert.deepStrictEqual(listener.snapshotSteps(), { steps: [], stepResults: [] });
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
