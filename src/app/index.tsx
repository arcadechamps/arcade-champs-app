// Implements: FR-003, FR-005, FR-054 (recovered logs), spec section 2. No sign-in (spec Q8).
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getEnv } from '@/lib/env';
import { fetchTestGames, type Game } from '@/lib/games';
import { unplayableReason } from '@/lib/playable';
import { recoverInterruptedSession } from '@/session/recoveryStore';
import { Button } from '@/ui/Button';
import { colors } from '@/ui/theme';

export default function GameList() {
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
          <Text style={styles.title}>Games</Text>
          <Text style={styles.sub}>{env.playMode} mode · practice sessions · {new URL(env.playBaseUrl).host}</Text>
        </View>
        <Button title="Sign-up check" kind="ghost" onPress={() => router.push('/signup-check')} />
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
        <View style={styles.center}><Text style={styles.sub}>{env.testGameSlugs.length ? 'No active games match EXPO_PUBLIC_TEST_GAME_SLUGS.' : 'No active games. Add one in the web admin.'}</Text></View>
      ) : (
        <FlatList
          data={games}
          keyExtractor={(g) => g.id}
          contentContainerStyle={{ padding: 16, gap: 10 }}
          renderItem={({ item }) => {
            const reason = unplayableReason(item); // FR-005
            return (
              <Pressable
                disabled={!!reason}
                style={({ pressed }) => [styles.row, reason ? styles.rowOff : null, pressed && { opacity: 0.7 }]}
                onPress={() => router.push({ pathname: '/play/[slug]', params: { slug: item.slug } })}
              >
                <Text style={styles.rowTitle}>{item.title.trim()}</Text>
                <Text style={styles.rowSub}>{item.slug} · {item.core}</Text>
                {reason ? <Text style={styles.rowWarn}>Not playable in the app: {reason}</Text> : null}
              </Pressable>
            );
          }}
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
  rowOff: { opacity: 0.5 },
  rowWarn: { color: colors.warn, marginTop: 4, fontSize: 12 },
});
