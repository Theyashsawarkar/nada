import { getDb, now } from "./store";
import { yt } from "../youtube";
import { Offline } from "../youtube/source";

export type Got = { text: string | null; source: string; state: "loading" | "ok" | "none" | "offline" };

/** A song's lyrics. Kept once fetched, so they show offline next time; a
 *  failed request is never remembered as "no lyrics". */
export async function lyricsFor(id: string): Promise<Got> {
  const db = getDb();
  const kept = db.getFirstSync<{ plain: string | null; source: string }>("SELECT plain, source FROM lyrics WHERE song_id = ?", id);
  if (kept) return { text: kept.plain, source: kept.source, state: kept.plain ? "ok" : "none" };
  try {
    const l = await yt.lyrics(id);
    db.runSync("INSERT OR REPLACE INTO lyrics(song_id, synced, plain, source, fetched_at) VALUES (?, ?, ?, ?, ?)",
      id, l?.synced ?? null, l?.plain ?? null, l?.source ?? "YouTube Music", now());
    return { text: l?.plain ?? null, source: l?.source ?? "", state: l?.plain ? "ok" : "none" };
  } catch (e) {
    return { text: null, source: "", state: e instanceof Offline ? "offline" : "none" };
  }
}
