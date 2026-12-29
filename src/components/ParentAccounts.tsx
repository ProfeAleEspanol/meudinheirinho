import { useRef, useState } from 'react';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAuth } from '@/auth/AuthProvider';
import { Button, Caption, Card, Copy, Heading, Notice } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { colors as c } from '@/theme/colors';

export function ParentAccounts() {
  const auth = useAuth();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmEmail, setConfirmEmail] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [message, setMessage] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  if (auth.mode !== 'ready' || auth.membership?.role !== 'parent') return null;

  async function invoke(body: Record<string, unknown>) {
    if (!supabase || pending.current) return false;
    pending.current = true; setBusy(true); setMessage('');
    try {
      const result = await supabase.functions.invoke('manage-child-account', { body });
      if (result.error || result.data?.ok !== true) {
        if(body.action==='create' && result.error instanceof FunctionsHttpError && result.error.context?.status===409){
          setMessage('Não foi possível criar este acesso. Verifique se o e-mail é exclusivo (não usado por outro perfil) e se não atingiu o limite de perfis.');
          return false;
        }
        setMessage('Não foi possível concluir. Confira se o servidor foi ativado e fale com a administração antes de repetir o cadastro.');
        return false;
      }
      auth.refresh();
      return true;
    } catch {
      setMessage('Não foi possível concluir. Fale com a administração antes de repetir.');
      return false;
    } finally { pending.current = false; setBusy(false); }
  }

  async function create() {
    if (!name.trim() || !email.trim() || password.length < 12 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password) || !confirmEmail) {
      setMessage('Preencha os dados, confirme o e-mail e escolha uma senha de pelo menos 12 caracteres com letras e números.');
      return;
    }
    const body = { action: 'create', name, email, password, adultControlsEmail: confirmEmail };
    setPassword('');
    if (await invoke(body)) {
      setOpen(false); setName(''); setEmail(''); setConfirmEmail(false);
      setMessage('Acesso criado. Entregue os dados de entrada à criança em particular.');
    }
  }

  async function disable(id: string) {
    if (await invoke({ action: 'disable', childId: id })) {
      setConfirmId(null);
      setMessage('Acesso aos dados bloqueado. Para recuperar o acesso, fale com a administração.');
    }
  }

  return <Card>
    <Heading>Gerenciar acessos</Heading>
    <Copy>Crie um acesso separado para cada criança, usando um e-mail ou alias que você controla.</Copy>
    {auth.children?.map(child => <View key={child.id} style={s.member}>
      <Copy>{child.avatar} {child.display_name}</Copy>
      <Caption>{child.active ? 'Acesso ativo' : 'Acesso aos dados bloqueado'}</Caption>
      {child.active && (confirmId === child.id ? <>
        <Notice>Bloquear o acesso deste perfil? As informações não serão apagadas. A recuperação exige ação da administração.</Notice>
        <Button title={busy ? 'Aguarde...' : 'Confirmar bloqueio'} onPress={() => { if (!busy) void disable(child.id); }} />
        <Button title="Cancelar" secondary onPress={() => { if (!busy) setConfirmId(null); }} />
      </> : <Button title="Bloquear acesso" secondary onPress={() => { if (!busy) setConfirmId(child.id); }} />)}
    </View>)}
    {!open ? <Button title="Adicionar criança" onPress={() => { if (!busy) setOpen(true); }} /> : <>
      <Text style={s.label}>Nome ou apelido</Text>
      <TextInput style={s.input} accessibilityLabel="Nome ou apelido" value={name} onChangeText={setName} maxLength={60} editable={!busy} />
      <Text style={s.label}>E-mail de acesso</Text>
      <TextInput style={s.input} accessibilityLabel="E-mail do novo acesso" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="off" keyboardType="email-address" maxLength={254} editable={!busy} />
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: confirmEmail, disabled: busy }} onPress={() => { if (!busy) setConfirmEmail(v => !v); }} style={s.check}>
        <Text style={s.checkmark}>{confirmEmail ? '☑' : '☐'}</Text>
        <View style={{flex:1}}><Copy>Confirmo que controlo este endereço e tenho autorização para criar o acesso.</Copy></View>
      </Pressable>
      <Text style={s.label}>Senha inicial</Text>
      <TextInput style={s.input} accessibilityLabel="Senha inicial" value={password} onChangeText={setPassword} autoCapitalize="none" autoComplete="new-password" secureTextEntry maxLength={72} editable={!busy} />
      <Caption>Escolha 12 ou mais caracteres, incluindo letras e números. Não use data de nascimento ou senha reutilizada. Não há PIN nesta versão.</Caption>
      <Button title={busy ? 'Criando...' : 'Criar acesso'} onPress={() => { if (!busy) void create(); }} />
      <Button title="Cancelar" secondary onPress={() => { if (!busy) { setOpen(false); setPassword(''); setEmail(''); setName(''); setConfirmEmail(false); } }} />
    </>}
    {message ? <Notice>{message}</Notice> : null}
  </Card>;
}

const s = StyleSheet.create({
  label: {fontSize:14, fontWeight:'700', color:c.text},
  input: {borderWidth:1,borderColor:c.border,borderRadius:12,minHeight:48,padding:12,color:c.text,backgroundColor:c.surface,fontSize:16},
  check: {flexDirection:'row',gap:10,alignItems:'center',paddingVertical:8},
  checkmark: {fontSize:25,color:c.primary},
  member: {borderBottomWidth:1,borderBottomColor:c.border,gap:10,paddingVertical:12},
});
