/**
 * Now playing, true dark: a cover carousel (swipe or tap a side cover to
 * change song), the waveform as the seek bar (tap or drag), the controls,
 * sleep / output / keep pills, a lyrics card that opens the full lyrics, up
 * next, and what nāda knows about the song. Drag the top bar down to close.
 */
import { router } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, ScrollView, Share, ToastAndroid, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { giveToLaptop, takeFromLaptop, useEkatva } from "../core/laptop";
import { lyricsFor, type Got } from "../core/lyrics";
import { getDb, now } from "../core/store";
import { like } from "../core/taste";
import { download, downloadState, useDownloads } from "../player/downloads";
import { current, jump, next, prev, seek, setRepeat, setSleep, shuffleRest, toggle, usePlayer } from "../player/player";
import { Icon, type IconName } from "../ui/icons";
import { songMenu } from "../ui/menu";
import { Cover, SongRow, Wave } from "../ui/parts";
import { Text } from "../ui/text";
import { alpha, c, clock, f, themed } from "../ui/theme";

const say = (m: string) => ToastAndroid.show(m, ToastAndroid.SHORT);

/** The covers: the one playing in the middle, the ones before and after peeking in. */
function Carousel({ size }: { size: number }) {
  const p = usePlayer();
  const { width } = useWindowDimensions();
  const tx = useSharedValue(0);
  const scale = useSharedValue(1);
  useEffect(() => { scale.value = withTiming(p.playing || p.buffering ? 1 : 0.9, { duration: 260 }); }, [p.playing, p.buffering]);
  const before = p.queue[p.index - 1];
  const here = p.queue[p.index];
  const after = p.queue[p.index + 1];
  const step = size * 0.86;
  const pan = Gesture.Pan().runOnJS(true).activeOffsetX([-12, 12]).failOffsetY([-14, 14])
    .onUpdate((e) => { tx.value = e.translationX; })
    .onEnd((e) => {
      const go = e.translationX < -70 || e.velocityX < -700 ? 1 : e.translationX > 70 || e.velocityX > 700 ? -1 : 0;
      if (go === 1 && after) { tx.value = withTiming(-step, { duration: 160 }, () => { tx.value = 0; }); setTimeout(() => void next(), 120); }
      else if (go === -1 && before) { tx.value = withTiming(step, { duration: 160 }, () => { tx.value = 0; }); setTimeout(() => void prev(), 120); }
      else tx.value = withSpring(0);
    });
  const row = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }] }));
  const mid = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  if (!here) return null;
  const side = size * 0.74;
  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[{ width, height: size, alignSelf: "center", marginTop: 18 }, row]}>
        {before ? (
          <Pressable onPress={() => void prev()} style={{ position: "absolute", left: width / 2 - size / 2 - step + (size - side) / 2, top: (size - side) / 2, opacity: 0.45 }}
            accessibilityLabel="Previous song">
            <Cover song={before} size={side} radius={22} />
          </Pressable>
        ) : null}
        {after ? (
          <Pressable onPress={() => void next()} style={{ position: "absolute", left: width / 2 + size / 2 + step - size + (size - side) / 2, top: (size - side) / 2, opacity: 0.45 }}
            accessibilityLabel="Next song">
            <Cover song={after} size={side} radius={22} />
          </Pressable>
        ) : null}
        <Animated.View style={[{ position: "absolute", left: (width - size) / 2, top: 0, shadowColor: "#000", shadowOpacity: 0.6, shadowRadius: 30, elevation: 18, borderRadius: 30 }, mid]}>
          <Cover song={here} size={size} radius={30} />
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

