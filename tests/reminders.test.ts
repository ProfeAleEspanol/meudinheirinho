import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {brazilClock,formatReminderTime,parseReminderTimes,reminderAgenda,type Task,type Completion} from '../src/domain/tasks.ts';

test('reminder time input, Brazilian calendar and agenda behavior',()=>{
 assert.deepEqual(parseReminderTimes(''),[]);
 assert.deepEqual(parseReminderTimes('20:00, 8:00, 12:05'),[480,725,1200]);
 assert.deepEqual(parseReminderTimes('00:00, 23:59'),[0,1439]);
 for(const invalid of ['24:00','08:60','08:00, 08:00','08:00,','1:1','8:00, 9:00, 10:00, 11:00']){
   assert.equal(parseReminderTimes(invalid),null);
 }
 assert.equal(formatReminderTime(485),'08:05');
 assert.deepEqual(brazilClock(Date.parse('2026-12-29T02:55:00Z')),{day:'2026-12-28',minute:1435});
 assert.deepEqual(brazilClock(Date.parse('2026-12-29T03:00:00Z')),{day:'2026-12-29',minute:0});
 const day='2026-12-28';
 const task:Task={id:'task-a',child_id:'child-a',title:'Fixture',kind:'habit',amount_cents:0,recurrence:'daily',weekday:null,scheduled_date:null,starts_on:day,active:true,reminder_minutes:[480,1200]};
 const future={...task,id:'task-b',reminder_minutes:[1260]};
 const anotherDay={...task,id:'task-c',recurrence:'weekly' as const,weekday:2};
 const archived={...task,id:'task-d',active:false};
 const noTimes={...task,id:'task-e',reminder_minutes:[]};
 const pending:Completion={id:'completion-a',child_id:'child-a',task_id:task.id,occurrence_date:day,title:'Fixture',kind:'habit',amount_cents:0,credited_cents:0,status:'pending',submitted_at:'2026-12-28T10:00:00Z'};
 const tasks=[task,future,anotherDay,archived,noTimes];
 const initial=reminderAgenda(tasks,[],day,500,{});
 assert.deepEqual(initial.map(x=>[x.task.id,x.minute,x.due]),[['task-a',480,true],['task-b',1260,false]]);
 const snoozed=reminderAgenda(tasks,[],day,500,{[day+':task-a']:510});
 assert.equal(snoozed[0].snoozed,true);assert.equal(snoozed[0].due,false);assert.equal(snoozed[0].minute,510);
 assert.equal(reminderAgenda(tasks,[],day,510,{[day+':task-a']:510})[0].due,true);
 assert.deepEqual(reminderAgenda(tasks,[pending],day,1200,{}).map(x=>x.task.id),['task-b']);
 assert.deepEqual(reminderAgenda(tasks,[{...pending,status:'approved'}],day,1200,{}).map(x=>x.task.id),['task-b']);
 assert.equal(reminderAgenda(tasks,[{...pending,status:'returned'}],day,1200,{})[0].minute,1200);
 assert.equal(reminderAgenda([task],[],day,1435,{[day+':task-a']:1440})[0].due,false);
 assert.equal(reminderAgenda([task],[],'2026-12-29',480,{[day+':task-a']:1440})[0].due,true);
});

