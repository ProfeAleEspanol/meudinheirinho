import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { handleAccountRequest, type AccountAdmin } from '../supabase/functions/manage-child-account/handler.ts';

const ids = Array.from({length:7},(_,i)=>'00000000-0000-4000-8000-'+(i+1).toString().padStart(12,'0'));
test('trusted RPCs atomically provision and disable only within active parent family', async () => {
  const db=new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to anon,authenticated,service_role;
    `);
    await db.exec(await readFile(new URL('../supabase/migrations/20261228190545_family_auth_base.sql',import.meta.url),'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/20261228192337_parent_account_management.sql',import.meta.url),'utf8'));
    for(const id of ids) await db.query('insert into auth.users values ($1)',[id]);
    await db.exec('set role service_role');
    await db.query("select public.admin_bootstrap_family($1,'Example family A')",[ids[0]]);
    await db.query("select public.admin_bootstrap_family($1,'Example family B')",[ids[1]]);
    await assert.rejects(db.query("select public.admin_bootstrap_family($1,'Duplicate')",[ids[0]]));
    const childA=(await db.query<{id:string}>("select public.admin_attach_child($1,$2,'Sample A') as id",[ids[0],ids[2]])).rows[0].id;
    const childB=(await db.query<{id:string}>("select public.admin_attach_child($1,$2,'Sample B') as id",[ids[1],ids[3]])).rows[0].id;
    await assert.rejects(db.query("select public.admin_attach_child($1,$2,'Denied')",[ids[2],ids[4]]));
    await assert.rejects(db.query("select public.admin_attach_child($1,$2,'')",[ids[0],ids[4]]));
    assert.equal((await db.query("select * from public.memberships where user_id=$1",[ids[4]])).rows.length,0);
    assert.equal((await db.query<{result:boolean}>("select public.admin_disable_child($1,$2) as result",[ids[0],childB])).rows[0].result,false);
    assert.equal((await db.query<{result:boolean}>("select public.admin_disable_child($1,$2) as result",[ids[0],childA])).rows[0].result,true);
    assert.equal((await db.query<{result:boolean}>("select public.admin_disable_child($1,$2) as result",[ids[0],childA])).rows[0].result,true);
    await assert.rejects(db.query("select public.admin_attach_child($1,$2,'Denied')",[ids[2],ids[4]]));
    assert.equal((await db.query("select * from public.families")).rows.length,2);
    await db.exec('reset role');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[ids[2]]);
    await db.exec('set role authenticated');
    assert.equal((await db.query("select * from public.children")).rows.length,0);
    for (const role of ['authenticated','anon']) {
      await db.exec('reset role; set role '+role);
      await assert.rejects(db.query("select public.admin_bootstrap_family($1,'Denied')",[ids[4]]));
      await assert.rejects(db.query("select public.admin_attach_child($1,$2,'Denied')",[ids[0],ids[4]]));
      await assert.rejects(db.query<{result:boolean}>("select public.admin_disable_child($1,$2)",[ids[0],childB]));
    }
  } finally { await db.close(); }
});

test('edge request authorization, input restrictions, no client-controlled role/family', async () => {
  let created=0, attached=0, disabled=0;
  const admin: AccountAdmin={
    async authenticate(token){return token==='parent' ? ids[0] : token==='child' ? ids[2] : null;},
    async activeParent(actor){return actor===ids[0];},
    async canCreate(){return true;},
    async createAuthUser(email,password){assert.equal(email,'example@example.com');assert.equal(password,'example-test123');created++;return ids[4];},
    async attachChild(actor,user,name){assert.equal(actor,ids[0]);assert.equal(user,ids[4]);assert.equal(name,'Example');attached++;return ids[5];},
    async disableChild(actor,child){assert.equal(actor,ids[0]);disabled++;return child===ids[5];}
  };
  const valid={action:'create',email:'EXAMPLE@example.com ',password:'example-test123',name:' Example ',adultControlsEmail:true,role:'parent',family_id:ids[1]};
  const send=(token:string,body:unknown)=>handleAccountRequest(new Request('https://example.invalid/manage-child-account',{method:'POST',headers:token ? {authorization:'Bearer '+token} : {},body:JSON.stringify(body)}),admin);
  assert.equal((await send('',valid)).status,401);
  assert.equal((await send('bad',valid)).status,401);
  assert.equal((await send('child',valid)).status,403);
  assert.equal((await send('parent',{...valid,password:'1234'})).status,400);
  assert.equal((await send('parent',{...valid,adultControlsEmail:false})).status,400);
  assert.equal((await send('parent',{...valid,email:'not-email'})).status,400);
  assert.equal(created,0);
  admin.canCreate=async()=>false;
  assert.equal((await send('parent',valid)).status,409);
  assert.equal(created,0);
  admin.canCreate=async()=>true;
  const success=await send('parent',valid);
  assert.equal(success.status,201);assert.deepEqual(await success.json(),{ok:true,childId:ids[5]});
  assert.equal(created,1);assert.equal(attached,1);
  assert.equal((await send('child',{action:'disable',childId:ids[5]})).status,403);
  assert.equal((await send('parent',{action:'disable',childId:ids[6]})).status,404);
  assert.equal((await send('parent',{action:'disable',childId:ids[5]})).status,200);
  assert.equal(disabled,2);
  admin.attachChild=async()=>null;
  assert.equal((await send('parent',valid)).status,503);
});
