// Implements: FR-072 (dashboard lists active games from the FR-003 source), FR-079 (shared catalogue), FR-080 (artwork), FR-081 (top scores),
// FR-054 (recovered-session notice), FR-060 (sign-up check still reachable), FR-070. Contest cards are left out until Q9 and Q11 (FR-074).
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatScore } from '@/lib/catalog';
import { useCatalog, type CatalogGame } from '@/lib/catalogStore';
import { recoverInterruptedSession } from '@/session/recoveryStore';
import { AppHeader } from '@/ui/AppHeader';
import { Badge } from '@/ui/Badge';
import { BottomNav } from '@/ui/BottomNav';
import { Button } from '@/ui/Button';
import { GameThumb } from '@/ui/GameThumb';
import { Icon } from '@/ui/Icon';
import { colors, fonts, radius, type } from '@/ui/theme';

const POPULAR_COUNT = 8;

const openGame = (slug: string) => router.push({ pathname: '/play/[slug]', params: { slug } });

/** Games with a recorded top score first (highest first), then the rest in title order. */
function rankPopular(games: CatalogGame[]): CatalogGame[] {
  return games
    .filter((g) => g.playable)
    .sort((a, b) => (b.top?.score ?? -1) - (a.top?.score ?? -1));
}

export default function Dashboard() {
  const { games, loading, error, refresh } = useCatalog();
  const [recovered, setRecovered] = useState<string | null>(null);

  useEffect(() => {
    recoverInterruptedSession().then(setRecovered).catch(() => undefined);
  }, []);

  const popular = useMemo(() => rankPopular(games ?? []), [games]);
  const featured = popular[0];
  const playableCount = popular.length;
  const topScore = popular.reduce((max, g) => Math.max(max, g.top?.score ?? 0), 0);

  return (
    <SafeAreaView style={styles.wrap} edges={['top', 'left', 'right']}>
      <AppHeader />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={loading && !!games} onRefresh={refresh} tintColor={colors.accent} colors={[colors.accent]} />}
      >
        {recovered ? <Text style={[type.bodySm, styles.notice]}>Recovered an interrupted session. Log saved as {recovered}.</Text> : null}

        <View style={styles.hero}>
          <View style={styles.badges}>
            <Badge label="Free Play" tone="blue" icon="bolt" />
            <Badge label="Anti-Cheat" tone="success" icon="shield" />
          </View>
          <Text style={[type.displayMobile, styles.heroTitle]}>Play Fun{'\n'}Arcade Games</Text>
          <Text style={[type.bodyMd, styles.muted]}>Play classic retro titles, chase the top scores and practise for free.</Text>
          <View style={styles.heroActions}>
            <Button title="View Games" iconAfter="arrowRight" onPress={() => router.replace('/free-play')} style={styles.flex} />
            <Button
              title="Quick Play"
              kind="secondary"
              disabled={!popular.length}
              onPress={() => openGame(popular[Math.floor(Math.random() * popular.length)].slug)}
              style={styles.flex}
            />
          </View>
        </View>

        <View style={styles.stats}>
          <Stat label="Free Games" value={games ? String(playableCount) : '–'} accent={colors.primary} />
          <Stat label="Top High Score" value={topScore ? formatScore(topScore) : '–'} accent={colors.text} />
        </View>

        {error && !games ? (
          <View style={styles.errorBox}>
            <Text style={[type.bodyMd, styles.muted]}>Could not load games. {error}</Text>
            <Button title="Retry" kind="secondary" onPress={refresh} />
          </View>
        ) : null}

        {featured ? (
          <>
            <SectionHeader title="Featured Game" action="All Games" onAction={() => router.replace('/free-play')} />
            <FeaturedCard game={featured} />
          </>
        ) : !games ? (
          <View style={[styles.skeleton, { height: 300 }]} />
        ) : null}

        <SectionHeader title="Popular Free Play" action="Browse All" onAction={() => router.replace('/free-play')} />
        {games ? (
          popular.length === 0 ? (
            <Text style={[type.bodyMd, styles.muted]}>No playable games yet.</Text>
          ) : (
            <FlatList
              horizontal
              data={popular.slice(0, POPULAR_COUNT)}
              keyExtractor={(g) => g.id}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.carousel}
              renderItem={({ item }) => <MiniCard game={item} />}
            />
          )
        ) : (
          <View style={styles.carousel}>
            <View style={[styles.skeleton, styles.mini]} />
          </View>
        )}

        <Pressable accessibilityRole="button" onPress={() => router.push('/signup-check')} style={styles.link}>
          <Text style={[type.labelLg, { color: colors.primary }]}>Sign-up check</Text>
        </Pressable>
      </ScrollView>

      <BottomNav active="home" />
    </SafeAreaView>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[type.labelSm, styles.muted]}>{label}</Text>
      <Text style={[type.headlineMd, { fontFamily: fonts.monoSemi, color: accent }]}>{value}</Text>
    </View>
  );
}

