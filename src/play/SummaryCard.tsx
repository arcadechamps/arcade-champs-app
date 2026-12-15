// Implements: FR-054, FR-055, FR-033 (shows the score reader result next to the screenshot).
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { PlayResult } from './usePlaySession';
import { Button } from '@/ui/Button';
import { colors } from '@/ui/theme';

const statusColor = { pass: colors.good, fail: colors.bad, 'n/a': colors.muted } as const;

export function SummaryCard({ result, onShare, onDone }: { result: PlayResult; onShare: () => void; onDone: () => void }) {
  const { log, marks, finalShot } = result;
  const s = log.summary;
  const flagged = log.screenshots.filter((x) => x.flaggedBlank);
  return (
    <ScrollView contentContainerStyle={styles.wrap}>
      <View style={styles.card}>
        <Text style={styles.title}>Session {log.endReason}</Text>
        <Text style={styles.sub}>
          {log.config.gameSlug} · {log.config.mode} · stage {log.config.controlStage} · {log.frames.length} frame samples
        </Text>

        <View style={styles.grid}>
          <Stat label="Avg fps" value={s.avgFps.toFixed(1)} />
          <Stat label="1% low" value={s.p1LowFps.toFixed(1)} />
          <Stat label="Stalls >1 s" value={String(s.stallsOver1s)} />
          <Stat label="Delay p50 / p95" value={`${s.delayP50.toFixed(0)} / ${s.delayP95.toFixed(0)} ms`} />
          <Stat label="Load" value={log.timing.tapToReadyMs != null ? `${(log.timing.tapToReadyMs / 1000).toFixed(1)} s` : '—'} />
          <Stat label="Battery used" value={s.batteryDeltaPct != null ? `${s.batteryDeltaPct.toFixed(1)} %` : '—'} />
          <Stat label="Score reader" value={log.score.reader != null ? String(log.score.reader) : log.score.error ? 'error' : '—'} />
          <Stat label="Focus events" value={String(log.focusEvents.length)} />
        </View>

        {marks.map((m) => (
          <Text key={m.id} style={[styles.mark, { color: statusColor[m.status] }]}>
            {m.id} {m.label}: {m.status.toUpperCase()} — {m.detail}
          </Text>
        ))}
        {flagged.length > 0 && <Text style={[styles.mark, { color: colors.warn }]}>Blank or suspect screenshots: {flagged.map((f) => f.index).join(', ')}</Text>}
        {log.errors.length > 0 && <Text style={[styles.mark, { color: colors.warn }]}>{log.errors.length} error(s) logged, first: {log.errors[0].code} {log.errors[0].message}</Text>}

        {finalShot ? <Image source={{ uri: finalShot }} style={styles.shot} resizeMode="contain" /> : null}

        <View style={styles.row}>
          <Button title="Share log file" onPress={onShare} style={styles.flex} />
          <Button title="Done" kind="ghost" onPress={onDone} style={styles.flex} />
        </View>
        <Text style={styles.note}>Saved as {result.file?.name ?? 'not saved'}. In-app marks are a guide; the results table needs the video and control checks.</Text>
      </View>
    </ScrollView>
  );
}

const Stat = ({ label, value }: { label: string; value: string }) => (
  <View style={styles.stat}>
    <Text style={styles.statValue}>{value}</Text>
    <Text style={styles.statLabel}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  wrap: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg, padding: 16 },
  card: { width: 720, maxWidth: '100%', backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.border, padding: 18 },
  title: { color: colors.text, fontSize: 20, fontWeight: '700', textTransform: 'capitalize' },
  sub: { color: colors.muted, marginTop: 4, marginBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  stat: { width: '24%', minWidth: 120, backgroundColor: colors.bg, borderRadius: 10, padding: 10 },
  statValue: { color: colors.text, fontSize: 16, fontWeight: '700' },
  statLabel: { color: colors.muted, fontSize: 11, marginTop: 2 },
  mark: { fontSize: 12, marginTop: 4 },
  shot: { width: '100%', height: 160, marginTop: 10, backgroundColor: '#000' },
  row: { flexDirection: 'row', gap: 10, marginTop: 14 },
  flex: { flex: 1 },
  note: { color: colors.muted, fontSize: 11, marginTop: 10 },
});
