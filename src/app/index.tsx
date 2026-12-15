// Implements: FR-002, FR-003, FR-054 (recovered logs), spec section 2.
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthProvider';
import { getEnv } from '@/lib/env';
import { fetchTestGames, type Game } from '@/lib/games';
import { recoverInterruptedSession } from '@/session/recoveryStore';
import { Button } from '@/ui/Button';
import { colors } from '@/ui/theme';

export default function GameList() {
  const { signOut } = useAuth();
  const env = getEnv();
  const [games, setGames] = useState<Game[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recovered, setRecovered] = useState<string | null>(null);

  const load = useCallback(() => {
    fetchTestGames()
      .then(setGames)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const retry = useCallback(() => {
    setError(null);
    setGames(null);
    load();
  }, [load]);

  useEffect(() => {
    load();
    recoverInterruptedSession().then(setRecovered).catch(() => undefined);
  }, [load]);

  return (
    <SafeAreaView style={styles.wrap}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Test games</Text>
          <Text style={styles.sub}>
            {env.playMode} mode · {env.testContestId ? 'test contest set' : 'practice only (no EXPO_PUBLIC_TEST_CONTEST_ID)'}
          </Text>
        </View>
        <Button title="Sign out" kind="ghost" onPress={() => void signOut()} />
      </View>

      {recovered ? <Text style={styles.warn}>Recovered an interrupted session. Log saved as {recovered}.</Text> : null}
      {error ? (
        <View style={styles.center}>
          <Text style={styles.err}>{error}</Text>
          <Button title="Retry" onPress={retry} />
        </View>
      ) : games === null ? (
        <View style={styles.center}><ActivityIndicator color={colors.accent} /></View>
      ) : games.length === 0 ? (
        <View style={styles.center}><Text style={styles.sub}>No active games match EXPO_PUBLIC_TEST_GAME_SLUGS.</Text></View>
      ) : (
        <FlatList
          data={games}
          keyExtractor={(g) => g.id}
          contentContainerStyle={{ padding: 16, gap: 10 }}
          renderItem={({ item }) => (
            <Pressable
              style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
              onPress={() => router.push({ pathname: '/play/[slug]', params: { slug: item.slug } })}
            >
              <Text style={styles.rowTitle}>{item.title}</Text>
              <Text style={styles.rowSub}>{item.slug} · {item.core}</Text>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
  title: { color: colors.text, fontSize: 22, fontWeight: '700' },
  sub: { color: colors.muted, marginTop: 2 },
  warn: { color: colors.warn, paddingHorizontal: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 16 },
  err: { color: colors.bad, textAlign: 'center' },
  row: { backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 16 },
  rowTitle: { color: colors.text, fontSize: 17, fontWeight: '600' },
  rowSub: { color: colors.muted, marginTop: 2 },
});
