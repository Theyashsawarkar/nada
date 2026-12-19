/**
 * Search and sort for a list that is all on the phone (Library's lists):
 * case-insensitive, every word must match the title or the artist, in any
 * order; sorts keep a stable tie-break (the song's id).
 */
import type { Song } from "./db";

export type Sort = "newest" | "oldest" | "az" | "za" | "longest";
export const SORTS: { id: Sort; name: string }[] = [
  { id: "newest", name: "Newest" },
  { id: "oldest", name: "Oldest" },
  { id: "az", name: "A–Z" },
  { id: "za", name: "Z–A" },
  { id: "longest", name: "Longest" },
];

const fold = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();

/** `list` comes newest first; returns the songs matching `q`, in `sort` order. */
export function filterSort<T extends Pick<Song, "id" | "title" | "artist_name" | "duration_ms">>(list: T[], q: string, sort: Sort): T[] {
  const words = fold(q).split(/\s+/).filter(Boolean);
  const rank = new Map(list.map((s, i) => [s.id, i]));
  const hit = words.length ? list.filter((s) => { const hay = fold(`${s.title} ${s.artist_name}`); return words.every((w) => hay.includes(w)); }) : [...list];
  const byId = (a: T, b: T) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const name = (a: T, b: T) => fold(a.title).localeCompare(fold(b.title)) || byId(a, b);
  const cmp: Record<Sort, (a: T, b: T) => number> = {
    newest: (a, b) => rank.get(a.id)! - rank.get(b.id)! || byId(a, b),
    oldest: (a, b) => rank.get(b.id)! - rank.get(a.id)! || byId(a, b),
    az: name,
    za: (a, b) => -name(a, b) || byId(a, b),
    longest: (a, b) => b.duration_ms - a.duration_ms || byId(a, b),
  };
  return hit.sort(cmp[sort]);
}

/** How YouTube results can be ordered: most viewed (the default), YouTube's best match, by name, longest. */
export type ResultSort = "views" | "best" | "az" | "za" | "longest";
export const RESULT_SORTS: { id: ResultSort; name: string }[] = [
  { id: "views", name: "Most viewed" },
  { id: "best", name: "Best match" },
  { id: "az", name: "A–Z" },
  { id: "za", name: "Z–A" },
  { id: "longest", name: "Longest" },
];

/** Search results in `sort` order; ties fall back to YouTube's order, then the id. Nothing is dropped. */
export function sortResults<T extends Pick<Song, "id" | "title" | "duration_ms" | "views" | "rank">>(list: T[], sort: ResultSort): T[] {
  const at = new Map(list.map((s, i) => [s.id, i]));
  const yt = (a: T, b: T) => (a.rank ?? at.get(a.id)!) - (b.rank ?? at.get(b.id)!) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const name = (a: T, b: T) => fold(a.title).localeCompare(fold(b.title));
  const cmp: Record<ResultSort, (a: T, b: T) => number> = {
    views: (a, b) => (b.views ?? 0) - (a.views ?? 0) || yt(a, b),
    best: yt,
    az: (a, b) => name(a, b) || yt(a, b),
    za: (a, b) => -name(a, b) || yt(a, b),
    longest: (a, b) => b.duration_ms - a.duration_ms || yt(a, b),
  };
  return [...list].sort(cmp[sort]);
}
