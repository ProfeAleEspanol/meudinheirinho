import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const ids = {
  parent1: '00000000-0000-4000-8000-000000000001',
  child1: '00000000-0000-4000-8000-000000000002',
  child2: '00000000-0000-4000-8000-000000000003',
  parent2: '00000000-0000-4000-8000-000000000004',
  child3: '00000000-0000-4000-8000-000000000005',
  unassigned: '00000000-0000-4000-8000-000000000006',
  family1: '00000000-0000-4000-8000-000000000011',
  family2: '00000000-0000-4000-8000-000000000012',
};

test('Postgres RLS restricts family directory and prevents client writes', async () => {
  const db = new PGlite();
  try {
    // Isolated local simulation of Supabase Auth helpers and roles only.
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth to anon, authenticated, service_role;
      grant execute on function auth.uid() to anon, authenticated, service_role;
    `);
    await db.exec(await readFile(new URL('../supabase/migrations/20261228185211_family_auth_base.sql', import.meta.url), 'utf8'));
    for (const id of [ids.parent1, ids.child1, ids.child2, ids.parent2, ids.child3, ids.unassigned]) {
      await db.query('insert into auth.users(id) values ($1)', [id]);
    }
    await db.query("insert into public.families(id,display_name) values ($1,'Example A'),($2,'Example B')", [ids.family1, ids.family2]);
    for (const [id,family,role] of [
      [ids.parent1,ids.family1,'parent'],[ids.child1,ids.family1,'child'],[ids.child2,ids.family1,'child'],
      [ids.parent2,ids.family2,'parent'],[ids.child3,ids.family2,'child'],
    ]) await db.query('insert into public.memberships(user_id,family_id,role) values ($1,$2,$3)', [id,family,role]);
    for (const [id,family,name] of [[ids.child1,ids.family1,'Sample A'],[ids.child2,ids.family1,'Sample B'],[ids.child3,ids.family2,'Sample C']]) {
      await db.query('insert into public.children(user_id,family_id,display_name) values ($1,$2,$3)', [id,family,name]);
    }
    // A cross-family child foreign key must fail even for a privileged writer.
    await assert.rejects(db.query("insert into public.children(user_id,family_id,display_name) values ($1,$2,'Invalid')", [ids.parent1,ids.family2]));
    const assume = async (role: 'authenticated' | 'anon', uid: string) => {
      await db.exec('reset role');
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);
      await db.exec('set role '+role);
    };
    const rows = async (table: 'families'|'memberships'|'children') => (await db.query('select * from public.'+table)).rows.length;
    await assume('anon', '');
    await assert.rejects(db.query('select * from public.children'));
    await assume('authenticated', ids.parent1);
    assert.equal(await rows('families'),1); assert.equal(await rows('memberships'),3); assert.equal(await rows('children'),2);
    await assert.rejects(db.query("update public.memberships set role='parent' where user_id=$1", [ids.child1]));
    await assert.rejects(db.query("insert into public.families(display_name) values ('No')"));
    await assume('authenticated', ids.child1);
    assert.equal(await rows('memberships'),1); assert.equal(await rows('children'),1); assert.equal(await rows('families'),1);
    assert.equal((await db.query<{user_id:string}>('select user_id from public.children')).rows[0].user_id, ids.child1);
    await assert.rejects(db.query("update public.children set display_name='No'"));
    await assume('authenticated', ids.parent2);
    assert.equal(await rows('families'),1); assert.equal(await rows('memberships'),2); assert.equal(await rows('children'),1);
    await assume('authenticated', ids.unassigned);
    assert.equal(await rows('families'),0); assert.equal(await rows('memberships'),0); assert.equal(await rows('children'),0);
    await db.exec('reset role');
    await db.query('update public.memberships set active=false where user_id=$1',[ids.child1]);
    await assume('authenticated', ids.child1);
    assert.equal(await rows('families'),0); assert.equal(await rows('memberships'),0); assert.equal(await rows('children'),0);
  } finally {
    await db.close();
  }
});
