import { useCallback,useEffect,useRef,useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAuth } from '@/auth/AuthProvider';
import { Button, Caption, Card, Copy, Heading, Notice, Progress } from '@/components/ui';
import { formatBRL, progressPercent, REGULAR_LIMIT_CENTS } from '@/domain/money';
import { brazilClock,dueToday,formatReminderTime,kinds,parseCents,parseDate,parseReminderTimes,reminderAgenda,sumApproved,weekdays,type Completion,type Recurrence,type Task,type TaskKind } from '@/domain/tasks';
import { supabase } from '@/lib/supabase';
import { colors as c } from '@/theme/colors';

function Choice({label,chosen,onPress}:{label:string;chosen:boolean;onPress:()=>void}){
 return <Pressable accessibilityRole="button" accessibilityState={{selected:chosen}} onPress={onPress} style={[s.pill,chosen&&s.pillOn]}><Text style={[s.pillText,chosen&&s.pillTextOn]}>{label}</Text></Pressable>;
}
async function loadAll<T>(table:'tasks'|'task_completions',familyId:string,month?:string):Promise<T[]> {
 if(!supabase)throw new Error();
 const list:T[]=[];
 // Pagination avoids silently truncating the month when all three children participate.
 for(let page=0;page<20;page++){
   let query=supabase.from(table).select('*').order('id',{ascending:true}).range(page*250,page*250+249);
   query=query.eq('family_id',familyId);
   if(table==='tasks')query=query.eq('active',true);
   if(table==='task_completions'&&month)query=query.or('occurrence_date.gte.'+month+',status.eq.pending');
   const result=await query;
   if(result.error||!result.data)throw new Error('Dados indisponíveis');
   list.push(...result.data as T[]);
   if(result.data.length<250)return list;
 }
 throw new Error('Dados excessivos para o piloto');
}

