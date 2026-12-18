// Implements: FR-075 (Rankings visual only, clearly marked test data, no live read), FR-077 (portrait layout), FR-078 (48 pt targets), FR-070 (design layout).
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatScore } from '@/lib/catalog';
import { AppHeader } from '@/ui/AppHeader';
import { Badge } from '@/ui/Badge';
import { BottomNav } from '@/ui/BottomNav';
import { TEST_RANKINGS } from '@/ui/fixtures/rankings';
import { colors, radius, type } from '@/ui/theme';

export default function Rankings() {
  return (
    <SafeAreaView style={styles.wrap} edges={['top', 'left', 'right']}>
      <AppHeader />
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.titleRow}>
          <Text style={[type.headlineLg, { color: colors.text }]} accessibilityRole="header">
            Rankings
          </Text>
          <Badge label="TEST DATA" tone="magenta" />
        </View>
        <Text style={[type.bodySm, styles.muted]}>Sample scores for layout only. Nothing on this screen is live.</Text>

        {TEST_RANKINGS.map((r) => (
          <View key={r.rank} style={styles.row}>
            <Text style={[type.monoMd, { color: colors.primary, width: 44 }]}>{`#${r.rank}`}</Text>
            <View style={styles.grow}>
              <Text style={[type.titleMd, { color: colors.text }]}>{r.player}</Text>
              <Text style={[type.bodySm, styles.muted]}>{r.game}</Text>
            </View>
            <Text style={[type.monoMd, { color: colors.text }]}>{`${formatScore(r.score)} pts`}</Text>
          </View>
        ))}
      </ScrollView>
      <BottomNav active="rankings" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 16, gap: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  muted: { color: colors.muted },
  grow: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceLowest,
  },
});
