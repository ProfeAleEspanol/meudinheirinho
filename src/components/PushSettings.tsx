import {useEffect,useState} from 'react';
import {Platform,StyleSheet,TextInput,View} from 'react-native';
import {useAuth} from '@/auth/AuthProvider';
import {Button,Caption,Card,Copy,Heading,Notice} from '@/components/ui';
import {supabase} from '@/lib/supabase';
import {activateDevice,deviceRegistered,preparePush,publicPushKey,pushSupported,stopDevice} from '@/lib/push';
import {formatReminderTime,parseReminderTimes} from '@/domain/tasks';
import {colors as c} from '@/theme/colors';
type Setting={child_id:string;enabled:boolean;quiet_start:number;quiet_end:number;device_count:number};
function parseHour(text:string){const values=parseReminderTimes(text);return values?.length===1?values[0]:null;}
export function PushSettings(){
 const auth=useAuth();
 const [settings,setSettings]=useState<Setting[]>([]);
 const [message,setMessage]=useState('');
 const [loaded,setLoaded]=useState(false);
 const [revision,setRevision]=useState(0);
 const isParent=auth.membership?.role==='parent';
 useEffect(()=>{
  if(!publicPushKey()||!supabase||auth.mode!=='ready')return;
  const client=supabase;let active=true;
  async function load(){
   try{
    const {data,error}=await client.rpc('push_settings');
    if(!active)return;
    if(error||!Array.isArray(data))throw new Error('Unavailable');
    setSettings(data as Setting[]);setLoaded(true);setMessage('');
   }catch{if(active){setLoaded(false);setMessage('Não foi possível consultar as notificações.');}}
  }
  void load();
  const timer=setInterval(()=>void load(),60_000);
  return()=>{active=false;clearInterval(timer);};
 },[auth.mode,auth.membership?.family_id,revision,isParent]);
 // No browser permission or registration until configured in an authorized deployment.
 if(!publicPushKey())return null;
 if(!loaded)return <Card><Heading>🔔 Notificações</Heading><Caption>{message||'Carregando configuração...'}</Caption>{message!==''&&<Button title="Tentar novamente" secondary onPress={()=>setRevision(n=>n+1)}/>}</Card>;
 if(isParent)return <Card>
  <Heading>🔔 Notificações no celular</Heading>
  <Notice>Modo piloto: você pode configurar os avisos. O envio automático ainda não está ativado.</Notice>
  <Caption>Libere cada perfil. Depois, a criança permite os avisos no próprio aparelho. Nenhum nome, tarefa ou saldo aparece na tela bloqueada.</Caption>
  {settings.map(setting=><ParentPreference key={setting.child_id+':'+setting.enabled+':'+setting.quiet_start+':'+setting.quiet_end} setting={setting}
    name={auth.children?.find(child=>child.id===setting.child_id)?.display_name??'Perfil infantil'}
    refresh={()=>setRevision(n=>n+1)}/>)}
  {!settings.length&&<Caption>Cadastre uma criança para liberar notificações.</Caption>}
 </Card>;
 return <ChildPreference setting={settings[0]} refresh={()=>setRevision(n=>n+1)}/>;
}
function ParentPreference({setting,name,refresh}:{setting:Setting;name:string;refresh:()=>void}){
 const [start,setStart]=useState(formatReminderTime(setting.quiet_start));
 const [end,setEnd]=useState(formatReminderTime(setting.quiet_end));
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 async function save(enabled:boolean){
  if(busy||!supabase)return;
  const a=parseHour(start),b=parseHour(end);
  if(a===null||b===null||a===b){setMessage('Informe dois horários diferentes, por exemplo 22:00 e 07:00.');return;}
  setBusy(true);setMessage('');
  try{
   const {data,error}=await supabase.rpc('set_push_settings',{p_child:setting.child_id,p_enabled:enabled,p_quiet_start:a,p_quiet_end:b});
   if(error||data!==true)throw new Error('Unavailable');
   setMessage('Configuração salva.');refresh();
  }catch{setMessage('Não foi possível salvar. Tente novamente.');}
  finally{setBusy(false);}
 }
 return <View style={s.section}>
  <Copy>{name}</Copy>
  <Caption>{setting.enabled?'Liberadas':'Desativadas'} · {setting.device_count} aparelho(s)</Caption>
  <Caption>Silenciar das</Caption>
  <View style={s.row}>
   <TextInput accessibilityLabel={'Início do silêncio de '+name} placeholder="22:00" style={s.input} value={start} onChangeText={setStart} editable={!busy} autoCapitalize="none"/>
   <Caption>às</Caption>
   <TextInput accessibilityLabel={'Fim do silêncio de '+name} placeholder="07:00" style={s.input} value={end} onChangeText={setEnd} editable={!busy} autoCapitalize="none"/>
  </View>
  <Button title={busy?'Salvando...':setting.enabled?'Salvar horário de silêncio':'Liberar notificações'} onPress={()=>void save(true)}/>
  {setting.enabled&&<Button title="Desativar em todos os aparelhos" secondary onPress={()=>void save(false)}/>}
  {!!message&&<Notice>{message}</Notice>}
 </View>;
}
function ChildPreference({setting,refresh}:{setting:Setting|undefined;refresh:()=>void}){
 const [registration,setRegistration]=useState<ServiceWorkerRegistration|null>(null);
 const [registered,setRegistered]=useState(false);
 const [testAllowed,setTestAllowed]=useState(false);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [revision,setRevision]=useState(0);
 const enabled=setting?.enabled===true;
 useEffect(()=>{
  if(!enabled||!pushSupported())return;
  let active=true;
  void preparePush().then(async reg=>{
   if(!reg||!active)return;
   const result=await deviceRegistered(reg);
   const check=await supabase?.rpc('push_test_allowed');
   if(active){setRegistration(reg);setRegistered(result);setTestAllowed(!check?.error&&check?.data===true);}
  }).catch(()=>{if(active)setMessage('Não foi possível preparar este aparelho.');});
  return()=>{active=false;};
 },[enabled,revision]);
 async function toggle(){
  if(busy||!registration)return;
  setBusy(true);setMessage('');
  try{
   if(registered){if(!await stopDevice())throw new Error('Unavailable');setRegistered(false);setMessage('Avisos desligados neste aparelho.');}
   else{
    const result=await activateDevice(registration);
    if(result){setMessage(result);return;}
    setRegistered(true);setMessage('Avisos ativados neste aparelho.');
   }
   refresh();
  }catch{setMessage('Não foi possível alterar os avisos. Tente novamente.');}
  finally{setBusy(false);}
 }
 async function testDevice(){
  if(busy||!registration||!registered||!testAllowed||!supabase)return;
  setBusy(true);setMessage('');
  try{
   const subscription=await registration.pushManager.getSubscription();
   if(!subscription){setRegistered(false);setMessage('Ative os avisos neste aparelho primeiro.');return;}
   const {data,error}=await supabase.functions.invoke('send-reminders',{headers:{'x-push-test':'1'},body:{endpoint:subscription.endpoint}});
   if(error||data?.code!=='accepted'){setMessage('O teste não foi aceito. Confira a liberação, conexão e permissão; aguarde 5 minutos antes de tentar novamente.');return;}
   setMessage('Pedido aceito pelo provedor. Confira se o aviso apareceu neste aparelho (o recebimento não é garantido).');
  }catch{setMessage('Não foi possível solicitar o teste.');}
  finally{setBusy(false);}
 }
 return <Card>
  <Heading>🔔 Meus lembretes</Heading>
  <Notice>Modo piloto: os avisos automáticos ainda não estão ativados.</Notice>
  {!enabled?<Copy>Peça ao responsável para liberar as notificações no celular.</Copy>:
   !pushSupported()?<>
    <Copy>Este navegador ainda não permite notificações web.</Copy>
    <Caption>{Platform.OS==='web'?'No iPhone/iPad, abra no Safari, toque em Compartilhar e Adicionar à Tela de Início. Abra pelo ícone e volte aqui.':'A versão instalada da loja ainda não está disponível.'}</Caption>
   </>:<>
    <Copy>{registered?'Notificações ativas neste aparelho.':'Receba um aviso quando chegar o horário de uma atividade.'}</Copy>
    {setting&&<Caption>Silêncio: {formatReminderTime(setting.quiet_start)} às {formatReminderTime(setting.quiet_end)}. Horário de Brasília.</Caption>}
    {registration?<Button title={busy?'Aguarde...':registered?'Desligar neste aparelho':'Ativar neste aparelho'} onPress={()=>void toggle()}/>:<Button title="Verificar disponibilidade" secondary onPress={()=>setRevision(n=>n+1)}/>}
    {registered&&testAllowed&&<><Button title={busy?'Aguarde...':'Enviar aviso de teste neste aparelho'} secondary onPress={()=>void testDevice()}/><Caption>Somente neste perfil de teste autorizado, com intervalo de 5 minutos. O aviso manual não depende de uma tarefa ou horário.</Caption></>}
    <Caption>Os avisos não exibem dados pessoais. Entre no aplicativo para conferir e concluir suas atividades.</Caption>
   </>}
  {!!message&&<Notice>{message}</Notice>}
 </Card>;
}
const s=StyleSheet.create({section:{borderTopWidth:1,borderColor:c.border,paddingTop:12,gap:8},row:{flexDirection:'row',alignItems:'center',gap:8},input:{flex:1,minHeight:44,borderRadius:10,borderWidth:1,borderColor:c.border,padding:10,fontSize:16,color:c.text,backgroundColor:c.surface}});
