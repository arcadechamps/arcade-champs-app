// Implements: FR-070 (design header: emblem, name, Play Now pill), FR-078.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from './Icon';
import { colors, fonts, radius, type } from './theme';

export const EMBLEM = require('../../assets/images/brand/emblem.jpg');

export function AppHeader() {
  return (
    <View style={styles.bar}>
      <View style={styles.brand}>
        <Image source={EMBLEM} style={styles.emblem} accessibilityLabel="Arcade Champs" />
        <Text style={[type.titleLg, { fontFamily: fonts.display, color: colors.text }]}>Arcade Champs</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Play Now"
        hitSlop={8}
        onPress={() => router.replace('/free-play')}
        style={({ pressed }) => [styles.pill, pressed && { opacity: 0.85 }]}
      >
        <Icon name="play" size={14} color={colors.onAccent} />
        <Text style={[type.labelMd, { color: colors.onAccent }]}>Play Now</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: colors.surfaceLowest,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  emblem: { width: 32, height: 32, borderRadius: radius.sm, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 32,
    paddingHorizontal: 12,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
  },
});
