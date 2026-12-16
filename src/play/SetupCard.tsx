// Implements: FR-024 (choose stage before a session), FR-056 (metrics switch).
import { StyleSheet, Switch, Text, View } from 'react-native';
import type { RunOptions } from './usePlaySession';
import { Button } from '@/ui/Button';
import { colors } from '@/ui/theme';

export function SetupCard({
  title, options, onChange, onStart, onExit, scored, mode,
}: {
  title: string;
  options: RunOptions;
  onChange: (o: RunOptions) => void;
  onStart: () => void;
  onExit: () => void;
  scored: boolean;
  mode: 'frame' | 'hosted';
}) {
  return (
    <View style={styles.wrap}>
      <View style={styles.card}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.sub}>
          {mode} mode · {scored ? 'test contest session' : 'practice (no session row, no upload)'}
        </Text>

        <Text style={styles.label}>Controls</Text>
        <View style={styles.row}>
          <Button title="Stage 1: built-in gamepad" kind={options.stage === 1 ? 'primary' : 'ghost'} onPress={() => onChange({ ...options, stage: 1 })} style={styles.flex} />
          <Button title="Stage 2: native overlay" kind={options.stage === 2 ? 'primary' : 'ghost'} onPress={() => onChange({ ...options, stage: 2 })} style={styles.flex} />
        </View>

        <View style={[styles.row, { justifyContent: 'space-between', marginTop: 12 }]}>
          <Text style={styles.label}>Collect frame and delay samples</Text>
          <Switch value={options.metricsOn} onValueChange={(v) => onChange({ ...options, metricsOn: v })} />
        </View>

        <View style={[styles.row, { marginTop: 16 }]}>
          <Button title="Back" kind="ghost" onPress={onExit} style={styles.flex} />
          <Button title="Start session" onPress={onStart} style={styles.flex} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  card: { width: 520, maxWidth: '92%', backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.border, padding: 18 },
  title: { color: colors.text, fontSize: 20, fontWeight: '700' },
  sub: { color: colors.muted, marginTop: 4, marginBottom: 14 },
  label: { color: colors.text, fontWeight: '600', marginBottom: 6 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  flex: { flex: 1 },
});
