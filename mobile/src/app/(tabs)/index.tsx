/**
 * Home, true dark: what plays now as a big art card, mood chips that change
 * the quick picks, quick picks three rows a page, the mixes as fanned decks,
 * your week, the laptop through ekatva, and what is kept on the phone.
 */
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, ToastAndroid, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { saveSong, type Song } from "../../core/db";
import { buildHome, partOfDay, type Section } from "../../core/feed";
import { dayStart, week, type Week } from "../../core/insights";
import { takeFromLaptop, useEkatva, useLaptop } from "../../core/laptop";
import { getDb, now } from "../../core/store";
import { useDownloads } from "../../player/downloads";
import { current, playSongs, toggle, usePlayer } from "../../player/player";
import { Icon } from "../../ui/icons";
import { songMenu } from "../../ui/menu";
import { MOODS } from "../../ui/moods";
import { Bars, Cover, Wave, s } from "../../ui/parts";
import { Text } from "../../ui/text";
import { BOTTOM, c, f, themed } from "../../ui/theme";
import { yt } from "../../youtube";
import { Offline } from "../../youtube/source";

function greeting(t: number): string {
  const h = new Date(t * 1000).getHours();
  return h < 5 ? "Still up?" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** Twelve songs to tap straight into: what you play most and lately, else what you looked at last. */
function quickPicks(): Song[] {
  const db = getDb();
  const picks = db.getAllSync<Song>(
    `SELECT s.* FROM song s LEFT JOIN taste_song t ON t.song_id = s.id
     WHERE s.id IN (SELECT song_id FROM play UNION SELECT song_id FROM liked UNION SELECT song_id FROM download WHERE state = 'done')
       AND s.id NOT IN (SELECT id FROM hidden WHERE kind = 'song')
     ORDER BY coalesce(t.score, 0) DESC, t.last_played DESC, s.id LIMIT 12`);
  if (picks.length >= 9) return picks;
  const seen = db.getAllSync<Song>(
    `SELECT s.* FROM search q JOIN song s ON s.id = q.picked_song_id GROUP BY s.id ORDER BY max(q.at) DESC LIMIT 12`);
  const ids = new Set(picks.map((x) => x.id));
  return [...picks, ...seen.filter((x) => !ids.has(x.id))].slice(0, 12);
}

/** A mood's songs, asked of YouTube Music once per app run. */
const moodCache = new Map<string, Song[]>();
async function moodSongs(query: string): Promise<Song[]> {
  const kept = moodCache.get(query);
  if (kept) return kept;
  const r = await yt.search(query);
  const t = now();
  r.songs.forEach((x) => saveSong(getDb(), x, t));
  const songs = r.songs.slice(0, 12);
  moodCache.set(query, songs);
  return songs;
}

function Header({ t }: { t: number }) {
  const plays = getDb().getFirstSync<{ n: number }>("SELECT count(*) AS n FROM play WHERE started_at >= ?", dayStart(t))?.n ?? 0;
  const day = new Date(t * 1000).toLocaleDateString("en", { weekday: "long" });
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.sub, fontFamily: f.medium, fontSize: 12.5 }}>
          {day} {partOfDay(t).name}{plays ? ` · ${plays} ${plays === 1 ? "song" : "songs"} so far` : ""}
        </Text>
        <Text style={{ color: c.text, fontFamily: f.displayBold, fontSize: 29, marginTop: 2 }}>{greeting(t)}</Text>
      </View>
      <Pressable onPress={() => router.navigate("/search")} style={st.round} accessibilityLabel="Search">
        <Icon name="search" size={19} color={c.text} />
      </Pressable>
    </View>
  );
}

