import { useAuth } from '@/auth/AuthProvider';
import { AuthHome } from '@/components/AuthHome';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Brand, Button, Card, Caption, Heading, Notice, Screen } from '@/components/ui';
import { colors as c } from '@/theme/colors';

export default function StartScreen() {
  const auth = useAuth();
  if (auth.mode !== 'demo') return <AuthHome />;
  return <Screen>
    <Brand />
    <View style={s.hero}>
      <Text style={s.heroIcon}>🌱</Text>
      <Text style={s.heroTitle}>Juntos, a gente cresce.</Text>
      <Text style={s.heroCopy}>Organize suas missões, conquiste sua mesada e realize seus sonhos.</Text>
    </View>
    <Heading>Conheça o aplicativo</Heading>
    <Card>
      <View style={s.row}>
        <View style={[s.icon, { backgroundColor: c.lavender }]}><Text style={s.emoji}>🚀</Text></View>
        <View style={s.info}><Heading>Área da criança</Heading><Caption>Missões, desafios, carteira e sonhos.</Caption></View>
      </View>
      <Button title="Explorar como criança" onPress={() => router.push('/crianca')} />
    </Card>
    <Card>
      <View style={s.row}>
        <View style={[s.icon, { backgroundColor: c.blue }]}><Text style={s.emoji}>🏡</Text></View>
        <View style={s.info}><Heading>Área dos responsáveis</Heading><Caption>Tarefas, aprovações e organização familiar.</Caption></View>
      </View>
      <Button title="Explorar como responsável" secondary onPress={() => router.push('/responsavel')} />
    </Card>
    <Notice>Prévia da primeira etapa. Não há contas reais, banco de dados ou pagamentos conectados.</Notice>
  </Screen>;
}

const s = StyleSheet.create({
  hero: { padding: 24, borderRadius: 24, backgroundColor: c.primary, gap: 12 },
  heroIcon: { fontSize: 42 },
  heroTitle: { color: c.white, fontSize: 30, fontWeight: '800', maxWidth: 370 },
  heroCopy: { color: '#E4F6EE', fontSize: 16, lineHeight: 23, maxWidth: 390 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  icon: { width: 52, height: 52, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 27 },
  info: { flex: 1, gap: 3 },
});
