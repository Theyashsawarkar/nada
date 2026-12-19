import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Keyboard, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { RESULT_SORTS, sortResults, type ResultSort } from "../../core/listing";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { saveSong, searchLocal, type Song } from "../../core/db";
import { getDb, now } from "../../core/store";
import { current, playNext, playSongs, usePlayer } from "../../player/player";
import { Aurora, POOLS } from "../../ui/aurora";
import { Icon } from "../../ui/icons";
import { songMenu } from "../../ui/menu";
import { MOODS } from "../../ui/moods";
import { Bars, Cover, SongRow, s } from "../../ui/parts";
import { Text } from "../../ui/text";
import { BOTTOM, c, clock, f, themed } from "../../ui/theme";
import { yt } from "../../youtube";
import { Offline } from "../../youtube/source";

/** "35M views". */
function views(n?: number): string {
  if (!n) return "";
  const [v, u] = n >= 1e9 ? [n / 1e9, "B"] : n >= 1e6 ? [n / 1e6, "M"] : n >= 1e3 ? [n / 1e3, "K"] : [n, ""];
  return `${v >= 100 || !u ? Math.round(v) : v.toFixed(1).replace(/\.0$/, "")}${u} views`;
}

function Label({ children, right }: { children: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 24, marginBottom: 10 }}>
      <Text style={{ color: c.muted, fontFamily: f.semibold, fontSize: 11, letterSpacing: 1.4 }}>{children}</Text>
      {right}
    </View>
  );
}

/** Grey shapes where results will be, while YouTube Music answers. */
function Skeleton() {
  return (
    <View style={{ gap: 14, marginTop: 4 }}>
      <View style={{ height: 116, borderRadius: 24, backgroundColor: c.s1 }} />
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={{ flexDirection: "row", gap: 12, alignItems: "center", opacity: 1 - i * 0.2 }}>
          <View style={{ width: 50, height: 50, borderRadius: 12, backgroundColor: c.s2 }} />
          <View style={{ flex: 1, gap: 7 }}>
            <View style={{ height: 12, width: "70%", borderRadius: 6, backgroundColor: c.s2 }} />
            <View style={{ height: 10, width: "45%", borderRadius: 5, backgroundColor: c.s1 }} />
          </View>
        </View>
      ))}
    </View>
  );
}

function TopResult({ song, onPlay }: { song: Song; onPlay: () => void }) {
  const p = usePlayer();
  const on = current()?.id === song.id;
  return (
    <Pressable onPress={onPlay} onLongPress={() => songMenu(song)} style={({ pressed }) => [pressed && { opacity: 0.8 }]}>
      <View style={{ flexDirection: "row", gap: 14, padding: 14, borderRadius: 24, borderWidth: 1, borderColor: c.line2, backgroundColor: c.s2 }}>
        <Cover song={song} size={88} radius={18} />
        <View style={{ flex: 1, minWidth: 0, justifyContent: "space-between" }}>
          <View>
            <Text numberOfLines={2} style={{ color: c.text, fontFamily: f.displayBold, fontSize: 18, lineHeight: 22 }}>{song.title}</Text>
            <Text numberOfLines={1} style={{ color: c.sub, fontFamily: f.body, fontSize: 13, marginTop: 3 }}>{[song.artist_name, views(song.views)].filter(Boolean).join(" · ")}</Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Pressable onPress={onPlay} style={st.playPill}>
              {on && p.playing ? <Bars on color={c.crust} /> : <Icon name="play" size={14} color={c.crust} />}
              <Text style={{ color: c.crust, fontFamily: f.semibold, fontSize: 13 }}>{on ? "Playing" : "Play"}</Text>
            </Pressable>
            <Pressable onPress={() => playNext(song)} style={st.ghostPill}>
              <Text style={{ color: c.text, fontFamily: f.medium, fontSize: 13 }}>Play next</Text>
            </Pressable>
            {song.duration_ms ? <Text style={{ color: c.muted, fontFamily: f.medium, fontSize: 12, marginLeft: "auto" }}>{clock(song.duration_ms)}</Text> : null}
          </View>
        </View>
      </View>
    </Pressable>
  );
}

