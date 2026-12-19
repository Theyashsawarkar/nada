import { LinearGradient } from "expo-linear-gradient";
import { router, Tabs } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../ui/text";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { current, next, toggle, usePlayer } from "../../player/player";
import { Icon, type IconName } from "../../ui/icons";
import { Cover } from "../../ui/parts";
import { c, f, r, themed } from "../../ui/theme";

const TABS: { name: string; label: string; icon: IconName }[] = [
  { name: "index", label: "Home", icon: "home" },
  { name: "search", label: "Search", icon: "search" },
  { name: "library", label: "Library", icon: "library" },
  { name: "insights", label: "Insights", icon: "insights" },
];

/** A panel that rises from the page: one step brighter, a hairline edge,
 *  and a faint top highlight in dark mode. Nothing shows through it. */
function Glass({ tint }: { tint: string }) {
  return (
    <>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: tint }]} />
      {c.dark ? <LinearGradient colors={["rgba(255,255,255,0.05)", "rgba(255,255,255,0)"]} style={StyleSheet.absoluteFill} /> : null}
    </>
  );
}

function Mini() {
  const p = usePlayer();
  const s = current();
  if (!s) return null;
  const prog = p.durationMs ? p.positionMs / p.durationMs : 0;
  return (
    <Pressable onPress={() => router.push("/player")} style={st.mini}>
      <Glass tint={c.s2} />
      <Cover song={s} size={44} radius={13} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ color: c.text, fontFamily: f.semibold, fontSize: 14 }}>{s.title}</Text>
        <Text numberOfLines={1} style={{ color: p.error ? c.red : p.buffering ? c.yellow : c.sub, fontFamily: f.body, fontSize: 12 }}>
          {p.error ? `Couldn't play: ${p.error}` : p.buffering ? "Loading…" : s.artist_name}
        </Text>
      </View>
      <Pressable hitSlop={10} onPress={toggle} style={[st.ib, { backgroundColor: c.accent }]}><Icon name={p.playing ? "pause" : "play"} size={18} color={c.crust} /></Pressable>
      <Pressable hitSlop={10} onPress={() => void next()} style={st.ib}><Icon name="next" size={20} color={c.text} /></Pressable>
      <View style={st.prog}><View style={[st.progIn, { width: `${prog * 100}%` }]} /></View>
    </Pressable>
  );
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg } }}
      tabBar={({ state, navigateToTab }) => (
        <View style={{ position: "absolute", left: 12, right: 12, bottom: Math.max(insets.bottom, 10) + 4, gap: 10 }}>
          <Mini />
          <View style={st.nav}>
            <Glass tint={c.s1} />
            {TABS.map((t) => {
              const i = state.routes.findIndex((x) => x.name === t.name);
              const on = state.index === i;
              return (
                <Pressable key={t.name} onPress={() => state.routes[i] && navigateToTab(state.routes[i].key)}
                  accessibilityRole="tab" accessibilityState={{ selected: on }} style={[st.tab, on && { backgroundColor: c.here }]}>
                  <Icon name={t.icon} size={20} color={on ? c.onHere : c.muted} />
                  <Text style={{ fontSize: 10.5, fontFamily: on ? f.semibold : f.medium, color: on ? c.onHere : c.muted }}>{t.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}>
      {TABS.map((t) => <Tabs.Screen key={t.name} name={t.name} />)}
    </Tabs>
  );
}

const st = themed(() => ({
  mini: {
    height: 62, borderRadius: 22, flexDirection: "row", alignItems: "center", gap: 11, paddingLeft: 8, paddingRight: 10,
    overflow: "hidden", borderWidth: 1, borderColor: c.line2,
  },
  ib: { width: 36, height: 36, borderRadius: r.pill, alignItems: "center", justifyContent: "center" },
  prog: { position: "absolute", left: 18, right: 18, bottom: 0, height: 2, borderRadius: 2, backgroundColor: c.wave },
  progIn: { height: 2, borderRadius: 2, backgroundColor: c.here },
  nav: {
    height: 62, borderRadius: 24, flexDirection: "row", justifyContent: "space-around", alignItems: "center",
    overflow: "hidden", borderWidth: 1, borderColor: c.line,
  },
  tab: { alignItems: "center", gap: 2, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 18, minWidth: 66 },
}));
