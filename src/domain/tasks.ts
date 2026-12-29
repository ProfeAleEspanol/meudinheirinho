export type TaskKind = 'regular'|'habit'|'extra';
export type Recurrence = 'daily'|'weekly'|'once';
export type Task = {id:string;child_id:string;title:string;kind:TaskKind;amount_cents:number;recurrence:Recurrence;weekday:number|null;scheduled_date:string|null;starts_on:string;active:boolean;reminder_minutes?:number[]};
export type Completion = {id:string;child_id:string;task_id:string;occurrence_date:string;title:string;kind:TaskKind;amount_cents:number;credited_cents:number;status:'pending'|'approved'|'returned';submitted_at:string};
export const kinds: Record<TaskKind,string>={regular:'Mesada',habit:'Hábito',extra:'Desafio extra'};
export const weekdays = ['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
export function parseCents(value:string):number|null {
 const m=/^(?:R\$\s*)?(\d{1,2})(?:[,.](\d{1,2}))?$/.exec(value.trim());
 if(!m)return null;
 const cents=Number(m[1])*100+Number((m[2]??'').padEnd(2,'0'));
 return Number.isSafeInteger(cents)&&cents>0&&cents<=5000?cents:null;
}
export function parseDate(value:string):string|null {
 const m=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
 if(!m)return null;
 const s=m[3]+'-'+m[2]+'-'+m[1]; const d=new Date(s+'T00:00:00Z');
 return !Number.isNaN(d.valueOf())&&d.toISOString().slice(0,10)===s?s:null;
}
export function dueToday(task:Task,today:string):boolean {
 if(!task.active||task.starts_on>today)return false;
 if(task.recurrence==='daily')return true;
 if(task.recurrence==='once')return task.scheduled_date===today;
 return task.weekday===((new Date(today+'T00:00:00Z').getUTCDay()+6)%7)+1;
}
export function sumApproved(rows:Completion[],child:string,month:string,kind:TaskKind):number {
 return rows.filter(r=>r.child_id===child&&r.occurrence_date.startsWith(month)&&r.kind===kind&&r.status==='approved').reduce((a,r)=>a+r.credited_cents,0);
}

export function parseReminderTimes(value:string):number[]|null {
 const text=value.trim();
 if(!text)return [];
 const parts=text.split(',').map(v=>v.trim());
 if(parts.length>3)return null;
 const times:number[]=[];
 for(const part of parts){
   const match=/^(\d{1,2}):(\d{2})$/.exec(part);
   if(!match)return null;
   const hour=Number(match[1]),minute=Number(match[2]);
   if(hour>23||minute>59)return null;
   const total=hour*60+minute;
   if(times.includes(total))return null;
   times.push(total);
 }
 return times.sort((a,b)=>a-b);
}
export function formatReminderTime(minutes:number):string {
 if(!Number.isInteger(minutes)||minutes<0||minutes>=1440)return '—';
 return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
}
const brazilFormatter=new Intl.DateTimeFormat('en-CA',{
 timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23',
});
export function brazilClock(epochMs:number):{day:string;minute:number} {
 const parts=brazilFormatter.formatToParts(new Date(epochMs));
 const val=(type:Intl.DateTimeFormatPartTypes)=>parts.find(p=>p.type===type)?.value??'';
 return {day:val('year')+'-'+val('month')+'-'+val('day'),minute:Number(val('hour'))*60+Number(val('minute'))};
}
export type AgendaItem={task:Task;minute:number;due:boolean;snoozed:boolean;key:string};
export function reminderAgenda(tasks:Task[],completions:Completion[],day:string,minute:number,snoozes:Record<string,number>):AgendaItem[] {
 const items:AgendaItem[]=[];
 for(const task of tasks){
   if(!dueToday(task,day))continue;
   const times=(task.reminder_minutes??[]).filter(t=>Number.isInteger(t)&&t>=0&&t<1440).sort((a,b)=>a-b);
   if(!times.length)continue;
   const completion=completions.find(row=>row.task_id===task.id&&row.occurrence_date===day);
   if(completion?.status==='pending'||completion?.status==='approved')continue;
   const key=day+':'+task.id;
   const dueTimes=times.filter(t=>t<=minute);
   const scheduled=dueTimes.length?dueTimes[dueTimes.length-1]:times[0];
   const snoozed=Number.isInteger(snoozes[key])&&snoozes[key]>minute;
   const effective=snoozed?snoozes[key]:scheduled;
   items.push({task,minute:effective,due:effective<=minute,snoozed,key});
 }
 return items.sort((a,b)=>Number(b.due)-Number(a.due)||a.minute-b.minute||a.task.id.localeCompare(b.task.id));
}
