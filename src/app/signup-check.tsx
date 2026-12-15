// Implements: FR-060, FR-061 (human check inside the WebView, with a system browser fallback).
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { buildAllowedOrigins, isAllowedUrl, SIGNUP_CHECK_ORIGINS } from '@/bridge/allowlist';
import { getEnv } from '@/lib/env';
import { readDevice } from '@/metrics/deviceInfo';
import { saveNote, shareLog } from '@/metrics/saveLog';
import { Button } from '@/ui/Button';
import { colors } from '@/ui/theme';

export default function SignupCheck() {
  const env = getEnv();
  const origins = useMemo(
    () => buildAllowedOrigins({ playBaseUrl: env.playBaseUrl, supabaseUrl: env.supabaseUrl, extra: [...SIGNUP_CHECK_ORIGINS] }),
    [env],
  );
  const [cause, setCause] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<string[]>([]);

  const record = async (result: 'worked' | 'failed') => {
    const file = saveNote('signup-check', { kind: 'signup-check', result, cause: cause.trim() || null, blockedNavigations: blocked, device: readDevice(), at: new Date().toISOString(), baseUrl: env.playBaseUrl });
    setSaved(file.name);
    await shareLog(file);
  };

  return (
    <SafeAreaView style={styles.wrap}>
      <View style={styles.bar}>
        <Button title="Back" kind="ghost" onPress={() => router.back()} />
        <Button title="Open in system browser" kind="ghost" onPress={() => void WebBrowser.openBrowserAsync(`${env.playBaseUrl}/signup`)} />
      </View>
      <WebView
        source={{ uri: `${env.playBaseUrl}/signup` }}
        style={styles.web}
        javaScriptEnabled
        domStorageEnabled
        setSupportMultipleWindows={false}
        originWhitelist={['https://*']}
        onShouldStartLoadWithRequest={(req) => {
          if (req.isTopFrame === false) return true;
          const ok = isAllowedUrl(req.url, origins);
          if (!ok) setBlocked((b) => [...b, req.url.slice(0, 200)].slice(-20));
          return ok;
        }}
      />
      <View style={styles.bar}>
        <TextInput style={styles.input} placeholder="If it failed, what happened?" placeholderTextColor={colors.muted} value={cause} onChangeText={setCause} />
        <Button title="Sign-up worked" onPress={() => void record('worked')} />
        <Button title="It failed" kind="danger" onPress={() => void record('failed')} />
      </View>
      {saved ? <Text style={styles.saved}>Saved {saved}</Text> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  bar: { flexDirection: 'row', gap: 8, padding: 8, alignItems: 'center' },
  web: { flex: 1 },
  input: { flex: 1, backgroundColor: colors.card, borderRadius: 10, borderWidth: 1, borderColor: colors.border, color: colors.text, paddingHorizontal: 12, minHeight: 44 },
  saved: { color: colors.muted, paddingHorizontal: 12, paddingBottom: 6, fontSize: 11 },
});
