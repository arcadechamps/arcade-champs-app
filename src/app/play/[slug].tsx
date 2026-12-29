// Implements: FR-010 to FR-018, FR-021, FR-024, FR-030 to FR-034, FR-054, FR-055, FR-112 (screen composition).
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Alert, BackHandler, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { ControlsOverlay } from '@/controls/ControlsOverlay';
import { resolveKeymap, systemForCore, type ButtonId } from '@/controls/keymap';
import { getCachedGame } from '@/lib/catalogStore';
import { fetchGame, type Game } from '@/lib/games';
import { ownGameFor } from '@/lib/ownGames';
import { unplayableReason } from '@/lib/playable';
import { shareLog } from '@/metrics/saveLog';
import { SummaryCard } from '@/play/SummaryCard';
import { useDeviceLock } from '@/play/useDeviceLock';
import { usePlaySession } from '@/play/usePlaySession';
import { Button } from '@/ui/Button';
import { colors } from '@/ui/theme';

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export default function PlayScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const [game, setGame] = useState<Game | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const webRef = useRef<ComponentRef<typeof WebView>>(null);
  const own = game ? ownGameFor(game) : null;
  // FR-010, FR-011, FR-112: awake while mounted, turned once the game is known; skipped on web
  useDeviceLock(game ? (own?.orientation ?? 'landscape') : null);
  const play = usePlaySession(game, null, webRef);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    // FR-079: reuse the shared catalogue; only ask the network when the game is not cached.
    const cached = getCachedGame(String(slug));
    (cached ? Promise.resolve<Game | null>(cached) : fetchGame(String(slug)))
      .then((g) => {
        if (!g) return setLoadError('Game not found or not active.');
        const reason = unplayableReason(g); // FR-005
        if (reason) return setLoadError(`${g.title} cannot be played in the app: ${reason}.`);
        setGame(g);
      })
      .catch((e) => setLoadError(String(e)));
  }, [slug]);

  const keymap = useMemo(() => (game ? resolveKeymap({ slug: game.slug, core: game.core, keymapping: game.keymapping }) : null), [game]);
  const system = game ? systemForCore(game.core) : null;
  const sessionLive = play.phase === 'loading' || play.phase === 'playing' || play.phase === 'ending';

  // FR-024 (amended 18 Dec 2026): no choice step. The session starts as soon as the game is ready, once per visit.
  const autoStarted = useRef(false);
  const startPlay = play.start;
  useEffect(() => {
    if (game && keymap && play.phase === 'setup' && !autoStarted.current) {
      autoStarted.current = true;
      void startPlay();
    }
  }, [game, keymap, play.phase, startPlay]);

  const leave = useCallback(() => router.back(), []);

  // FR-017: confirm before leaving a live session
  const confirmExit = useCallback(() => {
    if (!sessionLive) {
      leave();
      return true;
    }
    Alert.alert('End this session?', 'It will be logged as abandoned.', [
      { text: 'Keep playing', style: 'cancel' },
      { text: 'End session', style: 'destructive', onPress: () => void play.exit() },
    ]);
    return true;
  }, [leave, play, sessionLive]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', confirmExit);
    return () => sub.remove();
  }, [confirmExit]);

  const press = (type: 'input:press' | 'input:release') => (id: ButtonId) => {
    const kd = keymap?.buttons[id];
    if (!kd) return;
    play.send(type, { button: id, key: kd.key, code: kd.code, keyCode: kd.keyCode, synthetic: true });
  };

  if (loadError) return <Centered text={loadError} action={<Button title="Back" onPress={leave} />} />;
  if (!game || !keymap || play.phase === 'setup') return <View style={styles.center}><ActivityIndicator color={colors.accent} /></View>;

  if (play.phase === 'summary' && play.result) {
    return (
      <SummaryCard
        result={play.result}
        onShare={() => play.result?.file && void shareLog(play.result.file)}
        onDone={leave}
      />
    );
  }

  if (play.phase === 'error') {
    return (
      <Centered
        text={play.error ?? 'Something went wrong.'}
        action={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Retry" onPress={() => void play.start()} />
            <Button title="Back" kind="ghost" onPress={leave} />
          </View>
        }
      />
    );
  }

  return (
    <View style={[styles.play, own ? { paddingBottom: insets.bottom } : null]}>
      {own ? (
        // FR-112: our games draw their own score and pause button along the top edge, so Exit gets its own row.
        <View style={[styles.header, { paddingTop: insets.top }]}>
          <Button title="Exit" kind="ghost" onPress={confirmExit} style={styles.headerExit} />
          <Text style={styles.hud}>
            {mmss(play.remaining)}
            {play.ending ? '  ending…' : ''}
          </Text>
        </View>
      ) : null}
      {play.url ? (
        <WebView
          key={play.runKey}
          ref={webRef}
          source={{ uri: play.url }}
          style={styles.web}
          injectedJavaScriptBeforeContentLoaded={play.injectedBefore}
          onMessage={play.onMessage}
          onShouldStartLoadWithRequest={play.shouldStart}
          onError={(e) => play.logError('webview_error', e.nativeEvent.description)}
          onHttpError={(e) => play.logError('http_error', `${e.nativeEvent.statusCode} ${e.nativeEvent.url}`)}
          onRenderProcessGone={() => play.logError('webview_process_gone', 'Android render process gone')}
          onContentProcessDidTerminate={() => play.logError('webview_process_gone', 'iOS content process terminated')}
          javaScriptEnabled
          domStorageEnabled
          setSupportMultipleWindows={false}
          allowFileAccess={false}
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          bounces={false}
          scrollEnabled={false}
          overScrollMode="never"
          androidLayerType="hardware"
          originWhitelist={['https://*', 'http://localhost*']}
        />
      ) : null}

      {play.phase === 'loading' ? (
        <View style={styles.loading} pointerEvents="none">
          <ActivityIndicator color={colors.accent} />
          <Text style={styles.hud}>Loading {game.title}…</Text>
        </View>
      ) : null}

      {play.options.stage === 2 && system ? (
        <ControlsOverlay
          system={system}
          keymap={keymap}
          area={{ width, height, insets }}
          enabled={play.phase === 'playing'}
          onPress={press('input:press')}
          onRelease={press('input:release')}
        />
      ) : null}

      {own ? null : (
        <>
          <View style={[styles.bar, { top: insets.top + 4, left: insets.left + 8 }]} pointerEvents="box-none">
            <Button title="Exit" kind="ghost" onPress={confirmExit} style={styles.exit} />
          </View>
          <View style={[styles.chip, { top: insets.top + 6, right: insets.right + 8 }]} pointerEvents="none">
            <Text style={styles.hud}>
              {mmss(play.remaining)}
              {play.liveFps != null ? `  ${play.liveFps.toFixed(0)} fps` : ''}
              {play.ending ? '  ending…' : ''}
            </Text>
          </View>
        </>
      )}
    </View>
  );
}

function Centered({ text, action }: { text: string; action: React.ReactNode }) {
  return (
    <View style={styles.center}>
      <Text style={styles.err}>{text}</Text>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  play: { flex: 1, backgroundColor: '#000' },
  web: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 20 },
  err: { color: colors.text, textAlign: 'center', fontSize: 15 },
  loading: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 8 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, backgroundColor: '#070c1a' },
  headerExit: { minHeight: 44, paddingHorizontal: 12 },
  bar: { position: 'absolute' },
  exit: { minHeight: 36, paddingHorizontal: 12, backgroundColor: 'rgba(0,0,0,0.45)' },
  chip: { position: 'absolute', backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  hud: { color: colors.text, fontVariant: ['tabular-nums'], fontSize: 13 },
});
