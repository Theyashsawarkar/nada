/**
 * The laptop's nāda, through ekatva: what it's playing, its controls, its
 * queue, and moving the song between the two (Play here / Play on the
 * laptop). When it can't be reached, it says why and how to fix it.
 */
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, ToastAndroid, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ekatva,
  giveToLaptop,
  type LaptopSong,
  laptop,
  laptopQueue,
  takeFromLaptop,
  useEkatva,
  useLaptop,
  usePlayer,
} from "../core/laptop";
import { Icon } from "../ui/icons";
import { Card, Empty } from "../ui/parts";
import { Text } from "../ui/text";
import { c, f, themed } from "../ui/theme";

const say = (m: string) => ToastAndroid.show(m, ToastAndroid.SHORT);
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Why the laptop can't be reached, and what to do, by ekatva's status. */
const HELP: Record<string, { title: string; body: string }> = {
  "not-installed": { title: "ekatva isn't on this phone", body: "nāda reaches your laptop through ekatva. Install it and pair it with the laptop." },
  connecting: { title: "Connecting to ekatva…", body: "One moment." },
  waiting: { title: "ekatva isn't open", body: "Open ekatva once (it unlocks with your fingerprint), then come back." },
  unlinked: { title: "Not linked yet", body: "Link nāda with ekatva once, and it reaches your laptop from any network." },
  pending: { title: "Allow nāda in ekatva", body: "ekatva is asking whether nāda may use it: tap its notification and allow it." },
  denied: { title: "nāda wasn't allowed in ekatva", body: "In ekatva: Settings, Apps through ekatva, remove nāda; then link it here again." },
  refused: { title: "ekatva refused this nāda", body: "It isn't signed the way the nāda you allowed was." },
  disconnected: { title: "ekatva stopped", body: "It comes back by itself." },
};

export default function Laptop() {
  const insets = useSafeAreaInsets();
  const { status, why } = useEkatva();
  const { now, error, setNow } = useLaptop(true);
  const p = usePlayer();
  const [queue, setQueue] = useState<{ current: number | null; songs: LaptopSong[] } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (status !== "allowed") return;
    laptopQueue().then(setQueue).catch(() => setQueue(null));
  }, [status, now?.song?.uri]);

  const act = async (method: string, input?: unknown) => {
    try {
      setNow(await laptop(method, input));
    } catch (e) {
      say((e as Error).message);
    }
  };
  const run = async (work: () => Promise<string>) => {
    if (busy) return;
    setBusy(true);
    try {
      say(await work());
    } catch (e) {
      say((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const help = status !== "allowed" ? HELP[status] : null;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg2 }}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Pressable hitSlop={12} onPress={() => router.back()} accessibilityLabel="Back">
          <View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={24} /></View>
        </Pressable>
        <Text style={{ color: c.text, fontFamily: f.display, fontSize: 17 }}>On the laptop</Text>
        <View style={{ width: 24 }} />
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: insets.bottom + 30, gap: 14 }}>
        {help ? (
          <>
            <Empty title={help.title} body={why && status !== "connecting" && status !== "unlinked" ? `${help.body} (${why})` : help.body} />
            {status === "unlinked" ? (
              <Pressable onPress={() => ekatva().link()} style={[wide, { flex: 0, backgroundColor: c.accent }]}>
                <Text style={{ color: c.crust, fontFamily: f.semibold, fontSize: 14 }}>Link with ekatva</Text>
              </Pressable>
            ) : null}
          </>
        ) : error && !now ? (
          <Empty title="The laptop's nāda can't be reached" body={error} />
        ) : (
          <>
            <Card style={{ padding: 18, gap: 12 }}>
              <Text style={{ color: now?.state === "play" ? c.green : c.muted, fontFamily: f.medium, fontSize: 12.5 }}>
                {now?.state === "play" ? "Playing on the laptop" : now?.state === "pause" ? "Paused on the laptop" : "Nothing playing on the laptop"}
              </Text>
              <Text numberOfLines={2} style={{ color: c.text, fontFamily: f.displayBold, fontSize: 22 }}>
                {now?.song?.title ?? "—"}
              </Text>
              {now?.song ? (
                <Text numberOfLines={1} style={{ color: c.sub, fontFamily: f.body, fontSize: 14 }}>
                  {now.song.artist}  ·  {fmt(now.elapsed)} / {fmt(now.song.duration)}
                </Text>
              ) : null}
              <View style={{ flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 26, marginTop: 6 }}>
                <Pressable hitSlop={10} onPress={() => void act("previous")} accessibilityLabel="Previous on the laptop"><Icon name="prev" size={26} /></Pressable>
                <Pressable
                  onPress={() => void act("toggle")}
                  accessibilityLabel={now?.state === "play" ? "Pause the laptop" : "Play on the laptop"}
                  style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" }}
                >
                  <Icon name={now?.state === "play" ? "pause" : "play"} size={24} color={c.crust} />
                </Pressable>
                <Pressable hitSlop={10} onPress={() => void act("next")} accessibilityLabel="Next on the laptop"><Icon name="next" size={26} /></Pressable>
              </View>
              {now && now.volume >= 0 ? (
                <View style={{ flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 18 }}>
                  <Pressable hitSlop={10} onPress={() => void act("volume", { by: -5 })} style={t.chip}><Text style={t.chipText}>Quieter</Text></Pressable>
                  <Text style={{ color: c.sub, fontFamily: f.medium, fontSize: 13 }}>Volume {now.volume}</Text>
                  <Pressable hitSlop={10} onPress={() => void act("volume", { by: 5 })} style={t.chip}><Text style={t.chipText}>Louder</Text></Pressable>
                </View>
              ) : null}
            </Card>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Pressable style={[wide, { backgroundColor: c.surface2 }]} onPress={() => void run(takeFromLaptop)} disabled={busy}>
                <Text style={{ color: c.text, fontFamily: f.semibold, fontSize: 14 }}>Play here</Text>
              </Pressable>
              <Pressable style={[wide, { backgroundColor: c.surface2 }]} onPress={() => void run(() => giveToLaptop(p.positionMs))} disabled={busy || p.index < 0}>
                <Text style={{ color: p.index < 0 ? c.faint : c.text, fontFamily: f.semibold, fontSize: 14 }}>Play on the laptop</Text>
              </Pressable>
            </View>
            {queue?.songs.length ? (
              <View style={{ gap: 4 }}>
                <Text style={{ color: c.muted, fontFamily: f.medium, fontSize: 12.5, marginBottom: 4 }}>The laptop's queue</Text>
                {queue.songs.map((s) => (
                  <Pressable key={`${s.pos}-${s.uri}`} onPress={() => void act("play_at", { pos: s.pos })} style={{ paddingVertical: 10, paddingHorizontal: 4, borderRadius: 12 }}>
                    <Text numberOfLines={1} style={{ color: c.text, fontFamily: s.pos === queue.current ? f.bold : f.semibold, fontSize: 14.5 }}>{s.title}</Text>
                    <Text numberOfLines={1} style={{ color: c.sub, fontFamily: f.body, fontSize: 12.5 }}>{s.artist}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const t = themed(() => ({
  chip: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, backgroundColor: c.s3 },
  chipText: { color: c.sub, fontFamily: f.medium, fontSize: 12.5 },
}));
const wide = { flex: 1, paddingVertical: 14, borderRadius: 16, alignItems: "center" } as const;
