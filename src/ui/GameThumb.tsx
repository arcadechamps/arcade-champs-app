// Implements: FR-080. Game artwork from Supabase storage, cached in memory and on disk, with a neutral placeholder.
import { Image } from 'expo-image';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Icon } from './Icon';
import { colors } from './theme';

export function GameThumb({ uri, title, style }: { uri: string | null; title: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.wrap, style]}>
      {uri ? (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="memory-disk"
          recyclingKey={uri}
          transition={150}
          accessibilityLabel={`${title} artwork`}
        />
      ) : (
        <Icon name="controller" size={32} color={colors.outline} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.surfaceHigh, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
