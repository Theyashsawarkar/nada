/** nāda's colours, one palette per mode (the true-dark design).
 *
 *  Dark is the default and is *true* dark: the page is pure black, so an OLED
 *  turns those pixels off, and panels rise from it in graphite steps. Light
 *  follows the phone's setting: a warm parchment page, never white.
 *
 *  Colour means something, nothing else: near-white (`here`, ink in light
 *  mode) is where you are and what plays, green is done or on the phone,
 *  yellow is waiting or saving, peach is why something is suggested, red is
 *  danger. `accent` and `crust` are the old names for `here` and `onHere`. */
import { Appearance, StyleSheet } from "react-native";

const DARK = {
  bg: "#000000",
  bg2: "#000000",
  s1: "#0d0d0f",
  s2: "#151518",
  s3: "#1f1f23",
  s4: "#2a2a2f",
  surface: "#0d0d0f",
  surface2: "#1f1f23",
  line: "rgba(255,255,255,0.08)",
  line2: "rgba(255,255,255,0.14)",
  text: "#f4f4f2",
  sub: "#a3a3ab",
  muted: "#85858d",
  faint: "#5c5c64",
  here: "#f4f4f2",
  onHere: "#0b0b0c",
  accent: "#f4f4f2",
  crust: "#0b0b0c",
  mauve: "#a3a3ab",
  sky: "#8ee2a6",
  blue: "#a3a3ab",
  teal: "#6c6c74",
  green: "#8ee2a6",
  yellow: "#f3d47f",
  peach: "#f7b07d",
  red: "#ff9389",
  scrim: "rgba(0,0,0,0.55)",
  wave: "rgba(255,255,255,0.16)",
  dark: true,
};
export type Palette = { [K in keyof typeof DARK]: (typeof DARK)[K] extends boolean ? boolean : string };

const LIGHT: Palette = {
  bg: "#f3ede1",
  bg2: "#f3ede1",
  s1: "#f8f3e9",
  s2: "#fbf7ef",
  s3: "#ece4d4",
  s4: "#e2d8c5",
  surface: "#f8f3e9",
  surface2: "#ece4d4",
  line: "rgba(70,52,24,0.10)",
  line2: "rgba(70,52,24,0.18)",
  text: "#231e16",
  sub: "#62594a",
  muted: "#7a705f",
  faint: "#a89e8b",
  here: "#231e16",
  onHere: "#f8f3e9",
  accent: "#231e16",
  crust: "#f8f3e9",
  mauve: "#62594a",
  sky: "#2c6f40",
  blue: "#62594a",
  teal: "#a89e8b",
  green: "#2c6f40",
  yellow: "#7a5c00",
  peach: "#9a4a14",
  red: "#a8352b",
  scrim: "rgba(60,45,20,0.28)",
  wave: "rgba(70,52,24,0.16)",
  dark: false,
};

export type Scheme = "dark" | "light";
const pick = (s: string | null | undefined): Scheme => (s === "light" ? "light" : "dark");

/** The live palette. Read it while rendering; the root remounts the screens
 *  when the phone changes mode, so everything picks up the new colours. */
export const c: Palette = { ...DARK };
let scheme: Scheme = "dark";
let version = 0;

export function applyScheme(s: string | null | undefined): Scheme {
  const next = pick(s);
  if (next !== scheme || version === 0) {
    scheme = next;
    Object.assign(c, next === "light" ? LIGHT : DARK);
    version++;
  }
  return scheme;
}
applyScheme(Appearance.getColorScheme());
export const currentScheme = () => scheme;

/** A stylesheet made from the palette, made again after the mode changes. */
type Styles = Parameters<typeof StyleSheet.create>[0];
export function themed<T extends Styles>(make: () => T & Styles): Readonly<T> {
  let made = -1;
  let cache = {} as Readonly<T>;
  return new Proxy({} as Readonly<T>, {
    get(_, key) {
      if (made !== version) { cache = StyleSheet.create(make()); made = version; }
      return cache[key as keyof T];
    },
  });
}

/** `#rrggbb` with an alpha, for tints of a meaning colour. */
export function alpha(hex: string, a: number): string {
  const n = Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, "0");
  return hex.length === 7 ? hex + n : hex;
}

export const f = {
  display: "SpaceGrotesk_600SemiBold",
  displayBold: "SpaceGrotesk_700Bold",
  body: "Inter_400Regular",
  medium: "Inter_500Medium",
  semibold: "Inter_600SemiBold",
  bold: "Inter_700Bold",
} as const;

/** Space to leave under a tab screen's content for the tab bar and mini player. */
export const BOTTOM = 170;

/** Every corner is rounded, everywhere. */
export const r = { sm: 10, md: 14, lg: 18, xl: 24, pill: 999 } as const;

// ------------------------------------------------------------------ cover art
const HUES: [number, number][] = [[14, 58], [200, 250], [280, 330], [160, 200], [30, 10], [330, 290], [45, 20], [220, 180], [100, 150], [250, 300]];
export function hashOf(s: string): number {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}
export function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Two hues per song, picked by its id, so a song keeps its colours. */
export function huesFor(key: string): [number, number] {
  return HUES[hashOf(key) % HUES.length]!;
}
/** The gradient behind a song with no cover yet (and behind its art). */
export function artFor(id: string): [string, string] {
  const [a, b] = huesFor(id);
  return [hsl(a, 55, 44), hsl(b, 50, 13)];
}
export function hsl(h: number, s: number, l: number): string {
  s /= 100; l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const m = s * Math.min(l, 1 - l);
  const v = (n: number) => Math.round(255 * (l - m * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return "#" + [v(0), v(8), v(4)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export function clock(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
