// Implements: FR-070 (design icons). SF Symbols on iOS, Material Symbols on Android, both from expo-symbols (plan 11.5a).
import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';
import type { ColorValue, StyleProp, ViewStyle } from 'react-native';
import { colors } from './theme';

type SymbolName = ComponentProps<typeof SymbolView>['name'];

const ICONS = {
  home: { ios: 'house.fill', android: 'home', web: 'home' },
  freePlay: { ios: 'gamecontroller.fill', android: 'sports_esports', web: 'sports_esports' },
  contests: { ios: 'trophy.fill', android: 'emoji_events', web: 'emoji_events' },
  rankings: { ios: 'chart.bar.fill', android: 'leaderboard', web: 'leaderboard' },
  play: { ios: 'play.fill', android: 'play_arrow', web: 'play_arrow' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  shield: { ios: 'checkmark.shield.fill', android: 'verified_user', web: 'verified_user' },
  arrowRight: { ios: 'arrow.right', android: 'arrow_forward', web: 'arrow_forward' },
  chevronRight: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  bolt: { ios: 'bolt.fill', android: 'bolt', web: 'bolt' },
  timer: { ios: 'timer', android: 'timer', web: 'timer' },
  controller: { ios: 'gamecontroller', android: 'stadia_controller', web: 'stadia_controller' },
} satisfies Record<string, SymbolName>;

export type IconName = keyof typeof ICONS;

export function Icon({
  name,
  size = 20,
  color = colors.text,
  style,
}: {
  name: IconName;
  size?: number;
  color?: ColorValue;
  style?: StyleProp<ViewStyle>;
}) {
  return <SymbolView name={ICONS[name]} size={size} tintColor={color} style={style} accessibilityElementsHidden importantForAccessibility="no" />;
}
