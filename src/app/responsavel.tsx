import { useAuth } from '@/auth/AuthProvider';
import { router, Redirect } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Caption, Card, Heading, Notice, Progress, Screen } from '@/components/ui';
import { demoFamily } from '@/features/demo';
import { formatBRL, REGULAR_LIMIT_CENTS, progressPercent } from '@/domain/money';
import { colors as c } from '@/theme/colors';

export default function ParentScreen() {
  const auth = useAuth();
  return auth.mode === 'demo' ? <DemoView /> : <Redirect href="/" />;
}
function DemoView() {
  const total = demoFamily.reduce((sum, child) => sum + child.regular + child.bonus, 0);
  const pending = demoFamily.reduce((sum, child) => sum + child.pending, 0);
  return <Screen>
    <Caption>Meu Dinheirinho</Caption>
    <Heading>Minha família</Heading>
    <Notice>Prévia do painel responsável · dados fictícios. A autenticação e a aprovação real ainda não estão conectadas.</Notice>
    <View style={s.summary}>
      <View style={s.metric}><Text style={s.label}>Total conquistado</Text><Text style={s.amount}>{formatBRL(total)}</Text></View>
      <View style={[s.metric, {backgroundColor: c.lavender}]}><Text style={s.label}>Aguardando aprovação</Text><Text style={s.amount}>{pending}</Text></View>
    </View>
    <Heading>Acompanhar perfis</Heading>
    {demoFamily.map(child => <Card key={child.name}>
      <View style={s.row}><View style={s.avatar}><Text style={s.emoji}>{child.avatar}</Text></View><View style={{flex:1}}><Heading>{child.name}</Heading><Caption>{child.pending} pendências de exemplo</Caption></View><Text style={s.value}>{formatBRL(child.regular + child.bonus)}</Text></View>
      <Progress percent={progressPercent(child.regular, REGULAR_LIMIT_CENTS)} />
      <View style={s.row}><View style={{ flex: 1 }}><Caption>Regular: {formatBRL(child.regular)} / R$ 50,00</Caption></View><Caption>+ {formatBRL(child.bonus)} extras</Caption></View>
    </Card>)}
    <Heading>Administração</Heading>
    <Card>{[
      ['📋', 'Tarefas e hábitos', 'Cadastro e recorrência na próxima etapa.'],
      ['✅', 'Aprovações', 'Validação e saldo serão controlados pelo servidor.'],
      ['🏆', 'Desafios', 'Missões com bônus separados da mesada.'],
      ['💰', 'Financeiro', 'Fechamento mensal e registro de pagamento externo.'],
      ['📅', 'Reunião familiar', 'Segunda-feira à noite (20h30 sugerido).'],
    ].map(([icon,name,description])=><View style={s.item} key={name}><Text style={s.emoji}>{icon}</Text><View style={{flex:1, gap:2}}><Text style={s.itemTitle}>{name}</Text><Caption>{description}</Caption></View></View>)}</Card>
    <Button title="Voltar ao início" secondary onPress={() => router.replace('/')} />
  </Screen>;
}

const s = StyleSheet.create({
  summary: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  metric: { flexGrow: 1, flexBasis: 135, backgroundColor: '#DDEFE5', padding: 15, borderRadius: 16, gap: 8 },
  label: { color: c.muted, fontSize: 14 },
  amount: { color: c.primaryDeep, fontSize: 23, fontWeight: '800', fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  avatar: { width: 46, height: 46, backgroundColor: c.blue, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 25 },
  value: { color: c.primary, fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
  item: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 8, borderBottomColor: c.border, borderBottomWidth: 1 },
  itemTitle: { color: c.text, fontSize: 16, fontWeight: '700' },
});
