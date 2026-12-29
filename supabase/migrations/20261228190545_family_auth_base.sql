-- Phase 1: private family directory. No real family data or authentication secrets.
create schema if not exists app_private;
revoke all on schema app_private from public, anon, authenticated;
grant usage on schema app_private to authenticated;

create table public.families (
  id uuid primary key default gen_random_uuid(),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  timezone text not null default 'America/Sao_Paulo',
  created_at timestamptz not null default now()
);

create table public.memberships (
  user_id uuid primary key references auth.users(id) on delete cascade,
  family_id uuid not null references public.families(id) on delete cascade,
  role text not null check (role in ('parent', 'child')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (family_id, user_id, role)
);
create index memberships_family_idx on public.memberships(family_id);

create table public.children (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  user_id uuid not null unique,
  role text not null default 'child' check (role = 'child'),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 60),
  avatar text not null default '🌱' check (char_length(avatar) between 1 and 16),
  color text not null default '#69B7ED' check (color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz not null default now(),
  unique (family_id, id),
  foreign key (family_id, user_id, role)
    references public.memberships(family_id, user_id, role) on delete cascade
);
create index children_family_idx on public.children(family_id);

alter table public.families enable row level security;
alter table public.memberships enable row level security;
alter table public.children enable row level security;

revoke all on public.families, public.memberships, public.children
  from public, anon, authenticated;
grant select on public.families, public.memberships, public.children to authenticated;
grant select, insert, update, delete on public.families, public.memberships, public.children to service_role;

-- Non-exposed helper avoids recursive membership RLS. Results are only about the
-- current authenticated user; arbitrary family IDs do not disclose others' data.
create function app_private.is_active_member(target_family uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.user_id = (select auth.uid()) and m.family_id = target_family and m.active
  );
$$;

create function app_private.is_active_parent(target_family uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.user_id = (select auth.uid()) and m.family_id = target_family
      and m.active and m.role = 'parent'
  );
$$;

revoke all on function app_private.is_active_member(uuid) from public, anon, authenticated;
revoke all on function app_private.is_active_parent(uuid) from public, anon, authenticated;
grant execute on function app_private.is_active_member(uuid) to authenticated;
grant execute on function app_private.is_active_parent(uuid) to authenticated;

create policy families_member_read on public.families for select to authenticated
  using ((select app_private.is_active_member(id)));

create policy memberships_self_or_parent_read on public.memberships for select to authenticated
  using ((user_id = (select auth.uid()) and active)
    or (select app_private.is_active_parent(family_id)));

create policy children_self_or_parent_read on public.children for select to authenticated
  using ((user_id = (select auth.uid()) and (select app_private.is_active_member(family_id)))
    or (select app_private.is_active_parent(family_id)));

-- Provisioning is an administrative action. No client write policies or grants.
-- To add initial test accounts, an authorized adult/admin creates Auth users,
-- then inserts matching rows through a trusted backend. No signup by role metadata.
