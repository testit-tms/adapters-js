import { get as httpsGet } from "https";
import {
  compareSemver,
  matchesChannel,
  normalizedTag,
  parseVersionConstraint,
  sameMinorLine,
  SyncStorageVersionConstraint,
} from "./syncstorage.version";
import logger from "../../logger";

const RELEASES_API_URL =
  "https://api.github.com/repos/testit-tms/sync-storage-public/releases?per_page=100";

/**
 * Newest Sync Storage tag on the floor's major.minor + channel.
 * Falls back to the floor tag on API/list failure.
 */
export async function resolveLatest(floorConstraint: string): Promise<string> {
  const floor = parseVersionConstraint(floorConstraint);
  try {
    const tags = await fetchReleaseTags();
    const selected = selectLatest(floor, tags);
    if (selected) {
      const channel = floor.tmsChannel ? `tms-${floor.tmsChannel}` : "numeric";
      logger.info(
        `Sync Storage: resolved ${normalizedTag(floor)} → ${selected} (channel=${channel})`
      );
      return selected;
    }
    logger.warn(
      `Sync Storage: no matching release for ${normalizedTag(floor)}, using floor`
    );
  } catch (err) {
    logger.warn(
      `Sync Storage: failed to resolve latest release for ${normalizedTag(floor)}, using floor: ${err}`
    );
  }
  return normalizedTag(floor);
}

/** Pure selection for unit tests. */
export function selectLatest(
  floor: SyncStorageVersionConstraint,
  tags: string[]
): string | undefined {
  let best: SyncStorageVersionConstraint | undefined;
  for (const tag of tags) {
    let candidate: SyncStorageVersionConstraint;
    try {
      candidate = parseVersionConstraint(tag);
    } catch {
      continue;
    }
    if (!matchesChannel(floor, candidate) || !sameMinorLine(floor, candidate)) {
      continue;
    }
    if (compareSemver(candidate, floor) < 0) {
      continue;
    }
    if (!best || compareSemver(candidate, best) > 0) {
      best = candidate;
    }
  }
  return best ? normalizedTag(best) : undefined;
}

function fetchReleaseTags(): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const headers: Record<string, string> = {
      Accept: "application/vnd.github+json",
      "User-Agent": "testit-js-commons",
    };
    const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    httpsGet(RELEASES_API_URL, { headers }, (res) => {
      let body = "";
      res.on("data", (chunk) => {
        body += chunk;
      });
      res.on("end", () => {
        if (res.statusCode && res.statusCode >= 400) {
          reject(new Error(`GitHub releases API HTTP ${res.statusCode}`));
          return;
        }
        try {
          const payload = JSON.parse(body) as Array<{
            tag_name?: string;
            draft?: boolean;
            prerelease?: boolean;
          }>;
          if (!Array.isArray(payload)) {
            resolve([]);
            return;
          }
          resolve(
            payload
              .filter((n) => !n.draft && !n.prerelease && n.tag_name)
              .map((n) => n.tag_name as string)
          );
        } catch (err) {
          reject(err);
        }
      });
    }).on("error", reject);
  });
}
