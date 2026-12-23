export const DEMO_SNAPSHOT_ISO = "2026-12-23T12:00:00.000Z";

export function getDemoSnapshotIso(): string | null {
  const configured = process.env.FITNESS_DEMO_NOW;
  if (!configured) return null;
  const date = new Date(configured);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
