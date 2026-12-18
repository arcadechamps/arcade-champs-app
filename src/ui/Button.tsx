// Implements: FR-070 (design buttons), FR-078 (at least 48 pt tall).
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Icon, type IconName } from './Icon';
import { colors, radius, type } from './theme';

type Kind = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  title,
  onPress,
  kind = 'primary',
  disabled,
  icon,
  iconAfter,
  style,
}: {
  title: string;
  onPress: () => void;
  kind?: Kind;
  disabled?: boolean;
  icon?: IconName;
  iconAfter?: IconName;
  style?: StyleProp<ViewStyle>;
}) {
  const fg = kind === 'primary' ? colors.onAccent : kind === 'danger' ? '#690005' : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.base,
        kind === 'primary' && { backgroundColor: colors.accent },
        kind === 'secondary' && { backgroundColor: colors.surfaceHighest },
        kind === 'ghost' && { borderWidth: 1, borderColor: colors.border },
        kind === 'danger' && { backgroundColor: colors.bad },
        disabled && styles.disabled,
        pressed && !disabled && styles.pressed,
        style,
      ]}
    >
      <View style={styles.row}>
        {icon ? <Icon name={icon} size={18} color={fg} /> : null}
        <Text style={[type.labelLg, { color: fg }]}>{title}</Text>
        {iconAfter ? <Icon name={iconAfter} size={18} color={fg} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: 48, paddingHorizontal: 16, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  disabled: { opacity: 0.45 },
});