/** The waveform is the seek bar: tap anywhere, or drag along it. */
function Seek({ id, fallbackMs }: { id: string; fallbackMs: number }) {
  const p = usePlayer();
  const [w, setW] = useState(1);
  const [drag, setDrag] = useState<number | null>(null);
  const dur = p.durationMs || fallbackMs;
  const at = (x: number) => Math.max(0, Math.min(1, x / w));
  const g = Gesture.Pan().runOnJS(true).minDistance(0).activeOffsetX([-2, 2])
    .onBegin((e) => setDrag(at(e.x)))
    .onUpdate((e) => setDrag(at(e.x)))
    .onFinalize((e) => { seek(at(e.x) * dur); setDrag(null); });
  const prog = drag ?? (dur ? p.positionMs / dur : 0);
  return (
    <View style={{ marginTop: 18 }}>
      <GestureDetector gesture={g}>
        <View onLayout={(e) => setW(Math.max(1, e.nativeEvent.layout.width))} style={{ paddingVertical: 6 }}>
          <Wave id={id} bars={56} progress={prog} height={44} />
        </View>
      </GestureDetector>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 2 }}>
        <Text style={st.time}>{clock(prog * dur)}</Text>
        <Text style={[st.time, p.error ? { color: c.red } : p.buffering ? { color: c.yellow } : null]}>
          {p.error ? "couldn't play" : p.buffering ? "loading…" : `−${clock(dur - prog * dur)}`}
        </Text>
      </View>
    </View>
  );
}

function Pill({ icon, label, tone, onPress }: { icon: IconName; label: string; tone?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.pill, tone ? { backgroundColor: alpha(tone, 0.12), borderColor: alpha(tone, 0.35) } : null, pressed && { opacity: 0.6 }]}>
      <Icon name={icon} size={16} color={tone ?? c.sub} />
      <Text numberOfLines={1} style={{ color: tone ?? c.sub, fontFamily: f.medium, fontSize: 12.5 }}>{label}</Text>
    </Pressable>
  );
}

function Panel({ title, right, onPress, children }: { title: string; right?: ReactNode; onPress?: () => void; children: ReactNode }) {
  return (
    <Pressable disabled={!onPress} onPress={onPress} style={st.panel}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <Text style={{ color: c.text, fontFamily: f.display, fontSize: 16 }}>{title}</Text>
        {right}
      </View>
      {children}
    </Pressable>
  );
}

/** "12 min left", ticking while the sleep timer runs. */
function useLeft(at: number | "end" | null): string {
  const [, tick] = useState(0);
  useEffect(() => {
    if (typeof at !== "number") return;
    const t = setInterval(() => tick((x) => x + 1), 15000);
    return () => clearInterval(t);
  }, [at]);
  if (at === "end") return "End of song";
  if (typeof at === "number") return `${Math.max(1, Math.ceil((at - Date.now()) / 60000))} min left`;
  return "Sleep";
}