function Chips({ mood, setMood }: { mood: string; setMood: (m: string) => void }) {
  const names = ["For you", ...MOODS.map((m) => m.name)];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18, marginTop: 16 }}
      contentContainerStyle={{ gap: 8, paddingHorizontal: 18 }}>
      {names.map((n) => {
        const on = n === mood;
        return (
          <Pressable key={n} onPress={() => setMood(n)} accessibilityState={{ selected: on }}
            style={[st.chip, on && { backgroundColor: c.here, borderColor: c.here }]}>
            <Text style={{ color: on ? c.onHere : c.sub, fontFamily: on ? f.semibold : f.medium, fontSize: 13 }}>{n}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** What plays now: the cover fills the card, the waveform fills as it plays. */
function NowCard() {
  const p = usePlayer();
  const song = current();
  if (!song) return null;
  const prog = p.durationMs ? p.positionMs / p.durationMs : 0;
  return (
    <Pressable onPress={() => router.push("/player")} style={({ pressed }) => [st.now, pressed && { transform: [{ scale: 0.99 }] }]}>
      <Cover song={song} size={1} radius={0} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
      <LinearGradient colors={["rgba(0,0,0,0.05)", "rgba(0,0,0,0.55)", "rgba(0,0,0,0.88)"]} locations={[0, 0.45, 1]} style={{ position: "absolute", inset: 0 }} />
      <View style={{ flex: 1, justifyContent: "flex-end", padding: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Bars on={p.playing} color="#f4f4f2" />
          <Text style={{ color: "#f4f4f2", opacity: 0.85, fontFamily: f.semibold, fontSize: 10.5, letterSpacing: 1.4 }}>
            {p.buffering ? "LOADING" : p.playing ? "NOW PLAYING" : "PAUSED"}{p.source ? ` · ${p.source.toUpperCase()}` : ""}
          </Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 12, marginTop: 6 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={2} style={{ color: "#f4f4f2", fontFamily: f.displayBold, fontSize: 23, lineHeight: 27 }}>{song.title}</Text>
            <Text numberOfLines={1} style={{ color: "#f4f4f2", opacity: 0.75, fontFamily: f.body, fontSize: 13.5, marginTop: 2 }}>{song.artist_name}</Text>
          </View>
          <Pressable onPress={toggle} hitSlop={8} style={st.play} accessibilityLabel={p.playing ? "Pause" : "Play"}>
            <Icon name={p.playing ? "pause" : "play"} size={22} color="#0b0b0c" />
          </Pressable>
        </View>
        <View style={{ marginTop: 12 }}>
          <Wave id={song.id} bars={44} progress={prog} height={26} lit="#f4f4f2" dim="rgba(255,255,255,0.22)" />
        </View>
      </View>
    </Pressable>
  );
}

/** Nothing has played yet: how Home fills up. */
function StartCard() {
  return (
    <Pressable onPress={() => router.navigate("/search")} style={[st.card, { padding: 20, marginTop: 18 }]}>
      <Text style={{ color: c.text, fontFamily: f.displayBold, fontSize: 23 }}>Start your sound</Text>
      <Text style={{ color: c.sub, fontFamily: f.body, fontSize: 13.5, lineHeight: 20, marginTop: 6 }}>
        Play a song you love. nāda learns from what you finish, replay and skip, and makes Home from that, on this phone.
      </Text>
      <View style={[st.field, { marginTop: 16 }]}>
        <Icon name="search" size={17} color={c.muted} />
        <Text style={{ color: c.muted, fontFamily: f.body, fontSize: 14 }}>Search songs, artists…</Text>
      </View>
    </Pressable>
  );
}

/** Quick picks, three rows a page; pages slide sideways. */
function QuickPicks({ songs, source }: { songs: Song[]; source: string }) {
  const p = usePlayer();
  const { width } = useWindowDimensions();
  const page = Math.round((width - 36) * 0.88);
  const pages: Song[][] = [];
  for (let i = 0; i < songs.length; i += 3) pages.push(songs.slice(i, i + 3));
  const playing = current()?.id;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} decelerationRate="fast" snapToInterval={page + 12}
      style={{ marginHorizontal: -18 }} contentContainerStyle={{ gap: 12, paddingHorizontal: 18 }}>
      {pages.map((pg, pi) => (
        <View key={pi} style={{ width: page, gap: 6 }}>
          {pg.map((song, j) => {
            const i = pi * 3 + j;
            const on = playing === song.id;
            return (
              <Pressable key={song.id} onPress={() => playSongs(songs, i, source)} onLongPress={() => songMenu(song)}
                style={({ pressed }) => [st.pick, on && { borderColor: c.line2, backgroundColor: c.s3 }, pressed && { opacity: 0.6 }]}>
                <Cover song={song} size={48} radius={12} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={{ color: c.text, fontFamily: on ? f.bold : f.semibold, fontSize: 14 }}>{song.title}</Text>
                  <Text numberOfLines={1} style={{ color: c.muted, fontFamily: f.body, fontSize: 12.5, marginTop: 1 }}>{song.artist_name}</Text>
                </View>
                {on ? <Bars on={p.playing} /> : null}
              </Pressable>
            );
          })}
        </View>
      ))}
    </ScrollView>
  );
}

/** A mix as a deck of its covers, fanned; they spread while you touch it. */
function Deck({ sec }: { sec: Section }) {
  const covers = sec.songs.slice(0, 3);
  const [held, setHeld] = useState(false);
  const spread = held ? 1.6 : 1;
  return (
    <Pressable onPress={() => playSongs(sec.songs, 0, sec.title)} onPressIn={() => setHeld(true)} onPressOut={() => setHeld(false)}
      style={{ width: 150 }} accessibilityLabel={`Play ${sec.title}`}>
      <View style={{ width: 150, height: 150 }}>
        {[...covers].reverse().map((song, k) => {
          const i = covers.length - 1 - k;   // 0 is on top
          return (
            <View key={song.id} style={{ position: "absolute", left: 14 + i * 9 * spread, top: 10 + i * 3,
              transform: [{ rotate: `${(i === 0 ? -2 : i * 6) * spread}deg` }], shadowColor: "#000", shadowOpacity: 0.45, shadowRadius: 10, elevation: 6 - i }}>
              <Cover song={song} size={112} radius={18} />
            </View>
          );
        })}
      </View>
      <Text numberOfLines={1} style={{ color: c.text, fontFamily: f.semibold, fontSize: 14, marginTop: 4 }}>{sec.title}</Text>
      <Text numberOfLines={1} style={{ color: c.muted, fontFamily: f.body, fontSize: 12, marginTop: 1 }}>
        {sec.songs.length} songs · {sec.why.split(" · ")[0]}
      </Text>
    </Pressable>
  );
}

function Heading({ children, right }: { children: string; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginTop: 26, marginBottom: 12 }}>
      <Text style={{ color: c.text, fontFamily: f.display, fontSize: 19 }}>{children}</Text>
      {right}
    </View>
  );
}

/** Your week: minutes a day for seven days, today brightest. */
function WeekCard({ w }: { w: Week }) {
  const max = Math.max(1, ...w.daily);
  const days = Array.from({ length: 7 }, (_, i) => new Date(Date.now() - (6 - i) * 86400000).toLocaleDateString("en", { weekday: "narrow" }));
  const total = w.minutes >= 60 ? `${Math.floor(w.minutes / 60)}h ${w.minutes % 60}m` : `${w.minutes}m`;
  return (
    <Pressable onPress={() => router.navigate("/insights")} style={[st.card, { padding: 16 }]}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
        <Text style={{ color: c.text, fontFamily: f.displayBold, fontSize: 22 }}>{total}</Text>
        {w.change !== null ? (
          <Text style={{ color: c.sub, fontFamily: f.medium, fontSize: 12 }}>
            {w.change >= 0 ? "↑" : "↓"} {Math.abs(Math.round(w.change * 100))}% on last week
          </Text>
        ) : <Text style={{ color: c.muted, fontFamily: f.body, fontSize: 12 }}>this week</Text>}
      </View>
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, height: 74, marginTop: 12 }}>
        {w.daily.map((m, i) => (
          <View key={i} style={{ flex: 1, alignItems: "center", gap: 6 }}>
            <View style={{ width: "100%", height: Math.max(4, (m / max) * 52), borderRadius: 6, backgroundColor: i === 6 ? c.here : c.s4 }} />
            <Text style={{ color: i === 6 ? c.text : c.muted, fontFamily: i === 6 ? f.semibold : f.body, fontSize: 11 }}>{days[i]}</Text>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

/** The laptop's nāda, through ekatva: what it plays, and Play here; nothing at all without ekatva. */
function LaptopCard() {
  const { status } = useEkatva();
  const { now } = useLaptop(status === "allowed");
  const [busy, setBusy] = useState(false);
  if (status === "not-installed") return null;
  const line =
    status !== "allowed"
      ? "Tap to connect through ekatva"
      : now?.song
        ? `${now.song.title} · ${now.song.artist}`
        : now
          ? "Nothing playing there"
          : "Asking the laptop…";
  const canTake = status === "allowed" && !!now?.song;
  return (
    <Pressable onPress={() => router.push("/laptop")} style={[st.card, { marginTop: 12, flexDirection: "row", alignItems: "center", gap: 12, padding: 14 }]}>
      <View style={[st.icon, { backgroundColor: c.s3 }]}><Icon name="laptop" size={20} color={status === "allowed" ? c.green : c.muted} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: c.muted, fontFamily: f.medium, fontSize: 12 }}>
          {status === "allowed" && now?.song ? (now.state === "play" ? "Playing on the laptop" : "Paused on the laptop") : "On the laptop"}
        </Text>
        <Text numberOfLines={1} style={{ color: c.text, fontFamily: f.semibold, fontSize: 14 }}>{line}</Text>
      </View>
      {canTake ? (
        <Pressable disabled={busy} onPress={async () => {
          setBusy(true);
          try { ToastAndroid.show(await takeFromLaptop(), ToastAndroid.SHORT); } catch (e) { ToastAndroid.show((e as Error).message, ToastAndroid.SHORT); }
          setBusy(false);
        }} style={st.smallPill}>
          {busy ? <ActivityIndicator size="small" color={c.onHere} /> : <Text style={{ color: c.onHere, fontFamily: f.semibold, fontSize: 12.5 }}>Play here</Text>}
        </Pressable>
      ) : (
        <View style={{ transform: [{ rotate: "-90deg" }] }}><Icon name="chevron" size={18} color={c.muted} /></View>
      )}
    </Pressable>
  );
}

/** Songs kept on the phone: these play with no signal. */
function Kept({ songs }: { songs: Song[] }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18 }} contentContainerStyle={{ gap: 12, paddingHorizontal: 18 }}>
      {songs.map((song, i) => (
        <Pressable key={song.id} onPress={() => playSongs(songs, i, "Kept on this phone")} onLongPress={() => songMenu(song)} style={{ width: 108 }}>
          <Cover song={song} size={108} radius={18} />
          <Text numberOfLines={1} style={{ color: c.text, fontFamily: f.semibold, fontSize: 12.5, marginTop: 7 }}>{song.title}</Text>
          <Text numberOfLines={1} style={{ color: c.muted, fontFamily: f.body, fontSize: 11.5 }}>{song.artist_name}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export default function Home() {
  const insets = useSafeAreaInsets();
  const dl = useDownloads();
  const p = usePlayer();
  const [sections, setSections] = useState<Section[]>([]);
  const [picks, setPicks] = useState<Song[]>([]);
  const [w, setW] = useState<Week | null>(null);
  const [kept, setKept] = useState<Song[]>([]);
  const [mood, setMood] = useState("For you");
  const [moodState, setMoodState] = useState<{ songs: Song[]; state: "loading" | "ok" | "offline" | "error" }>({ songs: [], state: "ok" });

  useFocusEffect(useCallback(() => {
    const db = getDb();
    setSections(buildHome(db, now()));
    setPicks(quickPicks());
    setW(week(db, now()));
  }, [p.index]));
  useEffect(() => {
    setKept(getDb().getAllSync<Song>("SELECT s.* FROM download d JOIN song s ON s.id = d.song_id WHERE d.state = 'done' ORDER BY d.at DESC, s.id LIMIT 20"));
  }, [dl]);
  useEffect(() => {
    const m = MOODS.find((x) => x.name === mood);
    if (!m) return;
    let live = true;
    setMoodState({ songs: moodCache.get(m.query) ?? [], state: moodCache.has(m.query) ? "ok" : "loading" });
    moodSongs(m.query)
      .then((songs) => live && setMoodState({ songs, state: "ok" }))
      .catch((e) => live && setMoodState({ songs: [], state: e instanceof Offline ? "offline" : "error" }));
    return () => { live = false; };
  }, [mood]);

  const t = now();
  const fresh = !sections.length && !picks.length;
  const forYou = mood === "For you";
  const shown = forYou ? picks : moodState.songs;

  return (
    <View style={s.screen}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 14, paddingHorizontal: 18, paddingBottom: BOTTOM }} showsVerticalScrollIndicator={false}>
        <Header t={t} />
        <Chips mood={mood} setMood={setMood} />
        <NowCard />
        {!current() && fresh && forYou ? <StartCard /> : null}

        {shown.length || !forYou ? (
          <>
            <Heading right={!forYou ? (
              <Pressable hitSlop={10} onPress={() => router.navigate({ pathname: "/search", params: { q: MOODS.find((x) => x.name === mood)!.query } })}>
                <Text style={{ color: c.sub, fontFamily: f.semibold, fontSize: 12.5 }}>More</Text>
              </Pressable>
            ) : undefined}>{forYou ? "Quick picks" : mood}</Heading>
            {!forYou && moodState.state === "loading" ? <ActivityIndicator color={c.here} style={{ marginVertical: 30 }} />
              : !forYou && moodState.state !== "ok" ? (
                <View style={[st.card, { padding: 14, flexDirection: "row", gap: 10, alignItems: "center" }]}>
                  <Icon name={moodState.state === "offline" ? "offline" : "repeat"} size={18} color={moodState.state === "offline" ? c.yellow : c.red} />
                  <Text style={{ flex: 1, color: c.sub, fontFamily: f.body, fontSize: 13 }}>
                    {moodState.state === "offline" ? "No signal. Moods come from YouTube Music; For you works offline." : "YouTube Music didn't answer. Pick the mood again to retry."}
                  </Text>
                </View>
              ) : <QuickPicks songs={shown} source={forYou ? "Quick picks" : mood} />}
          </>
        ) : null}

        {sections.length ? (
          <>
            <Heading>Mixes</Heading>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18 }} contentContainerStyle={{ gap: 16, paddingHorizontal: 18 }}>
              {sections.map((sec) => <Deck key={sec.id} sec={sec} />)}
            </ScrollView>
          </>
        ) : null}

        {w && w.minutes > 0 ? (<><Heading>Your week</Heading><WeekCard w={w} /></>) : null}
        <LaptopCard />
        {kept.length ? (
          <>
            <Heading right={<Text style={{ color: c.green, fontFamily: f.medium, fontSize: 12 }}>plays with no signal</Text>}>Kept on this phone</Heading>
            <Kept songs={kept} />
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const st = themed(() => ({
  round: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: c.s2, borderWidth: 1, borderColor: c.line },
  chip: { height: 36, paddingHorizontal: 15, borderRadius: 18, justifyContent: "center", backgroundColor: c.s1, borderWidth: 1, borderColor: c.line },
  now: { height: 250, borderRadius: 28, overflow: "hidden", marginTop: 16, backgroundColor: c.s2 },
  play: { width: 50, height: 50, borderRadius: 25, backgroundColor: "#f4f4f2", alignItems: "center", justifyContent: "center" },
  card: { backgroundColor: c.s1, borderRadius: 24, borderWidth: 1, borderColor: c.line },
  field: { flexDirection: "row", alignItems: "center", gap: 10, height: 46, borderRadius: 16, paddingHorizontal: 14, backgroundColor: c.s3 },
  pick: { height: 62, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 7, paddingRight: 14, borderRadius: 18,
    backgroundColor: c.s1, borderWidth: 1, borderColor: c.line },
  icon: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  smallPill: { height: 34, minWidth: 84, paddingHorizontal: 14, borderRadius: 17, backgroundColor: c.here, alignItems: "center", justifyContent: "center" },
}));