export function TaskBoard(){
 const auth=useAuth();
 const parent=auth.membership?.role==='parent';
 const [date,setDate]=useState('');
 const clockOffset=useRef(0);
 const [clock,setClock]=useState(()=>brazilClock(Date.now()));
 const [snoozes,setSnoozes]=useState<Record<string,number>>({});
 const [tasks,setTasks]=useState<Task[]>([]);
 const [completions,setCompletions]=useState<Completion[]>([]);
 const [loading,setLoading]=useState(true);
 const [failed,setFailed]=useState(false);
 const [message,setMessage]=useState('');
 const [formMessage,setFormMessage]=useState('');
 const busy=useRef(false);
 const alive=useRef(true);
 const loadRevision=useRef(0);
 const [working,setWorking]=useState(false);
 const [open,setOpen]=useState(false);
 const [ids,setIds]=useState<string[]>([]);
 const [title,setTitle]=useState('');
 const [kind,setKind]=useState<TaskKind>('regular');
 const [amount,setAmount]=useState('0,30');
 const [recurrence,setRecurrence]=useState<Recurrence>('daily');
 const [weekday,setWeekday]=useState(1);
 const [specificDate,setSpecificDate]=useState('');
 const [reminderText,setReminderText]=useState('');
 const [editReminderId,setEditReminderId]=useState<string|null>(null);
 const [editReminderText,setEditReminderText]=useState('');
 const [editReminderMessage,setEditReminderMessage]=useState('');
 const [confirmArchive,setConfirmArchive]=useState<string|null>(null);
 const requestKey=useRef('');
 const familyId=auth.membership?.family_id;
 const refresh=useCallback(async(background=false)=>{
    if(!supabase||!familyId)return;
    const revision=++loadRevision.current;
    if(!background){setLoading(true);setFailed(false);}
    try{
      const time=await supabase.rpc('task_clock');
      const tick=time.data as {day?:unknown;epoch_ms?:unknown}|null;
      if(time.error||typeof tick?.day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(tick.day)||typeof tick.epoch_ms!=='number'||!Number.isFinite(tick.epoch_ms))throw new Error();
      const d=tick.day,month=d.slice(0,7)+'-01';
      const offset=tick.epoch_ms-Date.now();
      const [t,entries]=await Promise.all([
        loadAll<Task>('tasks',familyId),
        loadAll<Completion>('task_completions',familyId,month),
      ]);
      if(!alive.current||revision!==loadRevision.current)return;
      clockOffset.current=offset;
      setClock(brazilClock(Date.now()+offset));setDate(d);setTasks(t);setCompletions(entries);setFailed(false);
    }catch{if(alive.current&&revision===loadRevision.current){setFailed(true);setTasks([]);setCompletions([]);}}
    finally{if(alive.current&&revision===loadRevision.current)setLoading(false);}
 },[familyId]);
 useEffect(()=>{let mounted=true;void Promise.resolve().then(()=>{if(mounted){alive.current=true;void refresh();}});return()=>{mounted=false;alive.current=false;};},[refresh]);
 useEffect(()=>{
   if(!familyId)return;
   const timer=setInterval(()=>{
     const next=brazilClock(Date.now()+clockOffset.current);
     setClock(prev=>prev.day===next.day&&prev.minute===next.minute?prev:next);
   },15000);
   const poll=setInterval(()=>{if(!busy.current)void refresh(true);},60000);
   return()=>{clearInterval(timer);clearInterval(poll);};
 },[familyId,refresh]);
 const invoke=async(name:string,body:Record<string,unknown>,success:string,notify=setMessage)=>{
   if(!supabase||busy.current)return false;
   busy.current=true;setWorking(true);notify('');
   try{
     const r=await supabase.rpc(name,body);
     if(r.error||r.data===false){notify('Não foi possível salvar. Confira os dados e tente novamente. Se persistir, informe o responsável pela administração.');return false;}
     notify(success);await refresh();return true;
   }catch{notify('Não foi possível concluir. Confira sua conexão.');return false;}
   finally{busy.current=false;if(alive.current)setWorking(false);}
 };
 function change(){requestKey.current='';setFormMessage('');}
 function openForm(){
   change();
   const active=auth.children?.filter(ch=>ch.active)??[];
   setIds(active.length===1?[active[0].id]:[]);
   setOpen(true);
 }
 async function create(){
   if(busy.current)return;
   const active=auth.children?.filter(x=>x.active).map(x=>x.id)??[];
   const target=ids.filter(x=>active.includes(x));
   const cents=kind==='habit'?0:parseCents(amount);
   const once=recurrence==='once'?parseDate(specificDate):null;
   const reminders=parseReminderTimes(reminderText);
   if(!title.trim()){setFormMessage('Digite o nome da atividade.');return;}
   if(!target.length){setFormMessage('Selecione pelo menos uma criança em Para quem?.');return;}
   if(cents===null){setFormMessage('Informe um valor entre R$ 0,01 e R$ 50,00. Exemplo: 0,30.');return;}
   if(recurrence==='once'&&(!once||once<date)){setFormMessage('Informe a data no formato DD/MM/AAAA, a partir de hoje.');return;}
   if(reminders===null){setFormMessage('Informe até três horários distintos, no formato HH:MM, separados por vírgula. Ex.: 08:00, 20:00.');return;}
   requestKey.current ||= Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'-'+Math.random().toString(36).slice(2);
   if(await invoke('create_tasks_with_reminders',{p_children:target,p_title:title,p_kind:kind,p_amount:cents,p_recurrence:recurrence,p_weekday:recurrence==='weekly'?weekday:null,p_date:once,p_request:requestKey.current,p_reminders:reminders},'Atividade cadastrada.',setFormMessage)){
     setTitle('');setIds([]);setReminderText('');setOpen(false);requestKey.current='';
   }
 }
 async function saveReminders(task:Task){
   if(busy.current)return;
   const times=parseReminderTimes(editReminderText);
   if(times===null){setEditReminderMessage('Use até três horários distintos no formato HH:MM, separados por vírgula.');return;}
   if(await invoke('set_task_reminders',{p_task:task.id,p_reminders:times},'Horários atualizados.',setEditReminderMessage))setEditReminderId(null);
 }
 if(auth.mode!=='ready')return null;
 const children=auth.children??[];
 const scheduled=tasks.filter(t=>dueToday(t,date));
 const agenda=reminderAgenda(tasks,completions,date,clock.minute,snoozes);
 const dueCount=agenda.filter(item=>item.due).length;
 const pending=completions.filter(r=>r.status==='pending').sort((a,b)=>a.submitted_at.localeCompare(b.submitted_at));
 const currentMonth=date.slice(0,7);
 const formatRecurrence=(t:Task)=>t.recurrence==='daily'?'Todos os dias':t.recurrence==='weekly'?weekdays[(t.weekday??1)-1]+' toda semana':(t.scheduled_date??'').split('-').reverse().join('/');
 return <>
   <Card>
     <Heading>{parent?'Mesada e atividades':'Minhas conquistas'}</Heading>
     {loading?<ActivityIndicator color={c.primary}/>:failed?<Notice>Módulo de atividades indisponível. É necessário ativar o banco e verificar a conexão.</Notice>:<>
       {children.map(child=>{
         const normal=sumApproved(completions,child.id,currentMonth,'regular'),extra=sumApproved(completions,child.id,currentMonth,'extra');
         return <View key={child.id} style={s.balance}>
           <Caption>{child.display_name} · este mês</Caption>
           <Text style={s.sum}>{formatBRL(normal)} <Text style={s.small}>/ {formatBRL(REGULAR_LIMIT_CENTS)}</Text></Text>
           <Progress percent={progressPercent(normal,REGULAR_LIMIT_CENTS)}/>
           <Caption>Desafios extras aprovados: {formatBRL(extra)}</Caption>
         </View>;
       })}
       <Caption>Somente atividades aprovadas contam para a mesada. O valor exibido não é transferência bancária.</Caption>
       <Button title="Atualizar" secondary onPress={()=>{if(!working)void refresh();}}/>
     </>}
   </Card>
   {!failed&&!loading&&parent&&<>
     <Card>
       <Heading>Criar atividade</Heading>
       {!open?<Button title="Nova tarefa, hábito ou desafio" onPress={()=>openForm()}/>:<>
         <Text style={s.label}>Nome da atividade</Text>
         <TextInput style={s.input} value={title} accessibilityLabel="Nome da atividade" onChangeText={v=>{change();setTitle(v);}} editable={!working} maxLength={100}/>
         <Text style={s.label}>Para quem?</Text>
         <View style={s.row}>{children.filter(ch=>ch.active).map(ch=><Choice key={ch.id} label={ids.includes(ch.id)?'✓ '+ch.display_name:ch.display_name} chosen={ids.includes(ch.id)} onPress={()=>{if(working)return;change();setIds(prev=>prev.includes(ch.id)?prev.filter(x=>x!==ch.id):[...prev,ch.id]);}}/>)}</View>
         {!children.some(ch=>ch.active)&&<Notice>Crie o acesso de uma criança primeiro.</Notice>}
         <Caption>Selecione mais de uma criança para uma tarefa compartilhada. Cada uma conclui a própria atividade.</Caption>
         <Text style={s.label}>Tipo</Text>
         <View style={s.row}>{(Object.keys(kinds) as TaskKind[]).map(k=><Choice key={k} label={kinds[k]} chosen={kind===k} onPress={()=>{if(!working){change();setKind(k);setAmount(k==='extra'?'1,00':'0,30');}}}/>)}</View>
         {kind!=='habit'&&<><Text style={s.label}>Valor por conclusão (R$)</Text><TextInput style={s.input} value={amount} onChangeText={v=>{change();setAmount(v);}} accessibilityLabel="Valor por conclusão" placeholder="0,30" keyboardType="decimal-pad" editable={!working}/></>}
         {kind==='habit'&&<Caption>Hábitos não somam dinheiro.</Caption>}
         <Text style={s.label}>Frequência</Text>
         <View style={s.row}>{([{k:'daily',l:'Diária'},{k:'weekly',l:'Semanal'},{k:'once',l:'Uma vez'}] as {k:Recurrence,l:string}[]).map(x=><Choice key={x.k} label={x.l} chosen={recurrence===x.k} onPress={()=>{if(!working){change();setRecurrence(x.k);}}}/>)}</View>
         {recurrence==='weekly'&&<View style={s.row}>{weekdays.map((d,i)=><Choice key={d} label={d} chosen={weekday===i+1} onPress={()=>{if(!working){change();setWeekday(i+1);}}}/>)}</View>}
         {recurrence==='once'&&<><Text style={s.label}>Data (DD/MM/AAAA)</Text><TextInput style={s.input} value={specificDate} maxLength={10} onChangeText={v=>{change();setSpecificDate(v);}} editable={!working}/></>}
         <Text style={s.label}>Horários dos lembretes (opcional)</Text>
         <TextInput style={s.input} accessibilityLabel="Horários dos lembretes" placeholder="08:00, 20:00" value={reminderText} onChangeText={v=>{change();setReminderText(v);}} maxLength={24} editable={!working}/>
         <Caption>Até 3 horários, separados por vírgula. Horário de Brasília; deixe vazio para não lembrar.</Caption>
         <Button title={working?'Salvando...':'Salvar atividade'} onPress={()=>void create()}/>
         <Button title="Cancelar" secondary onPress={()=>{if(!working){setOpen(false);change();}}}/>
       </>}
       {formMessage?<View accessibilityLiveRegion="polite"><Notice>{formMessage}</Notice></View>:null}
     </Card>
     <Card><Heading>Aprovações pendentes ({pending.length})</Heading>
       {!pending.length&&<Caption>Nenhuma atividade esperando aprovação.</Caption>}
       {pending.map(r=><View key={r.id} style={s.item}>
         <Copy>{r.title}</Copy><Caption>{children.find(ch=>ch.id===r.child_id)?.display_name} · {r.occurrence_date.split('-').reverse().join('/')} · {kinds[r.kind]} {r.kind!=='habit'?formatBRL(r.amount_cents):''}</Caption>
         <Button title="Aprovar" onPress={()=>void invoke('review_task',{p_completion:r.id,p_decision:'approved'},'Atividade aprovada. Saldo atualizado.')}/>
         <Button secondary title="Devolver para revisão" onPress={()=>void invoke('review_task',{p_completion:r.id,p_decision:'returned'},'Atividade devolvida, sem desconto. Se for de hoje, a criança pode reenviar.')}/>
       </View>)}
     </Card>
     <Card><Heading>Atividades cadastradas</Heading>
       {!tasks.length&&<Caption>Nenhuma atividade cadastrada.</Caption>}
       {editReminderMessage&&!editReminderId?<Notice>{editReminderMessage}</Notice>:null}
       {tasks.map(t=><View key={t.id} style={s.item}>
        <Copy>{t.title}</Copy><Caption>{children.find(ch=>ch.id===t.child_id)?.display_name} · {kinds[t.kind]} · {formatRecurrence(t)} {t.kind!=='habit'?formatBRL(t.amount_cents):''}</Caption>
        <Caption>{t.reminder_minutes?.length?'🕒 '+t.reminder_minutes.map(formatReminderTime).join(' · '):'Sem lembretes configurados'}</Caption>
        {editReminderId===t.id?<>
          <Text style={s.label}>Horários dos lembretes</Text>
          <TextInput accessibilityLabel="Editar horários dos lembretes" style={s.input} placeholder="08:00, 20:00" value={editReminderText} onChangeText={v=>{setEditReminderText(v);setEditReminderMessage('');}} maxLength={24} editable={!working}/>
          <Caption>Apague todos os horários para desligar os lembretes.</Caption>
          {editReminderMessage?<Notice>{editReminderMessage}</Notice>:null}
          <Button title="Salvar horários" onPress={()=>void saveReminders(t)}/>
          <Button title="Cancelar" secondary onPress={()=>{if(!working){setEditReminderId(null);setEditReminderMessage('');}}}/>
        </>:<Button title="Editar lembretes" secondary onPress={()=>{if(!working){setEditReminderId(t.id);setEditReminderText((t.reminder_minutes??[]).map(formatReminderTime).join(', '));setEditReminderMessage('');}}}/>}
        {confirmArchive===t.id?<><Notice>Arquivar esta atividade? O histórico será preservado.</Notice><Button title="Confirmar" onPress={()=>void invoke('archive_task',{p_task:t.id},'Atividade arquivada.').then(ok=>ok&&setConfirmArchive(null))}/><Button secondary title="Cancelar" onPress={()=>setConfirmArchive(null)}/></>:<Button title="Arquivar" secondary onPress={()=>setConfirmArchive(t.id)}/>}
       </View>)}
     </Card>
   </>}
   {!failed&&!loading&&!parent&&<Card>
     <Heading>🔔 Lembretes de hoje</Heading>
     {date!==clock.day?<Caption>Atualizando a agenda do novo dia...</Caption>:<>
       {dueCount>0?<View accessibilityLiveRegion="polite"><Notice>{dueCount===1?'Uma atividade precisa da sua atenção.':dueCount+' atividades precisam da sua atenção.'}</Notice></View>:null}
       {!agenda.length&&<Caption>Nenhum lembrete pendente por enquanto.</Caption>}
       {agenda.map(item=><View key={item.key} style={s.item}>
         <Copy>{item.task.title}</Copy>
         <Caption>{item.snoozed?'Adiado até ':item.due?'Hora de fazer · ':'Próximo horário · '}{item.minute>=1440?'amanhã':formatReminderTime(item.minute)}</Caption>
         <Caption>Horários: {(item.task.reminder_minutes??[]).map(formatReminderTime).join(' · ')}</Caption>
         {item.due?<><Button title="Concluí!" onPress={()=>void invoke('submit_task',{p_task:item.task.id},'Enviada para aprovação.')}/>
           <Button title="Adiar 10 min" secondary onPress={()=>setSnoozes(prev=>({...Object.fromEntries(Object.entries(prev).filter(([key])=>key.startsWith(date+':'))),[item.key]:Math.min(clock.minute+10,1440)}))}/></>:null}
       </View>)}
     </>}
     <Caption>Esta agenda atualiza enquanto você usa o aplicativo. Notificações com o app fechado ainda não estão ativadas.</Caption>
   </Card>}
   {!failed&&!loading&&!parent&&<Card><Heading>Minhas atividades de hoje</Heading>
     {!scheduled.length&&<Caption>Nenhuma atividade programada para hoje.</Caption>}
     {scheduled.map(t=>{
       const comp=completions.find(r=>r.task_id===t.id&&r.occurrence_date===date);
       return <View key={t.id} style={s.item}><Copy>{t.title}</Copy><Caption>{kinds[t.kind]} {t.kind!=='habit'?formatBRL(t.amount_cents):' · sem valor em dinheiro'}</Caption>
       {comp?.status==='approved'?<Caption>✓ Aprovada {t.kind!=='habit'?formatBRL(comp.credited_cents):''}</Caption>:comp?.status==='pending'?<Caption>⏳ Aguardando aprovação</Caption>:<Button title={comp?.status==='returned'?'Enviar novamente':'Concluí!'} onPress={()=>void invoke('submit_task',{p_task:t.id},'Enviada para aprovação.')}/>}
       </View>;
     })}</Card>}
   {!failed&&!loading&&<Card><Heading>Histórico do mês</Heading>
     {completions.filter(r=>r.status!=='pending'&&r.occurrence_date.startsWith(currentMonth)).length===0&&<Caption>Nenhuma atividade revisada neste mês.</Caption>}
     {completions.filter(r=>r.status!=='pending'&&r.occurrence_date.startsWith(currentMonth)).sort((a,b)=>b.occurrence_date.localeCompare(a.occurrence_date)||b.submitted_at.localeCompare(a.submitted_at)).slice(0,30).map(r=><View key={r.id} style={s.item}>
       <Copy>{r.title}</Copy><Caption>{parent?((children.find(ch=>ch.id===r.child_id)?.display_name??'Perfil')+' · '):''}{r.occurrence_date.split('-').reverse().join('/')} · {r.status==='approved'?'Aprovada':'Devolvida'} {r.status==='approved'&&r.kind!=='habit'?formatBRL(r.credited_cents):''}</Caption>
     </View>)}
   </Card>}
   {message?<Notice>{message}</Notice>:null}
 </>;
}
const s=StyleSheet.create({
 label:{fontSize:14,fontWeight:'700',color:c.text}, input:{borderWidth:1,borderColor:c.border,borderRadius:12,minHeight:48,padding:12,backgroundColor:c.surface,color:c.text,fontSize:16},row:{flexDirection:'row',flexWrap:'wrap',gap:8},
 pill:{paddingVertical:10,paddingHorizontal:12,borderWidth:1,borderColor:c.border,borderRadius:16},pillOn:{borderColor:c.primary,backgroundColor:c.primary},pillText:{fontWeight:'600',color:c.text},pillTextOn:{color:c.white},
 balance:{gap:8,paddingVertical:10,borderBottomColor:c.border,borderBottomWidth:1},sum:{fontSize:26,fontWeight:'800',color:c.primaryDeep},small:{fontSize:14,fontWeight:'600',color:c.muted},
 item:{gap:10,paddingVertical:12,borderBottomWidth:1,borderBottomColor:c.border},
});
