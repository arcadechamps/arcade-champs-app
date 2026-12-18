// Implements: FR-071 (splash logo, one asset file), FR-076 (routes first-time players to onboarding), FR-079 (starts the one shared game fetch), FR-004 (no sign-in).
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { loadCatalog } from '@/lib/catalogStore';
import { nextAfterSplash, readOnboardingSeen } from '@/onboarding/seen';
import { EMBLEM } from '@/ui/AppHeader';
import { colors, type } from '@/ui/theme';

/** Shortest time the brand is shown, and the longest the splash waits for game data before moving on. */
export const SPLASH_MIN_MS = 900;
export const SPLASH_MAX_WAIT_MS = 2500;

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export default function Splash() {
  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Game data loads in parallel so the next screen opens filled. A slow network never holds the splash longer than the cap.
      const data = Promise.race([loadCatalog().catch(() => undefined), delay(SPLASH_MAX_WAIT_MS)]);
      const [stored] = await Promise.all([readOnboardingSeen(), delay(SPLASH_MIN_MS), data]);
      // A failed read counts as "not seen", so onboarding shows again rather than the app failing.
      if (!cancelled) router.replace(nextAfterSplash(stored));
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <SafeAreaView style={styles.wrap}>
      <View style={styles.center}>
        {/* FR-071: the logo is one file, assets/images/brand/emblem.jpg. */}
        <View style={styles.frame}>
          <Image source={EMBLEM} style={styles.logo} contentFit="cover" accessibilityLabel="Arcade Champs logo" />
        </View>
        <Text style={styles.title} accessibilityRole="header">
          Arcade Champs
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 28 },
  frame: {
    width: 112,
    height: 112,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceLowest,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logo: { width: 96, height: 96, borderRadius: 22 },
  title: { ...type.displayMobile, color: colors.text },
});
