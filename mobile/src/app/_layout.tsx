import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from "@expo-google-fonts/inter";
import { SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold } from "@expo-google-fonts/space-grotesk";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { useEffect } from "react";
import { useColorScheme } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { getDb } from "../core/store";
import { resumeDownloads } from "../player/downloads";
import { ekatva } from "../core/laptop";
import { applyScheme, c } from "../ui/theme";

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function Root() {
  // dark (true black) unless the phone is in light mode; a change remounts the screens
  const scheme = applyScheme(useColorScheme());
  const [fonts] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold });
  useEffect(() => {
    getDb();
    resumeDownloads();
    // Reachable from the laptop while nāda is open (once you've linked it).
    try {
      ekatva();
    } catch {
      // no ekatva: nāda works alone
    }
  }, []);
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(c.bg).catch(() => {});
  }, [scheme]);
  useEffect(() => {
    if (fonts) SplashScreen.hideAsync().catch(() => {});
  }, [fonts]);
  if (!fonts) return null;
  return (
    <GestureHandlerRootView key={scheme} style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={c.dark ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: "fade" }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="player" options={{ presentation: "modal", animation: "slide_from_bottom" }} />
        <Stack.Screen name="lyrics" options={{ presentation: "modal", animation: "fade" }} />
        <Stack.Screen name="queue" options={{ presentation: "modal", animation: "slide_from_bottom" }} />
        <Stack.Screen name="laptop" options={{ animation: "slide_from_right" }} />
      </Stack>
    </GestureHandlerRootView>
  );
}
