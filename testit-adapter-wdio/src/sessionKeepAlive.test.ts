import * as assert from "assert";
import { startDriverKeepAlive } from "./sessionKeepAlive";
import type { DriverLike } from "./types";

async function run(): Promise<void> {
  let pings = 0;
  const driver: DriverLike = {
    getUrl: async () => {
      pings += 1;
      return "https://example.test";
    },
  };

  const stop = startDriverKeepAlive(driver, 20);
  await new Promise((resolve) => setTimeout(resolve, 120));
  stop();
  const afterStop = pings;
  await new Promise((resolve) => setTimeout(resolve, 50));

  assert.ok(afterStop >= 2, `expected keep-alive pings, got ${afterStop}`);
  assert.strictEqual(pings, afterStop);

  const noop = startDriverKeepAlive({}, 20);
  noop();
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
