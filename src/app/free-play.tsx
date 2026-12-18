// Implements: FR-073 (Free Play lists FR-003 games, searchable, no sign-in), FR-079 (shared catalogue, pull to refresh), FR-080 (artwork),
// FR-081 (top player), FR-005 (unplayable games greyed with the reason), FR-010 (play opens landscape).
import { router } from 'expo-router';
import { memo, useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getEnv } from '@/lib/env';
import { formatScore } from '@/lib/catalog';
import { useCatalog, type CatalogGame } from '@/lib/catalogStore';
import { filterGames } from '@/lib/gameFilter';
import { AppHeader } from '@/ui/AppHeader';
import { BottomNav } from '@/ui/BottomNav';
import { Button } from '@/ui/Button';
import { GameThumb } from '@/ui/GameThumb';
import { Icon } from '@/ui/Icon';
import { colors, radius, type } from '@/ui/theme';

const ALL = 'All Games';

export default function FreePlay() {
  const env = getEnv();
  const { games, loading, error, refresh } = useCatalog();
  const [query, setQuery] = useState('');
  const [platform, setPlatform] = useState(ALL);

  const platforms = useMemo(() => [ALL, ...Array.from(new Set((games ?? []).map((g) => g.platform))).sort()], [games]);
  const shown = useMemo(() => {
    const byPlatform = platform === ALL ? games ?? [] : (games ?? []).filter((g) => g.platform === platform);
    return filterGames(byPlatform, query);
  }, [games, query, platform]);

  const renderItem = useCallback(({ item }: { item: CatalogGame }) => <GameCard game={item} />, []);

  return (
    <SafeAreaView style={styles.wrap} edges={['top', 'left', 'right']}>
      <AppHeader />
      <View style={styles.header}>
        <Text style={[type.headlineLg, { color: colors.text }]} accessibilityRole="header">
          Browse Free Games
        </Text>
        <Text style={[type.bodySm, styles.muted]}>Choose a retro classic and start playing for free.</Text>
        <View style={styles.search}>
          <Icon name="search" size={18} color={colors.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search retro games..."
            placeholderTextColor={colors.outline}
            accessibilityLabel="Search games"
            style={[type.bodyMd, styles.searchInput]}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
          {platforms.map((p) => {
            const on = p === platform;
            return (
              <Pressable
                key={p}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => setPlatform(p)}
                style={[styles.chip, on && styles.chipOn]}
              >
                <Text style={[type.labelMd, { color: on ? colors.onAccent : colors.muted }]}>{p}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {error && !games ? (
        <View style={styles.center}>
          <Text style={[type.bodyMd, styles.err]}>{error}</Text>
          <Button title="Retry" onPress={refresh} />
        </View>
      ) : !games ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : games.length === 0 ? (
        <View style={styles.center}>
          <Text style={[type.bodyMd, styles.muted]}>
            {env.testGameSlugs.length ? 'No active games match EXPO_PUBLIC_TEST_GAME_SLUGS.' : 'No active games. Add one in the web admin.'}
          </Text>
        </View>
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(g) => g.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          initialNumToRender={4}
          maxToRenderPerBatch={4}
          windowSize={7}
          removeClippedSubviews
          refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor={colors.accent} colors={[colors.accent]} />}
          ListEmptyComponent={<Text style={[type.bodyMd, styles.muted, styles.empty]}>{`No games match "${query.trim()}".`}</Text>}
        />
      )}

      <BottomNav active="play" />
    </SafeAreaView>
  );
}

const GameCard = memo(function GameCard({ game }: { game: CatalogGame }) {
  const reason = game.unplayable; // FR-005
  return (
    <View style={[styles.card, reason ? styles.cardOff : null]}>
      <GameThumb uri={game.thumbnail} title={game.title} style={styles.thumb} />
      <View style={styles.cardBody}>
        <Text style={[type.titleLg, { color: colors.text }]}>{game.title}</Text>
        {game.description ? (
          <Text style={[type.bodySm, styles.muted]} numberOfLines={2}>
            {game.description.trim()}
          </Text>
        ) : null}
        <View style={styles.statsPanel}>
          <View style={styles.statCell}>
            <Text style={[type.labelSm, styles.muted]}>Platform</Text>
            <Text style={[type.monoMd, { color: colors.text }]}>{game.platform}</Text>
          </View>
          <View style={styles.statCell}>
            <Text style={[type.labelSm, styles.muted]}>Top Player</Text>
            <Text style={[type.monoMd, { color: colors.primary }]} numberOfLines={1}>
              {game.top ? formatScore(game.top.score) : '–'}
            </Text>
            {game.top ? (
              <Text style={[type.labelSm, styles.muted]} numberOfLines={1}>
                {game.top.name}
              </Text>
            ) : null}
          </View>
        </View>
        {reason ? (
          <Text style={[type.bodySm, { color: colors.warn }]}>Not playable in the app: {reason}</Text>
        ) : (
          <Button
            title="Free Play"
            icon="play"
            onPress={() => router.push({ pathname: '/play/[slug]', params: { slug: game.slug } })}
          />
        )}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  muted: { color: colors.muted },
  header: { paddingHorizontal: 16, paddingTop: 16, gap: 4 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    minHeight: 48,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceLow,
    paddingHorizontal: 16,
  },
  searchInput: { flex: 1, color: colors.text, paddingVertical: 10 },
  chips: { gap: 8, paddingVertical: 12 },
  chip: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceLow,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 16 },
  err: { color: colors.bad, textAlign: 'center' },
  list: { paddingHorizontal: 16, paddingBottom: 24, gap: 16 },
  empty: { textAlign: 'center', marginTop: 32 },
  card: { backgroundColor: colors.surfaceLow, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  cardOff: { opacity: 0.55 },
  thumb: { width: '100%', aspectRatio: 16 / 9 },
  cardBody: { padding: 16, gap: 8 },
  statsPanel: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceLowest,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 12,
    marginVertical: 4,
  },
  statCell: { flex: 1, gap: 2 },
});