export default function Player() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const p = usePlayer();
  useDownloads();
  const s = current();
  const { status } = useEkatva();
  const [liked, setLiked] = useState(false);
  const [out, setOut] = useState<"phone" | "laptop">("phone");
  const [lyr, setLyr] = useState<Got>({ text: null, source: "", state: "loading" });
  const sleepLabel = useLeft(p.sleep);
  const dy = useSharedValue(0);

  useEffect(() => {
    if (!s) return;
    setLiked(!!getDb().getFirstSync("SELECT 1 FROM liked WHERE song_id = ?", s.id));
    let live = true;
    setLyr({ text: null, source: "", state: "loading" });
    lyricsFor(s.id).then((g) => live && setLyr(g));
    return () => { live = false; };
  }, [s?.id]);
  useEffect(() => {
    if (!s && router.canGoBack()) router.back();   // nothing playing
  }, [s]);

  // drag the top bar down to close
  const close = Gesture.Pan().runOnJS(true).activeOffsetY(10)
    .onUpdate((e) => { dy.value = Math.max(0, e.translationY); })
    .onEnd((e) => {
      if (e.translationY > 110 || e.velocityY > 900) { dy.value = withTiming(height, { duration: 180 }); setTimeout(() => router.back(), 150); }
      else dy.value = withSpring(0);
    });
  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: dy.value }] }));

  if (!s) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  const dl = downloadState(s.id);
  const size = Math.min(width - 96, height * 0.36);
  const upNext = p.queue.slice(p.index + 1, p.index + 4);
  const db = getDb();
  const stats = db.getFirstSync<{ plays: number; first: number | null; mins: number }>(
    "SELECT count(*) AS plays, min(started_at) AS first, coalesce(sum(listened_ms), 0) / 60000 AS mins FROM play WHERE song_id = ?", s.id);
  const lines = (lyr.text ?? "").split("\n").map((x) => x.trim()).filter(Boolean);

  const cycleSleep = () => {
    const nextSleep = p.sleep === null ? 15 : typeof p.sleep === "number" && p.sleep - Date.now() <= 15 * 60000 ? 30 : typeof p.sleep === "number" ? "end" : null;
    setSleep(nextSleep);
    say(nextSleep === null ? "Sleep timer off" : nextSleep === "end" ? "Stops at the end of this song" : `Stops in ${nextSleep} minutes`);
  };
  const output = async () => {
    if (status !== "allowed") { router.push("/laptop"); return; }
    try {
      if (out === "phone") {
        say(await giveToLaptop(p.positionMs));
        if (p.playing) toggle();
        setOut("laptop");
      } else {
        say(await takeFromLaptop());
        setOut("phone");
      }
    } catch (e) {
      say((e as Error).message);
    }
  };

  return (
    <Animated.View style={[{ flex: 1, backgroundColor: c.bg }, sheet]}>
      <GestureDetector gesture={close}>
        <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 18, paddingBottom: 6 }}>
          <View style={st.grab} />
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
            <Pressable hitSlop={12} onPress={() => router.back()} style={st.round} accessibilityLabel="Close"><Icon name="chevron" size={22} /></Pressable>
            <View style={{ alignItems: "center", flex: 1 }}>
              <Text style={{ color: c.muted, fontFamily: f.medium, fontSize: 10.5, letterSpacing: 1.3 }}>PLAYING FROM</Text>
              <Text numberOfLines={1} style={{ color: c.text, fontFamily: f.semibold, fontSize: 13 }}>{p.source || "Up next"}</Text>
            </View>
            <Pressable hitSlop={12} onPress={() => songMenu(s)} style={st.round} accessibilityLabel="More"><Icon name="more" size={20} /></Pressable>
          </View>
        </View>
      </GestureDetector>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}>
        <Carousel size={size} />

        <View style={{ paddingHorizontal: 22 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-end", marginTop: 26, gap: 12 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={2} style={{ color: c.text, fontFamily: f.displayBold, fontSize: 24, lineHeight: 29 }}>{s.title}</Text>
              <Text numberOfLines={1} style={{ color: c.sub, fontFamily: f.body, fontSize: 14.5, marginTop: 3 }}>{s.artist_name}</Text>
            </View>
            <Pressable hitSlop={12} onPress={() => { like(getDb(), s.id, !liked, now()); setLiked(!liked); }} accessibilityLabel={liked ? "Unlike" : "Like"}>
              <Icon name={liked ? "heart" : "heartOutline"} size={26} color={liked ? c.text : c.sub} />
            </Pressable>
          </View>

          <Seek id={s.id} fallbackMs={s.duration_ms} />

          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 12 }}>
            <Pressable hitSlop={10} onPress={() => { shuffleRest(); say("Up next shuffled"); }} accessibilityLabel="Shuffle up next"><Icon name="shuffle" size={22} color={c.muted} /></Pressable>
            <Pressable hitSlop={10} onPress={() => void prev()} style={st.side} accessibilityLabel="Previous"><Icon name="prev" size={26} /></Pressable>
            <Pressable onPress={toggle} style={st.play} accessibilityLabel={p.playing ? "Pause" : "Play"}>
              <Icon name={p.playing ? "pause" : "play"} size={30} color={c.onHere} />
            </Pressable>
            <Pressable hitSlop={10} onPress={() => void next()} style={st.side} accessibilityLabel="Next"><Icon name="next" size={26} /></Pressable>
            <Pressable hitSlop={10} onPress={() => setRepeat(!p.repeat)} accessibilityLabel="Repeat this song" accessibilityState={{ selected: p.repeat }}
              style={[st.repeat, p.repeat && { backgroundColor: c.here }]}>
              <Icon name="repeat" size={20} color={p.repeat ? c.onHere : c.muted} />
            </Pressable>
          </View>

          <View style={{ flexDirection: "row", gap: 8, marginTop: 22 }}>
            <Pill icon="moon" label={sleepLabel} tone={p.sleep !== null ? c.yellow : undefined} onPress={cycleSleep} />
            <Pill icon={out === "laptop" ? "laptop" : "phone"} label={out === "laptop" ? "On the laptop" : "This phone"}
              tone={out === "laptop" ? c.green : undefined} onPress={() => void output()} />
            {dl === "done" ? <Pill icon="check" label="Kept" tone={c.green} onPress={() => say("Kept on this phone: plays with no signal")} />
              : dl === "queued" || dl === "running" ? <Pill icon="down" label="Saving" tone={c.yellow} onPress={() => say("Saving to the phone…")} />
              : dl === "failed" ? <Pill icon="down" label="Retry" tone={c.red} onPress={() => download(s)} />
              : <Pill icon="down" label="Keep" onPress={() => download(s)} />}
          </View>

          <Panel title="Lyrics" onPress={() => router.push("/lyrics")}
            right={<Text style={{ color: c.sub, fontFamily: f.semibold, fontSize: 12.5 }}>Full screen</Text>}>
            {lyr.state === "ok" ? (
              <View style={{ gap: 4 }}>
                {lines.slice(0, 4).map((l, i) => (
                  <Text key={i} numberOfLines={1} style={{ color: i === 0 ? c.text : c.sub, opacity: 1 - i * 0.18, fontFamily: f.display, fontSize: i === 0 ? 19 : 16.5, lineHeight: 25 }}>{l}</Text>
                ))}
              </View>
            ) : (
              <Text style={{ color: c.muted, fontFamily: f.body, fontSize: 13.5 }}>
                {lyr.state === "loading" ? "Looking for lyrics…" : lyr.state === "offline" ? "No signal: lyrics show once you're online." : "No lyrics for this song."}
              </Text>
            )}
          </Panel>

          <Panel title="Up next" right={
            <Pressable hitSlop={10} onPress={() => router.push("/queue")}><Text style={{ color: c.sub, fontFamily: f.semibold, fontSize: 12.5 }}>Show all</Text></Pressable>}>
            {upNext.length ? upNext.map((song, i) => (
              <SongRow key={`${song.id}-${i}`} song={song} onPress={() => jump(p.index + 1 + i)} onMore={() => songMenu(song)} />
            )) : <Text style={{ color: c.muted, fontFamily: f.body, fontSize: 13.5 }}>When this song ends, more like it play by themselves.</Text>}
          </Panel>

          <Panel title="About this song" right={
            <Pressable hitSlop={10} onPress={() => Share.share({ message: `${s.title} · ${s.artist_name}\nhttps://music.youtube.com/watch?v=${s.id}` })}>
              <Icon name="share" size={18} color={c.sub} />
            </Pressable>}>
            <Fact k="Artist" v={s.artist_name} />
            {s.year ? <Fact k="Year" v={String(s.year)} /> : null}
            <Fact k="Length" v={clock(p.durationMs || s.duration_ms)} />
            <Fact k="Audio" v={dl === "done" ? "Kept on this phone, best quality" : "Streamed from YouTube Music, best quality"} tone={dl === "done" ? c.green : undefined} />
            <Fact k="Your plays" v={stats?.plays ? `${stats.plays} · ${stats.mins} min${stats.first ? ` · since ${new Date(stats.first * 1000).toLocaleDateString("en", { day: "numeric", month: "short" })}` : ""}` : "First time"} />
          </Panel>
        </View>
      </ScrollView>
    </Animated.View>
  );
}

