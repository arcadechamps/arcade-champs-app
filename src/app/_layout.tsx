// Implements: FR-003, FR-004 (practice needs no sign-in), FR-070 (design fonts, plan 11.5a). AuthProvider is mounted but idle: nothing is gated on it (spec Q8, FR-001).
import { Alata_400Regular } from '@expo-google-fonts/alata/400Regular';
import { InstrumentSans_400Regular } from '@expo-google-fonts/instrument-sans/400Regular';
import { InstrumentSans_500Medium } from '@expo-google-fonts/instrument-sans/500Medium';
import { InstrumentSans_600SemiBold } from '@expo-google-fonts/instrument-sans/600SemiBold';
import { SplineSansMono_500Medium } from '@expo-google-fonts/spline-sans-mono/500Medium';
import { SplineSansMono_600SemiBold } from '@expo-google-fonts/spline-sans-mono/600SemiBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AuthProvider } from '@/auth/AuthProvider';
import { configError } from '@/lib/supabase';
import { colors } from '@/ui/theme';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  // Fonts are bundled in the JS assets, so this resolves without the network. A font error falls back to the system font.
  const [fontsLoaded, fontError] = useFonts({
    Alata_400Regular,
    InstrumentSans_400Regular,
    InstrumentSans_500Medium,
    InstrumentSans_600SemiBold,
    SplineSansMono_500Medium,
    SplineSansMono_600SemiBold,
  });
  const ready = fontsLoaded || !!fontError;

  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  if (!ready) return null;

  if (configError) {
    return (
      <View style={styles.center}>
        <Text style={styles.errTitle}>Configuration problem</Text>
        <Text style={styles.err}>{configError}</Text>
        <Text style={styles.hint}>Copy .env.example to .env, fill it in, and restart with `npx expo start -c`.</Text>
      </View>
    );
  }
  return (
    <AuthProvider>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'fade' }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
        <Stack.Screen name="dashboard" />
        <Stack.Screen name="free-play" />
        <Stack.Screen name="contests" />
        <Stack.Screen name="rankings" />
        <Stack.Screen name="play/[slug]" options={{ gestureEnabled: false, animation: 'default' }} />
        <Stack.Screen name="signup-check" options={{ animation: 'default' }} />
        <Stack.Screen name="login" options={{ animation: 'default' }} />
      </Stack>
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: 24 },
  errTitle: { color: colors.bad, fontSize: 18, fontWeight: '700', marginBottom: 8 },
  err: { color: colors.text, textAlign: 'center' },
  hint: { color: colors.muted, marginTop: 12, textAlign: 'center' },
});
