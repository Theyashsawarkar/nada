/**
 * nāda on the laptop, through ekatva: the laptop's music from the phone,
 * and moving a song between the two. ekatva carries it over its encrypted
 * link (same Wi-Fi or from anywhere); nāda never opens a connection itself.
 *
 * Without ekatva (or before you allow nāda in it, or before the laptop
 * lets this phone reach its nāda) the status says why, and nāda works on
 * its own as always.
 */
import { connectEkatva, type EkatvaLink, type Status } from "@ekatva/connect";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { Song } from "./db";
import { log } from "./log";
import { yt } from "../youtube";
import { current, pause, playSongs, seek, usePlayer } from "../player/player";

/** What the laptop's nāda says (nada/bridge.py). */
export type LaptopSong = { title: string; artist: string; album: string; duration: number; uri: string; pos: number; yt?: string };
export type LaptopStatus = {
  state: "play" | "pause" | "stop";
  song: LaptopSong | null;
  elapsed: number;
  volume: number;
  queue: number;
};

const MANIFEST = {
  id: "nada",
  name: "nāda",
  version: "1",
  methods: [{ name: "status", why: "Tell the laptop what the phone is playing", log: false }],
  events: [{ name: "handoff", why: "Carry on with what the laptop was playing" }],
};

let link: EkatvaLink | null = null;
const subs = new Set<() => void>();
let snapshot: { status: Status; why: string | null } = { status: "connecting", why: null };

/** The one link to ekatva, made the first time it's needed. */
export function ekatva(): EkatvaLink {
  if (link) return link;
  link = connectEkatva(MANIFEST);
  snapshot = { status: link.status(), why: link.why() };
  link.onStatus((status, why) => {
    snapshot = { status, why };
    subs.forEach((f) => f());
  });
  // The laptop asks what's playing here.
  link.on("status", () => {
    const s = current();
    return s ? { title: s.title, artist: s.artist_name } : null;
  });
  // The laptop hands its song over: find it and carry on where it was.
  link.onEvent("handoff", (data) => {
    const d = (data ?? {}) as { title?: string; artist?: string; yt?: string; position?: number };
    if (d.title) void playHere({ title: d.title, artist: d.artist ?? "", yt: d.yt }, d.position ?? 0);
  });
  return link;
}

/** Where ekatva stands: "allowed" means the laptop's nāda may be reached. */
export function useEkatva() {
  return useSyncExternalStore(
    (f) => (ekatva(), subs.add(f), () => subs.delete(f)),
    () => snapshot,
  );
}

/** The laptop's nāda right now, asked every 2 s while `on` (a screen shows it). */
export function useLaptop(on: boolean) {
  const { status } = useEkatva();
  const [now, setNow] = useState<LaptopStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!on || status !== "allowed") return;
    let alive = true;
    const ask = async () => {
      try {
        const s = (await ekatva().call("status")) as LaptopStatus;
        if (alive) {
          setNow(s);
          setError(null);
        }
      } catch (e) {
        if (alive) setError((e as Error).message);
      }
    };
    void ask();
    const t = setInterval(ask, 2000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [on, status]);
  return { now, error, setNow };
}

/** A control on the laptop: its new status, or the reason it couldn't. */
export async function laptop(method: string, input?: unknown): Promise<LaptopStatus> {
  return (await ekatva().call(method, input ?? null)) as LaptopStatus;
}

export async function laptopQueue(): Promise<{ current: number | null; songs: LaptopSong[] }> {
  return (await ekatva().call("queue")) as { current: number | null; songs: LaptopSong[] };
}

/** Play a song here from YouTube Music, from `position` seconds: that video
 *  when the laptop knows it, else the best match for its title and artist. */
export async function playHere(s: { title: string; artist: string; yt?: string }, position = 0): Promise<Song | null> {
  try {
    const exact = s.yt ? await yt.song(s.yt).catch(() => null) : null;
    const found = exact ? [] : (await yt.search(`${s.title} ${s.artist}`.trim())).songs;
    const pick =
      exact ?? found.find((x) => x.title.toLowerCase() === s.title.toLowerCase()) ?? found[0] ?? null;
    if (!pick) return null;
    playSongs([pick], 0, "From the laptop");
    if (position > 1) setTimeout(() => seek(position * 1000), 1500);
    return pick;
  } catch (e) {
    log("handoff from the laptop failed", e);
    return null;
  }
}

/** The laptop's song, here: it carries on on the phone, and the laptop pauses. */
export async function takeFromLaptop(): Promise<string> {
  const s = await laptop("status");
  if (!s.song) return "The laptop isn't playing anything";
  const got = await playHere(s.song, s.elapsed);
  if (!got) return `Couldn't find “${s.song.title}” here`;
  await laptop("pause").catch(() => undefined);
  return `Playing “${got.title}” here`;
}

/** The phone's song, on the laptop: the laptop fetches that same video
 *  itself (or plays its own copy) from where the phone was, and the phone pauses. */
export async function giveToLaptop(positionMs: number): Promise<string> {
  const s = current();
  if (!s) return "Nothing is playing here";
  await ekatva().emit("handoff", { title: s.title, artist: s.artist_name, yt: s.id, position: positionMs / 1000 });
  pause();
  return `Sent “${s.title}” to the laptop`;
}

export { usePlayer };