export default function Search() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ q?: string }>();
  const [q, setQ] = useState("");
  const [focused, setFocused] = useState(false);
  const [local, setLocal] = useState<Song[]>([]);
  const [online, setOnline] = useState<Song[]>([]);
  const [suggest, setSuggest] = useState<string[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "done" | "offline" | "error">("idle");
  const [recent, setRecent] = useState<string[]>([]);
  const [more, setMore] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [sort, setSort] = useState<ResultSort>("views");
  const page = useRef(0);
  const ask = useRef(0);
  const searched = useRef("");

  const loadRecent = () =>
    setRecent(getDb().getAllSync<{ q: string }>("SELECT q FROM search GROUP BY lower(q) ORDER BY max(at) DESC LIMIT 8").map((r) => r.q));
  useEffect(loadRecent, []);
  useEffect(() => {
    if (params.q) void run(params.q);   // a mood from Home
  }, [params.q]);

  // the phone answers at once, as you type; YouTube Music suggests
  useEffect(() => {
    setLocal(q.trim() ? searchLocal(getDb(), q, 4) : []);
    if (q.trim() === searched.current) return;
    if (!q.trim()) { setOnline([]); setSuggest([]); setState("idle"); return; }
    const id = ++ask.current;
    const t = setTimeout(() => {
      yt.suggest(q).then((x) => id === ask.current && setSuggest(x.slice(0, 5))).catch(() => {});
    }, 160);
    return () => clearTimeout(t);
  }, [q]);

  async function run(query: string) {
    const text = query.trim();
    if (!text) return;
    Keyboard.dismiss();
    searched.current = text;
    setQ(text);
    setSuggest([]);
    const id = ++ask.current;
    setState("loading");
    getDb().runSync("INSERT INTO search(q, at) VALUES (?, ?)", text, now());
    loadRecent();
    try {
      const r = await yt.search(text);
      if (id !== ask.current) return;
      const t = now();
      r.songs.forEach((x) => saveSong(getDb(), x, t));
      setOnline(r.songs);
      setMore(r.more ?? null);
      page.current = 0;
      setState("done");
    } catch (e) {
      if (id === ask.current) setState(e instanceof Offline ? "offline" : "error");
    }
  }

  /** The next page of songs and videos, as you reach the end: nothing is cut off. */
  async function loadMore() {
    if (!more || loadingMore || state !== "done") return;
    const id = ask.current;
    setLoadingMore(true);
    try {
      const r = await yt.searchMore(more);
      if (id !== ask.current) return;
      const p = ++page.current;
      const t = now();
      r.songs.forEach((x) => saveSong(getDb(), x, t));
      setOnline((old) => {
        const have = new Set(old.map((x) => x.id));
        return [...old, ...r.songs.filter((x) => !have.has(x.id)).map((x) => ({ ...x, rank: p * 1000 + (x.rank ?? 0) }))];
      });
      setMore(r.more ?? null);
    } catch {
      // kept: scrolling to the end again asks again
    } finally {
      if (id === ask.current) setLoadingMore(false);
    }
  }

  function play(list: Song[], i: number) {
    const song = list[i]!;
    getDb().runSync("UPDATE search SET picked_song_id = ? WHERE id = (SELECT max(id) FROM search)", song.id);
    playSongs([song], 0, "Search");   // what follows comes from autoplay, like YouTube Music
  }

  const showSuggest = focused && suggest.length > 0 && q.trim() !== searched.current;
  const top = online[0];
  const rest = sortResults(online.slice(1), sort);

  return (
    <View style={s.screen}>
      <Aurora pools={POOLS.search!} />
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} scrollEventThrottle={250}
        onScroll={(e) => {
          const { layoutMeasurement: v, contentOffset: o, contentSize: c } = e.nativeEvent;
          if (o.y + v.height >= c.height - 900) void loadMore();
        }}
        contentContainerStyle={{ paddingTop: insets.top + 14, paddingHorizontal: 18, paddingBottom: BOTTOM }}>
        <Text style={{ color: c.text, fontFamily: f.displayBold, fontSize: 28 }}>Search</Text>

        <View style={[st.field, focused && st.fieldOn]}>
          <Icon name="search" size={19} color={focused ? c.text : c.sub} />
          <TextInput value={q} onChangeText={setQ} onSubmitEditing={() => run(q)} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
            placeholder="Songs, artists, a line you remember" placeholderTextColor={c.muted} returnKeyType="search" autoCorrect={false}
            maxFontSizeMultiplier={1.15} style={{ flex: 1, color: c.text, fontFamily: f.medium, fontSize: 15.5, paddingVertical: 0 }} selectionColor={c.muted} />
          {q ? (
            <Pressable hitSlop={12} onPress={() => { setQ(""); searched.current = ""; }} style={st.clear}>
              <Icon name="close" size={13} color={c.text} stroke={2.4} />
            </Pressable>
          ) : null}
        </View>

        {showSuggest ? (
          <View style={st.suggest}>
            {suggest.map((x, i) => (
              <Pressable key={x} onPress={() => run(x)} style={({ pressed }) => [st.suggestRow, i > 0 && st.suggestLine, pressed && { backgroundColor: c.surface2 }]}>
                <Icon name="search" size={15} color={c.muted} />
                <Text numberOfLines={1} style={{ flex: 1, color: c.text, fontFamily: f.body, fontSize: 14.5 }}>{x}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {/* while typing, your own songs answer first */}
        {state !== "done" ? (local.length && q.trim() ? (
          <>
            <Label>FROM YOUR MUSIC</Label>
            {local.map((song, i) => <SongRow key={song.id} song={song} onPress={() => play(local, i)} onMore={() => songMenu(song)} />)}
          </>
        ) : null) : null}

        {state === "loading" ? (<><Label>YOUTUBE MUSIC</Label><Skeleton /></>) : null}
        {state === "offline" ? (
          <View style={st.note}>
            <Icon name="offline" size={20} color={c.yellow} />
            <Text style={{ flex: 1, color: c.sub, fontFamily: f.body, fontSize: 13.5 }}>No signal. What's on your phone is above; YouTube Music answers once you're back online.</Text>
          </View>
        ) : null}
        {state === "error" ? (
          <Pressable onPress={() => run(q)} style={st.note}>
            <Icon name="repeat" size={20} color={c.red} />
            <Text style={{ flex: 1, color: c.sub, fontFamily: f.body, fontSize: 13.5 }}>YouTube Music didn't answer. Tap to try again.</Text>
          </Pressable>
        ) : null}

        {state === "done" && top ? (
          <>
            <Label>TOP RESULT</Label>
            <TopResult song={top} onPlay={() => play(online, 0)} />
            {/* then below the top result, so it stays where your eye lands */}
            {local.length && q.trim() ? (
          <>
            <Label>FROM YOUR MUSIC</Label>
            {local.map((song, i) => <SongRow key={song.id} song={song} onPress={() => play(local, i)} onMore={() => songMenu(song)} />)}
          </>
        ) : null}
            <Label right={<Text style={{ color: c.muted, fontFamily: f.body, fontSize: 12 }}>{online.length - 1}{more ? " · more as you scroll" : ""}</Text>}>SONGS & VIDEOS</Label>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginBottom: 8 }}>
              {RESULT_SORTS.map((x) => (
                <Pressable key={x.id} onPress={() => setSort(x.id)} accessibilityState={{ selected: sort === x.id }}
                  style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: sort === x.id ? c.here : c.s1, borderWidth: 1, borderColor: sort === x.id ? c.here : c.line }}>
                  <Text style={{ color: sort === x.id ? c.onHere : c.sub, fontFamily: sort === x.id ? f.semibold : f.body, fontSize: 12.5 }}>{x.name}</Text>
                </Pressable>
              ))}
            </ScrollView>
            {rest.map((song, i) => (
              <SongRow key={song.id} song={song} sub={[song.artist_name, views(song.views)].filter(Boolean).join(" · ")}
                onPress={() => play(rest, i)} onMore={() => songMenu(song)} />
            ))}
            {loadingMore ? <ActivityIndicator color={c.here} style={{ marginVertical: 18 }} />
              : more ? <Pressable onPress={() => void loadMore()} style={{ alignItems: "center", paddingVertical: 16 }}>
                  <Text style={{ color: c.sub, fontFamily: f.semibold, fontSize: 13 }}>Load more</Text>
                </Pressable>
              : <Text style={{ color: c.muted, fontFamily: f.body, fontSize: 12, textAlign: "center", marginVertical: 16 }}>That's everything YouTube Music has for this.</Text>}
          </>
        ) : null}
        {state === "done" && !top ? (
          <View style={st.note}><Text style={{ color: c.sub, fontFamily: f.body, fontSize: 13.5 }}>Nothing found for "{q}". Try fewer words, or the artist's name.</Text></View>
        ) : null}

        {!q.trim() ? (
          <>
            {recent.length ? (
              <>
                <Label right={
                  <Pressable hitSlop={10} onPress={() => { getDb().runSync("DELETE FROM search"); loadRecent(); }}>
                    <Text style={{ color: c.muted, fontFamily: f.medium, fontSize: 12 }}>Clear</Text>
                  </Pressable>}>RECENT</Label>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {recent.map((x) => (
                    <Pressable key={x} onPress={() => run(x)} style={({ pressed }) => [st.chip, pressed && { backgroundColor: c.surface2 }]}>
                      <Icon name="clock" size={13} color={c.muted} />
                      <Text style={{ color: c.sub, fontFamily: f.body, fontSize: 13 }}>{x}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}
            <Label>BROWSE</Label>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              {MOODS.map((m) => (
                <Pressable key={m.name} onPress={() => run(m.query)} style={({ pressed }) => [{ width: "48%", flexGrow: 1 }, pressed && { opacity: 0.75 }]}>
                  <View style={st.mood}>
                    <Cover song={{ id: m.name }} size={44} radius={14} />
                    <Text numberOfLines={2} style={{ flex: 1, color: c.text, fontFamily: f.display, fontSize: 14.5 }}>{m.name}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const st = themed(() => ({
  field: { flexDirection: "row", alignItems: "center", gap: 10, height: 52, borderRadius: 18, paddingHorizontal: 16, marginTop: 14,
    backgroundColor: c.s2, borderWidth: 1, borderColor: c.line },
  fieldOn: { borderColor: c.line2, backgroundColor: c.s3 },
  clear: { width: 22, height: 22, borderRadius: 11, backgroundColor: c.s4, alignItems: "center", justifyContent: "center" },
  suggest: { marginTop: 8, borderRadius: 18, backgroundColor: c.s2, borderWidth: 1, borderColor: c.line, overflow: "hidden" },
  suggestRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 13 },
  suggestLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line },
  playPill: { flexDirection: "row", alignItems: "center", gap: 6, height: 34, paddingHorizontal: 14, borderRadius: 999, backgroundColor: c.accent },
  ghostPill: { height: 34, paddingHorizontal: 14, borderRadius: 999, justifyContent: "center", borderWidth: 1, borderColor: c.line2 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1,
    borderColor: c.line, backgroundColor: c.s1 },
  mood: { height: 68, borderRadius: 20, padding: 12, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: c.s1, borderWidth: 1, borderColor: c.line },
  note: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 18, padding: 14, borderRadius: 18, backgroundColor: c.surface,
    borderWidth: 1, borderColor: c.line },
}));
