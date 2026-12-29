import { useAuth } from '@/auth/AuthProvider';
import { useState } from 'react';
import { router, Redirect } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Caption, Card, Copy, Heading, Notice, Progress, Screen } from '@/components/ui';
import { demoChild } from '@/features/demo';
import { formatBRL, progressPercent, REGULAR_LIMIT_CENTS } from '@/domain/money';
import { colors as c } from '@/theme/colors';

type Tab = 'Hoje' | 'Carteira' | 'Sonhos';
const tabs: Tab[] = ['Hoje', 'Carteira', 'Sonhos'];

export default function ChildScreen() {
  const auth = useAuth();
  return auth.mode === 'demo' ? <DemoView /> : <Redirect href="/" />;
}
function DemoView() {
  const [tab, setTab] = useState<Tab>('Hoje');
  const [done, setDone] = useState<string[]>(demoChild.tasks.filter(t => t.done).map(t => t.id));
  const [habits, setHabits] = useState<string[]>([]);
  const toggle = (id: string) => setDone(old => old.includes(id) ? old.filter(x => x !== id) : [...old, id]);
  const toggleHabit = (id: string) => setHabits(old => old.includes(id) ? old.filter(x => x !== id) : [...old, id]);
  return <Screen>
    <View style={s.top}>
      <View style={{ flex: 1 }}><Caption>Meu Dinheirinho</Caption><Heading>Olá, {demoChild.name}! 👋</Heading></View>
      <View style={s.avatar}><Text style={{ fontSize: 28 }}>🦊</Text></View>
    </View>
    <Notice>Dados fictícios · As marcações são apenas uma demonstração local.</Notice>
    <View style={s.wallet}>
      <Text style={s.walletLabel}>Mesada regular aprovada</Text>
      <Text style={s.amount}>{formatBRL(demoChild.regularCents)}</Text>
      <Progress percent={progressPercent(demoChild.regularCents, REGULAR_LIMIT_CENTS)} gold />
      <View style={s.top}>
        <Text style={s.walletLabel}>{progressPercent(demoChild.regularCents, REGULAR_LIMIT_CENTS)}% da meta</Text><Text style={s.walletLabel}>{formatBRL(REGULAR_LIMIT_CENTS)}</Text>
      </View>
      <Text style={s.bonus}>+ {formatBRL(demoChild.bonusCents)} em desafios extras</Text>
    </View>
    <View style={s.tabs}>{tabs.map(t => <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: t === tab }} onPress={() => setTab(t)} style={[s.tab, t === tab && s.tabSelected]}><Text style={[s.tabText, t === tab && { color: c.white }]}>{t}</Text></Pressable>)}</View>
    {tab === 'Hoje' ? <>
      <View style={s.top}><Heading>Minhas missões</Heading><Caption>{done.length}/{demoChild.tasks.length}</Caption></View>
      <Card>
        {demoChild.tasks.map(t => <Pressable key={t.id} accessibilityRole="checkbox" accessibilityState={{ checked: done.includes(t.id) }} onPress={() => toggle(t.id)} style={s.task}>
          <Text style={s.emoji}>{t.icon}</Text>
          <View style={{ flex: 1, gap: 3 }}><Text style={s.taskTitle}>{t.title}</Text><Caption>{done.includes(t.id) ? 'Marcada na prévia' : 'Disponível'} · {formatBRL(t.cents)}</Caption></View>
          <View style={[s.check, done.includes(t.id) && s.checked]}><Text style={{ color: c.white, fontWeight: '800' }}>{done.includes(t.id) ? '✓' : ''}</Text></View>
        </Pressable>)}
      </Card>
      <Caption>Concluir uma missão não libera dinheiro automaticamente. A aprovação dos responsáveis será implementada na próxima fase.</Caption>
      <Heading>Bons hábitos</Heading>
      <Card>{['Cuidar da higiene', 'Orar e agradecer', 'Praticar a gentileza'].map(h => <Pressable key={h} accessibilityRole="checkbox" accessibilityState={{ checked: habits.includes(h) }} onPress={() => toggleHabit(h)} style={s.task}><View style={[s.check, habits.includes(h) && s.checked]}><Text style={{color:c.white}}>{habits.includes(h) ? '✓' : ''}</Text></View><View style={{flex:1}}><Copy>{h}</Copy></View></Pressable>)}<Caption>Sem pagamento.</Caption></Card>
      <View style={s.challenge}><Text style={s.emoji}>🍰</Text><Heading>Mestre dos bolos</Heading><Copy>Prepare um bolo com a ajuda de um adulto.</Copy><Text style={s.challengeValue}>Bônus sugerido: R$ 3,00</Text></View>
      <Card><Heading>Reunião em família</Heading><Caption>Segunda-feira · 20h30 (horário de exemplo)</Caption></Card>
    </> : tab === 'Carteira' ? <Card><Heading>Minha carteira</Heading><Copy>Regular: {formatBRL(demoChild.regularCents)}</Copy><Copy>Extras: {formatBRL(demoChild.bonusCents)}</Copy><Heading>A receber: {formatBRL(demoChild.regularCents + demoChild.bonusCents)}</Heading><Caption>Valores de exemplo; não representam dinheiro real.</Caption></Card> :
      <Card><Text style={s.emoji}>🐷</Text><Heading>Meu cofrinho</Heading><Copy>Minha bicicleta · R$ 30,00 de R$ 100,00</Copy><Progress percent={30} /><Caption>Os cofrinhos reais serão habilitados quando a carteira estiver conectada.</Caption></Card>}
    <Button title="Voltar ao início" secondary onPress={() => router.replace('/')} />
  </Screen>;
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  avatar: { width: 50, height: 50, borderRadius: 25, backgroundColor: c.blue, alignItems: 'center', justifyContent: 'center' },
  wallet: { backgroundColor: c.primary, borderRadius: 22, padding: 22, gap: 12 },
  walletLabel: { color: '#E6F5EC', fontSize: 14 },
  amount: { color: c.white, fontSize: 36, fontWeight: '800', fontVariant: ['tabular-nums'] },
  bonus: { color: c.gold, fontWeight: '700', fontSize: 14 },
  tabs: { flexDirection: 'row', gap: 6, padding: 5, backgroundColor: c.surface, borderRadius: 14, borderColor: c.border, borderWidth: 1 },
  tab: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  tabSelected: { backgroundColor: c.primary },
  tabText: { color: c.text, fontWeight: '700', fontSize: 14 },
  task: { flexDirection: 'row', minHeight: 52, gap: 10, alignItems: 'center', paddingVertical: 6, borderBottomColor: c.border, borderBottomWidth: 1 },
  emoji: { fontSize: 25 },
  taskTitle: { color: c.text, fontSize: 16, fontWeight: '600' },
  check: { width: 25, height: 25, borderRadius: 8, borderWidth: 1.5, borderColor: c.primary, alignItems: 'center', justifyContent: 'center' },
  checked: { backgroundColor: c.primary },
  challenge: { padding: 18, backgroundColor: '#FFF0CA', borderRadius: 20, gap: 8 },
  challengeValue: { color: c.primaryDeep, fontWeight: '800' },
});
