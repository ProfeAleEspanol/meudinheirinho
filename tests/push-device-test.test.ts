import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {handleDeviceTest,type DeviceTestAdmin} from '../supabase/functions/send-reminders/device-test.ts';
const files=['20261228190545_family_auth_base.sql','20261228192337_parent_account_management.sql','20261228204344_task_tracking.sql','20261229010927_activity_reminders.sql','20261229022945_push_notifications.sql'].map(x=>'migrations/'+x).concat('migrations/20261229132928_push_device_test.sql');
const ids=Array.from({length:5},(_,i)=>'30000000-0000-4000-8000-'+String(i+1).padStart(12,'0'));
const ep=(i:number)=>'https://fcm.googleapis.com/fcm/send/fake-fixture-token-'+i+'Q7W8E9R0';
test('manual push test only claims an allowlisted, consenting active profile own device, once per five minutes',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
   create schema auth; create table auth.users(id uuid primary key);
   create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
   grant usage on schema auth to anon,authenticated,service_role;`);
  for(const file of files)await db.exec(await readFile(new URL('../supabase/'+file,import.meta.url),'utf8'));
  for(const id of ids)await db.query('insert into auth.users values ($1)',[id]);
  await db.exec('begin; set role service_role');
  await db.query("select public.admin_bootstrap_family($1,'Fixture A')",[ids[0]]);
  await db.query("select public.admin_bootstrap_family($1,'Fixture B')",[ids[1]]);
  const attach=async(p:string,u:string)=>(await db.query<{id:string}>("select public.admin_attach_child($1,$2,'Fixture') as id",[p,u])).rows[0].id;
  const a=await attach(ids[0],ids[2]),b=await attach(ids[1],ids[3]);
  const assume=async(uid:string,role='authenticated')=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);await db.exec('set role '+role);};
  const bool=async(q:string,p:unknown[]=[]) => (await db.query<{ok:boolean}>(q,p)).rows[0].ok;
  const settings=(id:string,on:boolean)=>bool('select public.set_push_settings($1,$2,1320,420) as ok',[id,on]);
  const register=(endpoint:string)=>bool('select public.register_push_device($1) as ok',[endpoint]);
  const allowed=()=>bool('select public.push_test_allowed() as ok');
  const claim=async(actor:string,endpoint:string)=>(await db.query<{endpoint:string|null}>('select public.claim_push_test_device($1,$2) as endpoint',[actor,endpoint])).rows[0].endpoint;
  async function denied(fn:()=>Promise<unknown>){await db.exec('savepoint expected_denial');await assert.rejects(fn);await db.exec('rollback to savepoint expected_denial; release savepoint expected_denial');}
  await assume(ids[0]);assert.equal(await settings(a,true),true);assert.equal(await allowed(),false);
  await assume(ids[1]);assert.equal(await settings(b,true),true);
  await assume(ids[2]);assert.equal(await register(ep(1)),true);assert.equal(await register(ep(2)),true);assert.equal(await allowed(),false);
  await denied(()=>claim(ids[2],ep(1)));
  await denied(()=>db.query('insert into app_private.push_test_targets values($1,now()+interval \'1 day\')',[a]));
  await assume(ids[3]);assert.equal(await register(ep(3)),true);
  await assume('','service_role');assert.equal(await claim(ids[2],ep(1)),null);
  await db.exec('reset role');
  await db.query("insert into app_private.push_test_targets values($1,now()+interval '1 day')",[a]);
  await assume(ids[2]);assert.equal(await allowed(),true);
  await assume(ids[3]);assert.equal(await allowed(),false);
  await assume('','service_role');
  assert.equal(await claim(ids[3],ep(3)),null);assert.equal(await claim(ids[3],ep(1)),null);assert.equal(await claim(ids[2],ep(3)),null);
  assert.equal(await claim(ids[2],ep(1)),ep(1));assert.equal(await claim(ids[2],ep(1)),null);assert.equal(await claim(ids[2],ep(2)),ep(2));
  await db.exec('reset role');await db.query("update app_private.push_devices set last_test_at=now()-interval '6 minutes' where child_id=$1",[a]);
  await assume('','service_role');assert.equal(await claim(ids[2],ep(1)),ep(1));
  await assume(ids[0]);assert.equal(await settings(a,false),true);
  await assume(ids[2]);assert.equal(await allowed(),false);
  await assume('','service_role');assert.equal(await claim(ids[2],ep(2)),null);
  await assume(ids[0]);assert.equal(await settings(a,true),true);
  await assume(ids[2]);assert.equal(await register(ep(4)),true);
  await db.exec('reset role');await db.query("update app_private.push_test_targets set expires_at=now()-interval '1 minute' where child_id=$1",[a]);
  await assume(ids[2]);assert.equal(await allowed(),false);
  await assume('','service_role');assert.equal(await claim(ids[2],ep(4)),null);
  await assume('','anon');await denied(()=>claim(ids[2],ep(4)));await denied(allowed);
  await db.exec('rollback');
 }finally{await db.close();}
});
test('manual test handler requires verified JWT, exact origin and own endpoint; reports provider acceptance separately',async()=>{
 const origin='https://example.org';let claims=0;let sends=0;
 const admin:DeviceTestAdmin={async authenticate(token){return token==='fixture-jwt'?ids[2]:null;},
  async claim(actor,endpoint){claims++;assert.equal(actor,ids[2]);return endpoint===ep(1)?ep(1):null;},
  async send(endpoint){sends++;assert.equal(endpoint,ep(1));return 201;}};
 const req=(body:unknown,token='fixture-jwt',site=origin)=>new Request(origin+'/test',{method:'POST',
  headers:{Origin:site,Authorization:'Bearer '+token,'x-push-test':'1','Content-Type':'application/json'},body:JSON.stringify(body)});
 const pre=await handleDeviceTest(new Request(origin+'/test',{method:'OPTIONS',headers:{Origin:origin}}),origin,admin);
 assert.equal(pre.status,204);assert.equal(pre.headers.get('Access-Control-Allow-Origin'),origin);
 assert.equal((await handleDeviceTest(req({endpoint:ep(1)},'invalid'),origin,admin)).status,401);
 assert.equal((await handleDeviceTest(req({endpoint:ep(1)},'fixture-jwt','https://bad.example'),origin,admin)).status,403);
 assert.equal((await handleDeviceTest(req({endpoint:ep(1),actor:ids[0]}),origin,admin)).status,400);
 assert.equal((await handleDeviceTest(req({endpoint:'https://bad.example/token'}),origin,admin)).status,400);
 assert.equal(claims,0);assert.equal(sends,0);
 assert.equal((await handleDeviceTest(req({endpoint:ep(2)}),origin,admin)).status,403);assert.equal(sends,0);
 const res=await handleDeviceTest(req({endpoint:ep(1)}),origin,admin);
 assert.equal(res.status,200);assert.deepEqual(await res.json(),{code:'accepted'});assert.equal(sends,1);
 const rejected={...admin,async send(){return 410;}};
 assert.equal((await handleDeviceTest(req({endpoint:ep(1)}),origin,rejected)).status,410);
});
