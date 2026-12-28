import { type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors as c } from '@/theme/colors';

export function Screen({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={s.safe}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <View style={s.page}>{children}</View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function Brand() {
  return (
    <View style={s.brandRow}>
      <View style={s.mark}><Text style={s.markText}>🌱</Text></View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.brandName}>Meu Dinheirinho</Text>
        <Text style={s.caption}>Pequenas atitudes, grandes conquistas.</Text>
      </View>
    </View>
  );
}

export function Card({ children }: { children: ReactNode }) {
  return <View style={s.card}>{children}</View>;
}

export function Heading({ children }: { children: ReactNode }) {
  return <Text accessibilityRole="header" style={s.heading}>{children}</Text>;
}

export function Copy({ children }: { children: ReactNode }) {
  return <Text style={s.copy}>{children}</Text>;
}

export function Caption({ children }: { children: ReactNode }) {
  return <Text style={s.caption}>{children}</Text>;
}

export function Button({ title, onPress, secondary = false }: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) =>
      [s.button, secondary && s.secondary, pressed && { opacity: 0.78 }]}>
      <Text style={[s.buttonText, secondary && s.secondaryText]}>{title}</Text>
    </Pressable>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return <View style={s.notice}><Text style={s.noticeText}>{children}</Text></View>;
}

export function Progress({ percent, gold = false }: { percent: number; gold?: boolean }) {
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: clamped }}
      style={[s.track, gold && { backgroundColor: '#FFFFFF35' }]}>
      <View style={[s.fill, { width: `${clamped}%`, backgroundColor: gold ? c.gold : c.primary }]} />
    </View>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background },
  scroll: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 32, alignItems: 'center' },
  page: { width: '100%', maxWidth: 700, gap: 18 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mark: { height: 48, width: 48, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: c.gold },
  markText: { fontSize: 25 },
  brandName: { fontSize: 21, fontWeight: '800', color: c.primaryDeep },
  card: { borderColor: c.border, borderWidth: 1, borderRadius: 20, backgroundColor: c.surface, padding: 18, gap: 12 },
  heading: { fontSize: 22, lineHeight: 29, color: c.text, fontWeight: '800' },
  copy: { fontSize: 16, lineHeight: 23, color: c.text },
  caption: { fontSize: 13, lineHeight: 19, color: c.muted },
  button: { backgroundColor: c.primary, borderRadius: 13, minHeight: 48, padding: 12, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 16, fontWeight: '700', color: c.white, textAlign: 'center' },
  secondary: { borderColor: c.primary, borderWidth: 1, backgroundColor: c.surface },
  secondaryText: { color: c.primary },
  notice: { backgroundColor: '#FFF3D2', borderRadius: 12, padding: 12 },
  noticeText: { color: '#5D4414', fontSize: 13, lineHeight: 19 },
  track: { height: 9, backgroundColor: c.border, overflow: 'hidden', borderRadius: 9 },
  fill: { height: '100%', borderRadius: 9 },
});
