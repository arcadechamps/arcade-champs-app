// Implements: FR-070 (design badges and chips).
import { StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from './Icon';
import { colors, radius, type } from './theme';

const TONES = {
  blue: { bg: colors.accent, fg: colors.onAccent },
  magenta: { bg: colors.magenta, fg: colors.onMagenta },
  success: { bg: 'rgba(16,185,129,0.15)', fg: colors.good },
  neutral: { bg: colors.surfaceHighest, fg: colors.muted },
} as const;

export function Badge({ label, tone = 'blue', icon }: { label: string; tone?: keyof typeof TONES; icon?: IconName }) {
  const t = TONES[tone];
  return (
    <View style={[styles.badge, { backgroundColor: t.bg }]}>
      {icon ? <Icon name={icon} size={12} color={t.fg} /> : null}
      <Text style={[type.labelSm, { color: t.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
});
