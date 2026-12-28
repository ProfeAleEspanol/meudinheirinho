import { useCallback,useEffect,useRef,useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAuth } from '@/auth/AuthProvider';
import { Button, Caption, Card, Copy, Heading, Notice, Progress } from '@/components/ui';
import { formatBRL, progressPercent, REGULAR_LIMIT_CENTS } from '@/domain/money';
import { dueToday, kinds, parseCents,parseDate,sumApproved,weekdays,type Completion,type Recurrence,type Task,type TaskKind } from '@/domain/tasks';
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
 const [tasks,setTasks]=useState<Task[]>([]);
 const [completions,setCompletions]=useState<Completion[]>([]);
 const [loading,setLoading]=useState(true);
 const [failed,setFailed]=useState(false);
 const [message,setMessage]=useState('');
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
 const [confirmArchive,setConfirmArchive]=useState<string|null>(null);
 const requestKey=useRef('');
 const familyId=auth.membership?.family_id;
 const refresh=useCallback(async()=>{
    if(!supabase||!familyId)return;
    const revision=++loadRevision.current;
    setLoading(true);setFailed(false);
    try{
      const today=await supabase.rpc('task_today');
      if(today.error||typeof today.data!=='string')throw new Error();
      const d=today.data,month=d.slice(0,7)+'-01';
      const [t,entries]=await Promise.all([
        loadAll<Task>('tasks',familyId),
        loadAll<Completion>('task_completions',familyId,month),
      ]);
      if(!alive.current||revision!==loadRevision.current)return;
      setDate(d);setTasks(t);setCompletions(entries);
    }catch{if(alive.current&&revision===loadRevision.current){setFailed(true);setTasks([]);setCompletions([]);}}
    finally{if(alive.current&&revision===loadRevision.current)setLoading(false);}
 },[familyId]);
 useEffect(()=>{let mounted=true;void Promise.resolve().then(()=>{if(mounted){alive.current=true;void refresh();}});return()=>{mounted=false;alive.current=false;};},[refresh]);
 const invoke=async(name:string,body:Record<string,unknown>,success:string)=>{
   if(!supabase||busy.current)return false;
   busy.current=true;setWorking(true);setMessage('');
   try{
     const r=await supabase.rpc(name,body);
     if(r.error||r.data===false){setMessage('Não foi possível concluir. Atualize e confira a atividade antes de tentar novamente.');return false;}
     setMessage(success);await refresh();return true;
   }catch{setMessage('Não foi possível concluir. Confira sua conexão.');return false;}
   finally{busy.current=false;if(alive.current)setWorking(false);}
 };
 function change(){requestKey.current='';setMessage('');}
 async function create(){
   if(busy.current)return;
   const active=auth.children?.filter(x=>x.active).map(x=>x.id)??[];
   const target=ids.filter(x=>active.includes(x));
   const cents=kind==='habit'?0:parseCents(amount);
   const once=recurrence==='once'?parseDate(specificDate):null;
   if(!title.trim()||!target.length||cents===null||(recurrence==='once'&&(!once||once<date))){setMessage('Informe a atividade, pelo menos uma criança, valor válido e data válida.');return;}
   requestKey.current ||= Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'-'+Math.random().toString(36).slice(2);
   if(await invoke('create_tasks',{p_children:target,p_title:title,p_kind:kind,p_amount:cents,p_recurrence:recurrence,p_weekday:recurrence==='weekly'?weekday:null,p_date:once,p_request:requestKey.current},'Atividade cadastrada.')){
     setTitle('');setIds([]);setOpen(false);requestKey.current='';
   }
 }
 if(auth.mode!=='ready')return null;
 const children=auth.children??[];
 const scheduled=tasks.filter(t=>dueToday(t,date));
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
       {!open?<Button title="Nova tarefa, hábito ou desafio" onPress={()=>setOpen(true)}/>:<>
         <Text style={s.label}>Nome da atividade</Text>
         <TextInput style={s.input} value={title} accessibilityLabel="Nome da atividade" onChangeText={v=>{change();setTitle(v);}} editable={!working} maxLength={100}/>
         <Text style={s.label}>Para quem?</Text>
         <View style={s.row}>{children.filter(ch=>ch.active).map(ch=><Choice key={ch.id} label={ch.display_name} chosen={ids.includes(ch.id)} onPress={()=>{if(working)return;change();setIds(prev=>prev.includes(ch.id)?prev.filter(x=>x!==ch.id):[...prev,ch.id]);}}/>)}</View>
         {!children.some(ch=>ch.active)&&<Notice>Crie o acesso de uma criança primeiro.</Notice>}
         <Caption>Selecione mais de uma criança para uma tarefa compartilhada. Cada uma conclui a própria atividade.</Caption>
         <Text style={s.label}>Tipo</Text>
         <View style={s.row}>{(Object.keys(kinds) as TaskKind[]).map(k=><Choice key={k} label={kinds[k]} chosen={kind===k} onPress={()=>{if(!working){change();setKind(k);setAmount(k==='extra'?'1,00':'0,30');}}}/>)}</View>
         {kind!=='habit'&&<><Text style={s.label}>Valor por conclusão (R$)</Text><TextInput style={s.input} value={amount} onChangeText={v=>{change();setAmount(v);}} accessibilityLabel="Valor por conclusão" keyboardType="decimal-pad" editable={!working}/></>}
         {kind==='habit'&&<Caption>Hábitos não somam dinheiro.</Caption>}
         <Text style={s.label}>Frequência</Text>
         <View style={s.row}>{([{k:'daily',l:'Diária'},{k:'weekly',l:'Semanal'},{k:'once',l:'Uma vez'}] as {k:Recurrence,l:string}[]).map(x=><Choice key={x.k} label={x.l} chosen={recurrence===x.k} onPress={()=>{if(!working){change();setRecurrence(x.k);}}}/>)}</View>
         {recurrence==='weekly'&&<View style={s.row}>{weekdays.map((d,i)=><Choice key={d} label={d} chosen={weekday===i+1} onPress={()=>{if(!working){change();setWeekday(i+1);}}}/>)}</View>}
         {recurrence==='once'&&<><Text style={s.label}>Data (DD/MM/AAAA)</Text><TextInput style={s.input} value={specificDate} maxLength={10} onChangeText={v=>{change();setSpecificDate(v);}} editable={!working}/></>}
         <Button title={working?'Salvando...':'Salvar atividade'} onPress={()=>void create()}/>
         <Button title="Cancelar" secondary onPress={()=>{if(!working){setOpen(false);change();}}}/>
       </>}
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
       {tasks.map(t=><View key={t.id} style={s.item}>
        <Copy>{t.title}</Copy><Caption>{children.find(ch=>ch.id===t.child_id)?.display_name} · {kinds[t.kind]} · {formatRecurrence(t)} {t.kind!=='habit'?formatBRL(t.amount_cents):''}</Caption>
        {confirmArchive===t.id?<><Notice>Arquivar esta atividade? O histórico será preservado.</Notice><Button title="Confirmar" onPress={()=>void invoke('archive_task',{p_task:t.id},'Atividade arquivada.').then(ok=>ok&&setConfirmArchive(null))}/><Button secondary title="Cancelar" onPress={()=>setConfirmArchive(null)}/></>:<Button title="Arquivar" secondary onPress={()=>setConfirmArchive(t.id)}/>}
       </View>)}
     </Card>
   </>}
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
