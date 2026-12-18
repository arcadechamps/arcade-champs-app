// Implements: FR-077 (menu layout, 48 pt touch targets, safe bottom area), FR-070 (design tab bar with icons).
// Four tabs in plan 11.1 order: Home, Free Play, Contests, Rankings (FR-077). Contests and Rankings are visual only (FR-074, FR-075).
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, type IconName } from './Icon';
import { colors, type } from './theme';

export type NavKey = 'home' | 'play' | 'contests' | 'rankings';

const ITEMS: { key: NavKey; label: string; icon: IconName; href: '/dashboard' | '/free-play' | '/contests' | '/rankings' }[] = [
  { key: 'home', label: 'Home', icon: 'home', href: '/dashboard' },
  { key: 'play', label: 'Free Play', icon: 'freePlay', href: '/free-play' },
  { key: 'contests', label: 'Contests', icon: 'contests', href: '/contests' },
  { key: 'rankings', label: 'Rankings', icon: 'rankings', href: '/rankings' },
];

export function BottomNav({ active }: { active: NavKey }) {
  return (
    <SafeAreaView edges={['bottom']} style={styles.bar}>
      <View style={styles.row} accessibilityRole="tablist">
        {ITEMS.map((item) => {
          const on = item.key === active;
          const tint = on ? colors.primary : colors.muted;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="tab"
              accessibilityLabel={item.label}
              accessibilityState={{ selected: on }}
              onPress={() => {
                if (!on) router.replace(item.href);
              }}
              style={({ pressed }) => [styles.item, pressed && { opacity: 0.7 }]}
            >
              <View style={[styles.iconWrap, on && styles.iconWrapOn]}>
                <Icon name={item.icon} size={22} color={tint} />
              </View>
              <Text style={[type.labelSm, { color: tint }]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: colors.surfaceLowest, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  row: { flexDirection: 'row', paddingTop: 6, paddingBottom: 4 },
  item: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 2 },
  iconWrap: { paddingHorizontal: 16, paddingVertical: 2, borderRadius: 999 },
  iconWrapOn: { backgroundColor: 'rgba(77,142,255,0.16)' },
});