function SectionHeader({ title, action, onAction }: { title: string; action: string; onAction: () => void }) {
  return (
    <View style={styles.sectionRow}>
      <Text style={[type.titleLg, { color: colors.text }]} accessibilityRole="header">
        {title}
      </Text>
      <Pressable accessibilityRole="button" onPress={onAction} hitSlop={12} style={styles.sectionAction}>
        <Text style={[type.labelMd, { color: colors.primary }]}>{action}</Text>
        <Icon name="chevronRight" size={14} color={colors.primary} />
      </Pressable>
    </View>
  );
}

function FeaturedCard({ game }: { game: CatalogGame }) {
  return (
    <View style={styles.card}>
      <View>
        <GameThumb uri={game.thumbnail} title={game.title} style={styles.featuredThumb} />
        <View style={styles.thumbBadges}>
          <Badge label={game.platform} tone="neutral" />
          {game.top ? <Badge label={`Top ${formatScore(game.top.score)}`} tone="magenta" /> : null}
        </View>
      </View>
      <View style={styles.cardBody}>
        <Text style={[type.titleLg, { color: colors.text }]}>{game.title}</Text>
        {game.description ? (
          <Text style={[type.bodySm, styles.muted]} numberOfLines={2}>
            {game.description.trim()}
          </Text>
        ) : null}
        <View style={styles.metaRow}>
          <Text style={[type.monoSm, styles.muted]}>Free · No sign-in</Text>
          {game.top ? <Text style={[type.monoSm, { color: colors.primary }]} numberOfLines={1}>{game.top.name}</Text> : null}
        </View>
        <Button title="Free Play" icon="play" onPress={() => openGame(game.slug)} />
      </View>
    </View>
  );
}

function MiniCard({ game }: { game: CatalogGame }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Play ${game.title}`}
      onPress={() => openGame(game.slug)}
      style={({ pressed }) => [styles.mini, pressed && { opacity: 0.85 }]}
    >
      <GameThumb uri={game.thumbnail} title={game.title} style={styles.miniThumb} />
      <View style={styles.miniBody}>
        <Text style={[type.labelLg, { color: colors.text }]} numberOfLines={1}>
          {game.title}
        </Text>
        <Text style={[type.labelSm, { color: colors.primary }]}>Free Play</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 32, gap: 16 },
  flex: { flex: 1 },
  muted: { color: colors.muted },
  notice: { color: colors.warn },
  hero: { backgroundColor: colors.surfaceLow, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, padding: 20, gap: 12 },
  badges: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  heroTitle: { color: colors.text },
  heroActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  stats: { flexDirection: 'row', gap: 12 },
  stat: { flex: 1, backgroundColor: colors.surfaceLow, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 4 },
  errorBox: { gap: 10 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  sectionAction: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 44, justifyContent: 'center' },
  card: { backgroundColor: colors.surfaceLow, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  featuredThumb: { width: '100%', aspectRatio: 16 / 9 },
  thumbBadges: { position: 'absolute', top: 12, left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between' },
  cardBody: { padding: 16, gap: 8 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginBottom: 4 },
  carousel: { gap: 12, paddingRight: 16 },
  mini: { width: 168, backgroundColor: colors.surfaceLow, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  miniThumb: { width: '100%', aspectRatio: 16 / 10 },
  miniBody: { padding: 10, gap: 2 },
  skeleton: { backgroundColor: colors.surfaceLow, borderRadius: radius.xl, height: 150 },
  link: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
