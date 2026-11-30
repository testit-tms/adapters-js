export type SyncStorageVersionConstraint = {
  major: number;
  minor: number;
  patch: number;
  /** Empty = numeric-only channel. */
  tmsChannel: string;
  raw: string;
};

// Numbered groups: tsconfig target is es2016 (no named capturing groups).
const TAG = /^v?(\d+)\.(\d+)\.(\d+)(?:-tms-([\d.]+))?$/;

export function parseVersionConstraint(tag: string): SyncStorageVersionConstraint {
  const trimmed = String(tag ?? "").trim();
  if (!trimmed) {
    throw new Error("Sync Storage version is empty");
  }
  const match = TAG.exec(trimmed);
  if (!match) {
    throw new Error(`Unsupported Sync Storage version: ${trimmed}`);
  }
  const raw = trimmed.startsWith("v") ? trimmed : `v${trimmed}`;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    tmsChannel: match[4] ?? "",
    raw,
  };
}

export function normalizedTag(v: SyncStorageVersionConstraint): string {
  const base = `v${v.major}.${v.minor}.${v.patch}`;
  return v.tmsChannel ? `${base}-tms-${v.tmsChannel}` : base;
}

export function matchesChannel(
  a: SyncStorageVersionConstraint,
  b: SyncStorageVersionConstraint
): boolean {
  return a.tmsChannel === b.tmsChannel;
}

export function sameMinorLine(
  a: SyncStorageVersionConstraint,
  b: SyncStorageVersionConstraint
): boolean {
  return a.major === b.major && a.minor === b.minor;
}

export function compareSemver(
  a: SyncStorageVersionConstraint,
  b: SyncStorageVersionConstraint
): number {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  return a.patch - b.patch;
}
