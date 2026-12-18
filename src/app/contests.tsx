// Implements: FR-074 (Contests visual only, entry disabled, neutral copy), FR-077 (portrait layout), FR-078 (48 pt targets), FR-070 (design layout).
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppHeader } from '@/ui/AppHeader';
import { Badge } from '@/ui/Badge';
import { BottomNav } from '@/ui/BottomNav';
import { Button } from '@/ui/Button';
import { TEST_CONTESTS } from '@/ui/fixtures/contests';
import { colors, radius, type } from '@/ui/theme';

export default function Contests() {
  return (
    <SafeAreaView style={styles.wrap} edges={['top', 'left', 'right']}>
      <AppHeader />
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={[type.headlineLg, { color: colors.text }]} accessibilityRole="header">
          Contests
        </Text>
        <Text style={[type.bodySm, styles.muted]}>Test contests are shown for layout only. Entry is not open yet.</Text>

        {TEST_CONTESTS.map((c) => (
          <View key={c.id} style={styles.card}>
            <Badge label="TEST" tone="neutral" />
            <Text style={[type.titleLg, { color: colors.text }]}>{c.title}</Text>
            <Text style={[type.bodySm, styles.muted]}>{`${c.game} · ${c.duration}`}</Text>
            <Button title="Not open yet" disabled onPress={() => undefined} />
          </View>
        ))}
      </ScrollView>
      <BottomNav active="contests" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 16, gap: 14 },
  muted: { color: colors.muted },
  card: {
    gap: 10,
    padding: 16,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceLowest,
  },
});