const ids=Array.from({length:5},(_,i)=>'10000000-0000-4000-8000-'+String(i+1).padStart(12,'0'));
const migrations=['20261228190545_family_auth_base.sql','20261228192337_parent_account_management.sql','20261228204344_task_tracking.sql','20261229010927_activity_reminders.sql'];
test('scheduled reminders stay atomic, private and parent-controlled',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth to anon,authenticated,service_role;`);
  for(const file of migrations.slice(0,-1))await db.exec(await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8'));
  for(const id of ids)await db.query('insert into auth.users values ($1)',[id]);
  await db.exec('set role service_role');
  await db.query("select public.admin_bootstrap_family($1,'Fixture A')",[ids[0]]);
  await db.query("select public.admin_bootstrap_family($1,'Fixture B')",[ids[1]]);
  const child=async(p:string,u:string)=>(await db.query<{id:string}>("select public.admin_attach_child($1,$2,'Fixture') as id",[p,u])).rows[0].id;
  const first=await child(ids[0],ids[2]),second=await child(ids[0],ids[3]),other=await child(ids[1],ids[4]);
  const assume=async(uid:string,role='authenticated')=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);await db.exec('set role '+role);};
  await assume(ids[0]);
  await db.query("select public.create_tasks($1::uuid[],'Legacy','habit',0,'daily',null,null,'legacy-key')",[[first]]);
  await db.exec('reset role');
  await db.exec(await readFile(new URL('../supabase/migrations/'+migrations[3],import.meta.url),'utf8'));
  await assume(ids[0]);
  const existing=await db.query<{reminder_minutes:number[]}>('select reminder_minutes from public.tasks');
  assert.deepEqual(existing.rows[0].reminder_minutes,[]);
  const create=(children:string[],times:unknown,key='reminder-key')=>db.query<{n:number}>("select public.create_tasks_with_reminders($1::uuid[],'New','habit',0,'daily',null,null,$2,$3::integer[]) as n",[children,key,times]);
  const rows=async()=>(await db.query<{id:string;child_id:string;reminder_minutes:number[];request_key:string}>('select id,child_id,reminder_minutes,request_key from public.tasks order by id')).rows;
  assert.equal((await create([first,second],[480,1200])).rows[0].n,2);
  assert.equal((await create([first,second],[480,1200])).rows[0].n,2);
  assert.equal((await rows()).length,3);
  await assert.rejects(create([first,second],[500,1200]));
  await assert.rejects(create([first,other],[480],'cross-family-key'));
  for(const bad of [[-1],[1440],[480,480],[600,400],[1,2,3,4],[null],null]){
    await assert.rejects(create([first],bad,'invalid-key'));
  }
  assert.equal((await rows()).length,3);
  const firstTask=(await rows()).find(row=>row.child_id===first&&row.request_key==='reminder-key')!;
  const update=(id:string,times:unknown)=>db.query<{ok:boolean}>('select public.set_task_reminders($1,$2::integer[]) as ok',[id,times]);
  assert.equal((await update(firstTask.id,[540])).rows[0].ok,true);
  await assert.rejects(update(firstTask.id,[1440]));
  await assert.rejects(db.query("update public.tasks set reminder_minutes='{0}'"));
  const current=(await rows()).find(row=>row.id===firstTask.id)!;
  assert.deepEqual(current.reminder_minutes,[540]);
  await assume(ids[1]);
  assert.equal((await rows()).length,0);
  assert.equal((await update(firstTask.id,[0])).rows[0].ok,false);
  await assume(ids[2]);
  assert.equal((await rows()).length,2);
  await assert.rejects(update(firstTask.id,[0]));
  await assert.rejects(create([first],[0],'child-attempt'));
  const clock=(await db.query<{c:{day:string;epoch_ms:number}}>('select public.task_clock() as c')).rows[0].c;
  assert.equal(brazilClock(clock.epoch_ms).day,clock.day);
  await assume(ids[0]);
  assert.equal((await update(firstTask.id,[])).rows[0].ok,true);
  assert.deepEqual((await rows()).find(r=>r.id===firstTask.id)!.reminder_minutes,[]);
  await db.query('select public.archive_task($1)',[firstTask.id]);
  assert.equal((await update(firstTask.id,[100])).rows[0].ok,false);
  await db.exec('reset role');
  await db.query('update public.memberships set active=false where user_id=$1',[ids[2]]);
  await assume(ids[2]);assert.equal((await rows()).length,0);
  await assume('','anon');
  await assert.rejects(db.query('select public.task_clock()'));
  await assert.rejects(update(firstTask.id,[0]));
 }finally{await db.close();}
});
