import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createVapidSigner,handlePushRequest,validEndpoint,type PushAdmin} from '../supabase/functions/send-reminders/handler.ts';

const files=['20261228190545_family_auth_base.sql','20261228192337_parent_account_management.sql','20261228204344_task_tracking.sql','20261229010927_activity_reminders.sql'].map(x=>'migrations/'+x).concat('migrations/20261229022945_push_notifications.sql');
const ids=Array.from({length:5},(_,i)=>'20000000-0000-4000-8000-'+String(i+1).padStart(12,'0'));
const endpoint=(i:number)=>'https://fcm.googleapis.com/fcm/send/fake-fixture-token-'+i+'Q7W8E9R0';
test('push preferences and delivery claims enforce parental consent, ownership, recurrence, quiet hours and revocation',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth to anon,authenticated,service_role;`);
  for(const file of files)await db.exec(await readFile(new URL('../supabase/'+file,import.meta.url),'utf8'));
  for(const id of ids)await db.query('insert into auth.users values ($1)',[id]);
  await db.exec('begin; set role service_role');
  await db.query("select public.admin_bootstrap_family($1,'Fixture family 1')",[ids[0]]);
  await db.query("select public.admin_bootstrap_family($1,'Fixture family 2')",[ids[1]]);
  const attach=async(p:string,u:string)=>(await db.query<{id:string}>("select public.admin_attach_child($1,$2,'Fixture') as id",[p,u])).rows[0].id;
  const a=await attach(ids[0],ids[2]),b=await attach(ids[0],ids[3]),other=await attach(ids[1],ids[4]);
  const assume=async(uid:string,role='authenticated')=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);await db.exec('set role '+role);};
  const bool=async(q:string,p:unknown[]=[]) => (await db.query<{ok:boolean}>(q,p)).rows[0].ok;
  const settings=async()=> (await db.query<{child_id:string;enabled:boolean;quiet_start:number;quiet_end:number;device_count:number}>('select * from public.push_settings() order by child_id')).rows;
  const set=(id:string,on:boolean,start:number,end:number)=>bool('select public.set_push_settings($1,$2,$3,$4) as ok',[id,on,start,end]);
  const register=(e:string)=>bool('select public.register_push_device($1) as ok',[e]);
  const isRegistered=(e:string)=>bool('select public.push_device_registered($1) as ok',[e]);
  await db.exec('reset role');
  const clock=(await db.query<{minute:number;weekday:number;day:string}>(`select
    (extract(hour from now() at time zone 'America/Sao_Paulo')*60+extract(minute from now() at time zone 'America/Sao_Paulo'))::int as minute,
    extract(isodow from now() at time zone 'America/Sao_Paulo')::int as weekday,
    (now() at time zone 'America/Sao_Paulo')::date::text as day`)).rows[0];
  const open=[(clock.minute+1)%1440,(clock.minute+2)%1440] as const;
  // PostgreSQL transactions abort on exceptions; isolate expected denials in savepoints.
  async function denied(fn:()=>Promise<unknown>){await db.exec('savepoint expected_denial');await assert.rejects(fn);await db.exec('rollback to savepoint expected_denial; release savepoint expected_denial');}
  await assume(ids[0]);
  assert.equal((await settings()).length,2);assert.ok((await settings()).every(x=>!x.enabled&&x.quiet_start===1320&&x.quiet_end===420));
  assert.equal(await set(other,true,...open),false);
  await assume(ids[2]);
  assert.equal((await settings()).length,1);assert.equal((await settings())[0].child_id,a);
  assert.equal(await set(a,true,...open),false);
  await denied(()=>register(endpoint(0)));
  await denied(()=>db.query('select * from app_private.push_devices'));
  await denied(()=>db.query('select * from public.claim_push_due()'));
  await assume(ids[0]);
  assert.equal(await set(a,true,...open),true);
  assert.equal(await set(b,true,...open),true);
  await denied(()=>set(a,true,0,0));
  await denied(()=>register(endpoint(9))); // parent cannot register a child device
  const task=async(child:string,key:string,recurrence='daily',weekday:number|null=null,date:string|null=null)=>{
   await db.query("select public.create_tasks_with_reminders($1::uuid[],'Fixture','habit',0,$2,$3,$4,$5,$6::integer[])",[[child],recurrence,weekday,date,key,[clock.minute]]);
  };
  await task(a,'fixture-daily');
  await task(a,'fixture-duplicate'); // same minute consolidates
  await task(b,'fixture-weekly','weekly',clock.weekday);
  await assume(ids[2]);
  await denied(()=>register('https://bad.example/fake-fixture-token-123456789012345'));
  assert.equal(await register(endpoint(1)),true);
  assert.equal(await register(endpoint(1)),true);
  assert.equal(await isRegistered(endpoint(1)),true);
  await assume(ids[3]);
  assert.equal(await register(endpoint(1)),false);
  assert.equal(await isRegistered(endpoint(1)),false);
  assert.equal(await register(endpoint(2)),true);
  await assume(ids[0]);
  assert.equal(await set(b,true,clock.minute,(clock.minute+1)%1440),true);
  await assume('', 'service_role');
  const claims=async()=> (await db.query<{attempt_id:string}>('select * from public.claim_push_due()')).rows;
  const validate=async(id:string)=>(await db.query<{endpoint:string|null}>('select public.validate_push_attempt($1) as endpoint',[id])).rows[0].endpoint;
  const first=await claims();assert.equal(first.length,1);assert.equal(await validate(first[0].attempt_id),endpoint(1));
  assert.equal((await claims()).length,0);
  await assume(ids[2]);
  // Complete both same-time tasks; revalidation must suppress pending occurrences.
  const tasks=(await db.query<{id:string}>('select id from public.tasks')).rows;
  assert.equal(tasks.length,2);
  for(const t of tasks)await db.query('select public.submit_task($1)',[t.id]);
  await assume('','service_role');
  assert.equal(await validate(first[0].attempt_id),null);
  await assume(ids[0]);
  assert.equal(await set(b,true,...open),true);
  await assume('','service_role');
  const second=await claims();assert.equal(second.length,1);assert.equal(await validate(second[0].attempt_id),endpoint(2));
  assert.equal(await bool('select public.expire_push_device($1) as ok',[second[0].attempt_id]),true);
  assert.equal(await validate(second[0].attempt_id),null);
  await assume(ids[3]);assert.equal(await isRegistered(endpoint(2)),false);
  assert.equal(await register(endpoint(3)),true);
  assert.equal(await bool('select public.unregister_push_device($1) as ok',[endpoint(3)]),true);
  assert.equal(await isRegistered(endpoint(3)),false);
  assert.equal(await register(endpoint(3)),true);
  await assume(ids[0]);assert.equal(await set(a,false,...open),true);
  await assume(ids[2]);assert.equal(await isRegistered(endpoint(1)),false);
  await denied(()=>register(endpoint(1)));
  await db.exec('reset role');await db.query('update public.memberships set active=false where user_id=$1',[ids[3]]);
  await assume(ids[3]);assert.equal((await settings()).length,0);assert.equal(await isRegistered(endpoint(3)),false);await denied(()=>register(endpoint(3)));
  await assume('','anon');await denied(()=>db.query('select * from public.push_settings()'));await denied(()=>db.query('select * from public.claim_push_due()'));
  await db.exec('rollback');
 }finally{await db.close();}
});
test('VAPID Web Push signer validates endpoints and signs audience-bound ES256 JWT',async()=>{
 const keys=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
 const jwk=await crypto.subtle.exportKey('jwk',keys.privateKey);
 const sign=await createVapidSigner(jwk,'https://example.org');
 const now=Date.now(),auth=await sign(endpoint(1),now);
 assert.equal(await sign(endpoint(2),now+100),auth);
 const match=/^vapid t=([^,]+), k=([A-Za-z0-9_-]{87})$/.exec(auth)!;
 assert.ok(match);
 const [header,payload,signature]=match[1].split('.');
 const decode=(s:string)=>JSON.parse(Buffer.from(s,'base64url').toString('utf8'));
 assert.equal(decode(header).alg,'ES256');assert.equal(decode(payload).aud,'https://fcm.googleapis.com');
 assert.equal(decode(payload).exp,Math.floor(now/1000)+7200);assert.equal(decode(payload).sub,'https://example.org');
 assert.equal(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},keys.publicKey,Buffer.from(signature,'base64url'),new TextEncoder().encode(header+'.'+payload)),true);
 for(const invalid of ['http://fcm.googleapis.com/fcm/send/token','https://fcm.googleapis.com.evil.example/fcm/send/tokenlong123','https://fcm.googleapis.com:443/fcm/send/tokenlong1234567','https://fcm.googleapis.com/fcm/send/../tokenlong1234567','https://fcm.googleapis.com/fcm/send/tokenlong1234567?redirect=1','https://web.push.apple.com/%2e%2e/tokenlong1234567890'])assert.equal(validEndpoint(invalid),false);
 assert.ok(validEndpoint('https://web.push.apple.com/tokenlong1234567890123456789'));
 assert.ok(validEndpoint('https://updates.push.services.mozilla.com/wpush/v2/token-long'));
});
test('worker denies unauthenticated calls, respects pause and skips changed tasks/unsafe endpoints',async()=>{
 let claims=0;const expired:string[]=[];const sent:string[]=[];
 const admin:PushAdmin={async claim(){claims++;return ['a','b','c','d','e'];},async validate(id){return id==='a'?null:id==='b'?'https://evil.example/tokenlong1234567890':endpoint(id.charCodeAt(0));},async send(e){sent.push(e);return e===endpoint(100)?410:e===endpoint(101)?500:201;},async expire(id){expired.push(id);}};
 const secret='fixture-secret-that-is-not-a-real-key';
 const req=(token:string,method='POST')=>new Request('https://example.org',{method,headers:{'x-reminder-token':token}});
 assert.equal((await handlePushRequest(req('invalid'),secret,true,admin)).status,401);
 assert.equal((await handlePushRequest(req(secret,'GET'),secret,true,admin)).status,405);
 assert.equal((await handlePushRequest(req(secret),secret,false,admin)).status,503);
 assert.equal(claims,0);
 const result=await handlePushRequest(req(secret),secret,true,admin);
 assert.deepEqual(await result.json(),{claimed:5,accepted:1,skipped:2,expired:1,failed:1});
 assert.deepEqual(expired,['d']);assert.equal(sent.length,3);
});

test('service worker shows only fixed generic notifications and does not cache private data',async()=>{
 const vm=await import('node:vm');
 const sw=await readFile(new URL('../public/reminder-sw.js',import.meta.url),'utf8');
 const handlers:Record<string,(event:{waitUntil:(p:Promise<unknown>)=>void;notification?:{close:()=>void};data?:unknown})=>void>={};
 const shown:{title:string;options:Record<string,unknown>}[]=[];let opened='';
 vm.runInNewContext(sw,{self:{
  addEventListener:(name:string,handler:typeof handlers[string])=>{handlers[name]=handler;},
  registration:{showNotification:async(title:string,options:Record<string,unknown>)=>shown.push({title,options})},
  clients:{openWindow:async(url:string)=>{opened=url;},claim:async()=>{}},skipWaiting:async()=>{},
 }});
 assert.equal(handlers.fetch,undefined);
 let pending:Promise<unknown>|undefined;
 handlers.push({waitUntil:p=>{pending=p;},data:{secret:'private-fixture'}});await pending;
 assert.equal(shown[0].title,'Meu Dinheirinho');assert.equal(JSON.stringify(shown).includes('private-fixture'),false);
 assert.equal(shown[0].options.tag,'activity-reminders');
 handlers.notificationclick({waitUntil:p=>{pending=p;},notification:{close:()=>{}}});await pending;assert.equal(opened,'/');
 const manifest=JSON.parse(await readFile(new URL('../public/manifest.webmanifest',import.meta.url),'utf8'));
 assert.equal(manifest.display,'standalone');assert.equal(manifest.start_url,'/');
 for(const icon of manifest.icons)assert.ok((await readFile(new URL('../public'+icon.src,import.meta.url))).length>1024);
});
