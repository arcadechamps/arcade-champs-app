// Implements: FR-004 (signed-out users cannot reach play), configuration error screen.
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { AuthProvider, useAuth } from '@/auth/AuthProvider';
import { configError } from '@/lib/supabase';
import { colors } from '@/ui/theme';

function Gate() {
  const { session, loading } = useAuth();
  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="index" />
        <Stack.Screen name="play/[slug]" options={{ gestureEnabled: false }} />
      </Stack.Protected>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="login" />
        <Stack.Screen name="signup-check" />
      </Stack.Protected>
    </Stack>
  );
}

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
      <Gate />
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: 24 },
  errTitle: { color: colors.bad, fontSize: 18, fontWeight: '700', marginBottom: 8 },
  err: { color: colors.text, textAlign: 'center' },
  hint: { color: colors.muted, marginTop: 12, textAlign: 'center' },
});
