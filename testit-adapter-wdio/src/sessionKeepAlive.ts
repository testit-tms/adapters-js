import type { DriverLike } from "./types";

/** Appium default newCommandTimeout is 60s; ping well before that. */
export const DRIVER_KEEP_ALIVE_MS = 20_000;

/**
 * Keep the Appium/WDIO session alive while afterTest blocks on TMS I/O.
 * @returns stop function
 */
export function startDriverKeepAlive(
  driver: DriverLike | undefined,
  intervalMs = DRIVER_KEEP_ALIVE_MS
): () => void {
  const ping = driver?.getUrl ?? driver?.getPageSource;
  if (!driver || typeof ping !== "function") {
    return () => undefined;
  }

  const timer = setInterval(() => {
    void Promise.resolve(ping.call(driver)).catch(() => undefined);
  }, intervalMs);
  timer.unref?.();
  return () => clearInterval(timer);
}
