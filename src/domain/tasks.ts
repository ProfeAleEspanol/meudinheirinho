export type TaskKind = 'regular'|'habit'|'extra';
export type Recurrence = 'daily'|'weekly'|'once';
export type Task = {id:string;child_id:string;title:string;kind:TaskKind;amount_cents:number;recurrence:Recurrence;weekday:number|null;scheduled_date:string|null;starts_on:string;active:boolean};
export type Completion = {id:string;child_id:string;task_id:string;occurrence_date:string;title:string;kind:TaskKind;amount_cents:number;credited_cents:number;status:'pending'|'approved'|'returned';submitted_at:string};
export const kinds: Record<TaskKind,string>={regular:'Mesada',habit:'Hábito',extra:'Desafio extra'};
export const weekdays = ['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
export function parseCents(value:string):number|null {
 const m=/^(\d{1,2})(?:[,.](\d{1,2}))?$/.exec(value.trim());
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
