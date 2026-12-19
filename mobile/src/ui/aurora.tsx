// The colour pools that used to glow behind every screen. True dark has a
// pure black page and no glows, so this draws nothing; kept so screens that
// still mention it don't need to change.
export type Pool = { x: number; y: number; r: number; color: string; opacity?: number };
export const POOLS: Record<string, Pool[]> = { home: [], search: [], library: [], insights: [] };
export function Aurora(_: { pools: Pool[] }) {
  return null;
}
