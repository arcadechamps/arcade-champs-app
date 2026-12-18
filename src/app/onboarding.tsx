// Implements: FR-076 (three screens, first launch only, skippable, no sign-in), FR-070 (design artwork), FR-078 (48 pt targets).
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { markOnboardingSeen } from '@/onboarding/seen';
import { ONBOARDING_STEPS } from '@/onboarding/steps';
import { Button } from '@/ui/Button';
import { colors, radius, type } from '@/ui/theme';

const ART = [
  require('../../assets/images/brand/onboarding-1.jpg'),
  require('../../assets/images/brand/onboarding-2.jpg'),
  require('../../assets/images/brand/onboarding-3.jpg'),
];

export default function Onboarding() {
  const [index, setIndex] = useState(0);
  const step = ONBOARDING_STEPS[index];
  const last = index === ONBOARDING_STEPS.length - 1;

  const finish = async () => {
    await markOnboardingSeen(); // never throws (FR-076)
    router.replace('/dashboard');
  };

  return (
    <SafeAreaView style={styles.wrap}>
      <View style={styles.top}>
        <Text style={[type.monoSm, styles.counter]}>{step.counter}</Text>
        <Pressable accessibilityRole="button" onPress={finish} style={styles.skip} hitSlop={8}>
          <Text style={[type.labelLg, { color: colors.primary }]}>Skip</Text>
        </Pressable>
      </View>

      <View style={styles.body}>
        <View style={styles.artFrame}>
          <Image
            source={ART[index]}
            style={styles.art}
            contentFit="cover"
            transition={200}
            accessibilityLabel={`Illustration for step ${index + 1}`}
          />
        </View>
        <View style={styles.copy}>
          <Text style={[type.headlineLg, styles.title]} accessibilityRole="header">
            {step.title}
          </Text>
          <Text style={[type.bodyMd, styles.text]}>{step.body}</Text>
        </View>
      </View>

      <View style={styles.dots} accessibilityLabel={`Step ${index + 1} of ${ONBOARDING_STEPS.length}`}>
        {ONBOARDING_STEPS.map((s, i) => (
          <View key={s.counter} style={[styles.dot, i === index && styles.dotOn]} />
        ))}
      </View>

      {last ? (
        <Button title="Start Playing" icon="play" onPress={finish} style={styles.primary} />
      ) : (
        <Button title="Next" iconAfter="arrowRight" onPress={() => setIndex((i) => i + 1)} style={styles.primary} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 16, paddingBottom: 16 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  counter: { color: colors.muted },
  skip: { minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'flex-end' },
  body: { flex: 1, justifyContent: 'center', gap: 24, paddingVertical: 8 },
  // Fills the space left above the copy, so small phones shrink the art instead of overlapping the text (FR-077).
  artFrame: {
    flexShrink: 1,
    width: '100%',
    aspectRatio: 1.1,
    maxHeight: 380,
    minHeight: 160,
    alignSelf: 'center',
    borderRadius: radius.xxl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceLowest,
    overflow: 'hidden',
  },
  art: { flex: 1 },
  copy: { gap: 10, paddingHorizontal: 8 },
  title: { color: colors.text, textAlign: 'center' },
  text: { color: colors.muted, textAlign: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 8, marginBottom: 16 },
  dot: { width: 8, height: 6, borderRadius: 3, backgroundColor: colors.surfaceHighest },
  dotOn: { backgroundColor: colors.accent, width: 24 },
  primary: { minHeight: 52 },
});
