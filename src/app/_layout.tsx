// Implements: FR-003, FR-004 (practice needs no sign-in). AuthProvider is mounted but idle: nothing is gated on it (spec Q8, FR-001).
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';
import { AuthProvider } from '@/auth/AuthProvider';
import { configError } from '@/lib/supabase';
import { colors } from '@/ui/theme';

export default function RootLayout() {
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
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="play/[slug]" options={{ gestureEnabled: false }} />
        <Stack.Screen name="signup-check" />
        <Stack.Screen name="login" />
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
