export type SyncStorageVersionConstraint = {
  major: number;
  minor: number;
  patch: number;
  /** Empty = numeric-only channel. */
  tmsChannel: string;
  raw: string;
};

const TAG =
  /^v?(?<major>\d+)\.(?<minor>\d+)\.(?<patch>\d+)(?:-tms-(?<tms>[\d.]+))?$/;

export function parseVersionConstraint(tag: string): SyncStorageVersionConstraint {
  const trimmed = String(tag ?? "").trim();
  if (!trimmed) {
    throw new Error("Sync Storage version is empty");
  }
  const match = TAG.exec(trimmed);
  if (!match?.groups) {
    throw new Error(`Unsupported Sync Storage version: ${trimmed}`);
  }
  const raw = trimmed.startsWith("v") ? trimmed : `v${trimmed}`;
  return {
    major: Number(match.groups.major),
    minor: Number(match.groups.minor),
    patch: Number(match.groups.patch),
    tmsChannel: match.groups.tms ?? "",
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
