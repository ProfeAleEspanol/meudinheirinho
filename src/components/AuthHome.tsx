import { useState } from 'react';
import { ActivityIndicator, Text, TextInput, StyleSheet, View } from 'react-native';
import { useAuth } from '@/auth/AuthProvider';
import { Brand, Button, Caption, Card, Copy, Heading, Notice, Screen } from '@/components/ui';
import { TaskBoard } from '@/components/TaskBoard';
import { ParentAccounts } from '@/components/ParentAccounts';
import { PushSettings } from '@/components/PushSettings';
import { colors as c } from '@/theme/colors';

export function AuthHome() {
  const auth = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function enter() {
    if (busy) return;
    setBusy(true); setMessage(null);
    const result = await auth.signIn(identifier, password);
    setPassword('');
    setMessage(result); setBusy(false);
  }
  async function leave() {
    if (busy) return;
    setBusy(true); setMessage(null); setIdentifier(''); setPassword('');
    setMessage(await auth.signOut()); setBusy(false);
  }
  return <Screen>
    <Brand />
    {auth.mode === 'loading' ? <Card><ActivityIndicator color={c.primary} /><Caption>Verificando o acesso...</Caption></Card> :
      auth.mode === 'config-error' ? <Notice>Configuração de conexão inválida. Use somente URL do Supabase e chave publicável no ambiente local.</Notice> :
      auth.mode === 'signed-out' ? <Card>
        <Heading>Entrar na minha conta</Heading>
        <Copy>Acesse com o identificador e a senha definidos pelo responsável.</Copy>
        <Text style={s.label}>E-mail de acesso</Text>
        <TextInput style={s.input} accessibilityLabel="E-mail de acesso" value={identifier} onChangeText={setIdentifier} autoCapitalize="none" keyboardType="email-address" autoComplete="email" editable={!busy} />
        <Text style={s.label}>Senha</Text>
        <TextInput style={s.input} accessibilityLabel="Senha" value={password} onChangeText={setPassword} autoCapitalize="none" autoComplete="current-password" secureTextEntry editable={!busy} />
        <Button title={busy ? 'Entrando...' : 'Entrar'} onPress={() => void enter()} />
        <Caption>O primeiro responsável é cadastrado pela administração. Fale com o responsável se precisar de acesso.</Caption>
      </Card> :
      auth.mode === 'ready' ? <>
        <Card><Heading>{auth.membership?.role === 'parent' ? 'Minha família' : 'Minha conta'}</Heading>
          <Copy>{auth.familyName}</Copy>
          {auth.children?.map(child => <View key={child.id} style={s.child}><Text style={s.avatar}>{child.avatar}</Text><View style={{flex:1}}><Copy>{child.display_name}</Copy><Caption>{child.active ? 'Perfil individual · ativo' : 'Acesso bloqueado'}</Caption></View></View>)}
          {!auth.children?.length && <Caption>Nenhum perfil infantil vinculado.</Caption>}
          <Notice>As contas são individuais. Cofrinhos, descontos revisados e fechamento mensal ainda estão em desenvolvimento.</Notice>
        </Card>
        {auth.membership?.role === 'parent' && <ParentAccounts />}
        <TaskBoard />
        <PushSettings />
        <Button title={busy ? 'Saindo...' : 'Sair'} secondary onPress={() => void leave()} />
      </> :
      <Card><Heading>{auth.mode === 'unassigned' ? 'Acesso ainda não liberado' : 'Não foi possível verificar seu acesso'}</Heading>
        <Copy>Entre em contato com o responsável. Nenhum dado da família será exibido sem autorização válida.</Copy>
        <Button title="Sair" secondary onPress={() => void leave()} />
      </Card>}
    {message && <Notice>{message}</Notice>}
  </Screen>;
}

const s = StyleSheet.create({
  label: {fontSize:14, fontWeight:'700',color:c.text},
  input: {borderWidth:1,borderColor:c.border,borderRadius:12,minHeight:48,padding:12,color:c.text,backgroundColor:c.surface,fontSize:16},
  child: {flexDirection:'row',alignItems:'center',gap:12,borderBottomWidth:1,borderBottomColor:c.border,paddingVertical:12},
  avatar: {fontSize:28},
});