function Fact({ k, v, tone }: { k: string; v: string; tone?: string }) {
  return (
    <View style={{ flexDirection: "row", paddingVertical: 6, gap: 12 }}>
      <Text style={{ width: 86, color: c.muted, fontFamily: f.body, fontSize: 13 }}>{k}</Text>
      <Text style={{ flex: 1, color: tone ?? c.text, fontFamily: f.medium, fontSize: 13 }}>{v}</Text>
    </View>
  );
}

const st = themed(() => ({
  grab: { alignSelf: "center", width: 38, height: 4, borderRadius: 2, backgroundColor: c.s4 },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: c.s2, alignItems: "center", justifyContent: "center" },
  time: { color: c.muted, fontSize: 11.5, fontFamily: f.medium, fontVariant: ["tabular-nums" as const] },
  play: { width: 76, height: 76, borderRadius: 38, backgroundColor: c.here, alignItems: "center", justifyContent: "center" },
  side: { width: 54, height: 54, borderRadius: 27, backgroundColor: c.s2, alignItems: "center", justifyContent: "center" },
  repeat: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  pill: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 40, paddingHorizontal: 10, borderRadius: 20,
    backgroundColor: c.s1, borderWidth: 1, borderColor: c.line },
  panel: { marginTop: 14, padding: 16, borderRadius: 24, backgroundColor: c.s1, borderWidth: 1, borderColor: c.line },
}));
