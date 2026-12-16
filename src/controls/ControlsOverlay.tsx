// Implements: FR-021, FR-023 (Stage 2 native overlay). Multi-touch via raw touches + hit testing.
import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, Text, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { faceLabel, type ButtonId, type ResolvedKeymap, type System } from './keymap';
import { getLayout } from './layouts';
import { placeButtons, type PlayArea } from './placement';
import { createTouchTracker, type TouchResult } from './touchTracker';
import { colors } from '@/ui/theme';

export interface ControlsOverlayProps {
  system: System;
  keymap: ResolvedKeymap;
  area: PlayArea;
  /** When false (session ended, app inactive) all held buttons are released and touches are ignored. */
  enabled: boolean;
  onPress: (id: ButtonId) => void;
  onRelease: (id: ButtonId) => void;
}

export function ControlsOverlay({ system, keymap, area, enabled, onPress, onRelease }: ControlsOverlayProps) {
  const placed = useMemo(
    () => placeButtons(getLayout(system), area).filter((b) => keymap.buttons[b.id]),
    [system, keymap, area],
  );
  const tracker = useMemo(() => createTouchTracker(placed), [placed]);
  const [, bump] = useState(0);
  const origin = useRef({ x: 0, y: 0 });
  const rootRef = useRef<ComponentRef<typeof View>>(null);
  const cb = useRef({ onPress, onRelease });
  useEffect(() => {
    cb.current = { onPress, onRelease };
  });

  const apply = (r: TouchResult) => {
    if (!r.press.length && !r.release.length) return;
    r.release.forEach((id) => cb.current.onRelease(id));
    r.press.forEach((id) => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      cb.current.onPress(id);
    });
    bump((n) => n + 1);
  };

  useEffect(() => {
    if (!enabled) tracker.cancelAll().release.forEach((id) => cb.current.onRelease(id));
  }, [enabled, tracker]);

  useEffect(() => () => {
    tracker.cancelAll().release.forEach((id) => cb.current.onRelease(id));
  }, [tracker]);

  const onLayout = (_e: LayoutChangeEvent) => {
    rootRef.current?.measureInWindow((x, y) => {
      origin.current = { x, y };
    });
  };

  const handle = (kind: 'start' | 'move' | 'end') => (e: GestureResponderEvent) => {
    if (!enabled) return;
    for (const t of e.nativeEvent.changedTouches) {
      const x = t.pageX - origin.current.x;
      const y = t.pageY - origin.current.y;
      apply(kind === 'start' ? tracker.start(t.identifier as unknown as number, x, y)
        : kind === 'move' ? tracker.move(t.identifier as unknown as number, x, y)
        : tracker.end(t.identifier as unknown as number));
    }
  };

  const held = enabled ? tracker.held() : [];

  return (
    <View ref={rootRef} pointerEvents="box-none" style={StyleSheet.absoluteFill} onLayout={onLayout}>
      {placed.map((b) => (
        <View
          key={b.id}
          onTouchStart={handle('start')}
          onTouchMove={handle('move')}
          onTouchEnd={handle('end')}
          onTouchCancel={handle('end')}
          style={[
            styles.btn,
            {
              left: b.cx - b.size / 2 - 6,
              top: b.cy - b.size / 2 - 6,
              width: b.size + 12,
              height: b.size + 12,
            },
          ]}
        >
          <View
            pointerEvents="none"
            style={[
              styles.face,
              { width: b.size, height: b.size, borderRadius: b.size / 2 },
              held.includes(b.id) && { backgroundColor: 'rgba(86,61,228,0.75)' },
            ]}
          >
            <Text style={styles.label} numberOfLines={1}>{faceLabel(b.id, b.label, keymap)}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  btn: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  face: { backgroundColor: 'rgba(20,20,24,0.55)', borderWidth: 2, borderColor: 'rgba(255,255,255,0.35)', alignItems: 'center', justifyContent: 'center' },
  label: { color: colors.text, fontWeight: '700', fontSize: 14 },
});
