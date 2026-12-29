-- Phase 3B. Applied in the dedicated pilot after authorization.
-- Default disabled; no cron, secrets, notifications or extensions installed.
create table app_private.push_preferences (
 child_id uuid primary key references public.children(id) on delete cascade,
 enabled boolean not null default false,
 quiet_start integer not null default 1320 check(quiet_start between 0 and 1439),
 quiet_end integer not null default 420 check(quiet_end between 0 and 1439),
 check(quiet_start<>quiet_end)
);
create table app_private.push_devices (
 id uuid primary key default gen_random_uuid(),
 child_id uuid not null references public.children(id) on delete cascade,
 endpoint text not null unique,
 created_at timestamptz not null default now()
);
create index push_devices_child_idx on app_private.push_devices(child_id);
create table app_private.push_attempts (
 id uuid primary key default gen_random_uuid(),
 device_id uuid not null references app_private.push_devices(id) on delete cascade,
 slot timestamptz not null,
 unique(device_id,slot)
);
create index push_attempts_slot_idx on app_private.push_attempts(slot);
alter table app_private.push_preferences enable row level security;
alter table app_private.push_devices enable row level security;
alter table app_private.push_attempts enable row level security;
revoke all on app_private.push_preferences,app_private.push_devices,app_private.push_attempts from public,anon,authenticated;
grant usage on schema app_private to service_role;
-- Fixed HTTPS origins; no ports, credentials, query, fragmentation, redirects or arbitrary URLs.
create function app_private.valid_push_endpoint(p_endpoint text)
returns boolean language sql immutable security invoker set search_path='' as $$
 select coalesce(length(p_endpoint) between 40 and 2048 and p_endpoint ~
 '^https://(fcm[.]googleapis[.]com/fcm/send/|updates[.]push[.]services[.]mozilla[.]com/wpush/v2/|web[.]push[.]apple[.]com/)[A-Za-z0-9_.~:/%+-]+$',false)
$$;
create function app_private.push_settings()
returns table(child_id uuid,enabled boolean,quiet_start integer,quiet_end integer,device_count bigint)
language sql stable security definer set search_path='' as $$
 select c.id,coalesce(p.enabled,false),coalesce(p.quiet_start,1320),coalesce(p.quiet_end,420),
   (select count(*) from app_private.push_devices d where d.child_id=c.id)
 from public.children c join public.memberships m on m.user_id=c.user_id and m.family_id=c.family_id and m.active and m.role='child'
 left join app_private.push_preferences p on p.child_id=c.id
 where c.user_id=(select auth.uid()) or app_private.is_active_parent(c.family_id)
$$;
create function app_private.set_push_settings(p_child uuid,p_enabled boolean,p_quiet_start integer,p_quiet_end integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_child uuid;
begin
 select c.id into v_child from public.children c join public.memberships m on m.user_id=c.user_id and m.active and m.role='child'
 where c.id=p_child and app_private.is_active_parent(c.family_id) for update of m;
 if v_child is null then return false; end if;
 if p_enabled is null or p_quiet_start is null or p_quiet_end is null
   or p_quiet_start not between 0 and 1439 or p_quiet_end not between 0 and 1439 or p_quiet_start=p_quiet_end then
   raise exception 'Invalid quiet hours' using errcode='22023';
 end if;
 insert into app_private.push_preferences(child_id,enabled,quiet_start,quiet_end)
 values(v_child,p_enabled,p_quiet_start,p_quiet_end)
 on conflict(child_id) do update set enabled=excluded.enabled,quiet_start=excluded.quiet_start,quiet_end=excluded.quiet_end;
 if not p_enabled then delete from app_private.push_devices d where d.child_id=v_child; end if;
 return true;
end
$$;
create function app_private.register_push_device(p_endpoint text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_child uuid; v_owner uuid;
begin
 select c.id into v_child from public.children c join public.memberships m on m.user_id=c.user_id and m.role='child' and m.active
 where c.user_id=(select auth.uid()) for update of m;
 if v_child is null or not exists(select 1 from app_private.push_preferences p where p.child_id=v_child and p.enabled)
 then raise exception 'Not enabled' using errcode='42501'; end if;
 if not app_private.valid_push_endpoint(p_endpoint) then raise exception 'Invalid push endpoint' using errcode='22023'; end if;
 select d.child_id into v_owner from app_private.push_devices d where d.endpoint=p_endpoint;
 if v_owner is not null then return v_owner=v_child; end if;
 if (select count(*) from app_private.push_devices d where d.child_id=v_child)>=5 then
   raise exception 'Device limit' using errcode='22023';
 end if;
 insert into app_private.push_devices(child_id,endpoint) values(v_child,p_endpoint) on conflict(endpoint) do nothing;
 return exists(select 1 from app_private.push_devices d where d.child_id=v_child and d.endpoint=p_endpoint);
end
$$;
create function app_private.push_device_registered(p_endpoint text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from app_private.push_devices d join public.children c on c.id=d.child_id
 join public.memberships m on m.user_id=c.user_id and m.active
 join app_private.push_preferences p on p.child_id=c.id and p.enabled
 where c.user_id=(select auth.uid()) and d.endpoint=p_endpoint)
$$;
create function app_private.unregister_push_device(p_endpoint text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 delete from app_private.push_devices d using public.children c where d.child_id=c.id and c.user_id=(select auth.uid()) and d.endpoint=p_endpoint;
 return found;
end
$$;
-- Blocking an account revokes its subscriptions even if the old JWT is valid.
create function app_private.revoke_push_on_disable()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.active and not new.active and old.role='child' then
   delete from app_private.push_devices d using public.children c where d.child_id=c.id and c.user_id=new.user_id;
   update app_private.push_preferences p set enabled=false from public.children c where p.child_id=c.id and c.user_id=new.user_id;
 end if;
 return new;
end
$$;
create trigger revoke_push_on_disable after update of active on public.memberships
for each row execute function app_private.revoke_push_on_disable();
create function app_private.push_is_quiet(p_minute integer,p_start integer,p_end integer)
returns boolean language sql immutable security invoker set search_path='' as $$
 select case when p_start<p_end then p_minute>=p_start and p_minute<p_end else p_minute>=p_start or p_minute<p_end end
$$;
-- Never return task titles or financial values; one anonymous notification per device/minute.
-- This helper also revalidates the current settings, task recurrence and completion just before sending.
create function app_private.push_due_devices(p_slot timestamptz,p_now timestamptz)
returns table(device_id uuid) language sql stable security definer set search_path='' as $$
 with clock as (
   select (p_slot at time zone 'America/Sao_Paulo')::date as day,
   (extract(hour from p_slot at time zone 'America/Sao_Paulo')*60+extract(minute from p_slot at time zone 'America/Sao_Paulo'))::int as minute,
   (extract(hour from p_now at time zone 'America/Sao_Paulo')*60+extract(minute from p_now at time zone 'America/Sao_Paulo'))::int as current_minute
 )
 select d.id from app_private.push_devices d
 join app_private.push_preferences p on p.child_id=d.child_id and p.enabled
 join public.children c on c.id=d.child_id
 join public.memberships m on m.user_id=c.user_id and m.family_id=c.family_id and m.active and m.role='child'
 cross join clock k
 where d.created_at<=p_slot+interval '1 minute' and not app_private.push_is_quiet(k.minute,p.quiet_start,p.quiet_end)
 and not app_private.push_is_quiet(k.current_minute,p.quiet_start,p.quiet_end)
 and exists(select 1 from public.tasks t where t.child_id=d.child_id and t.active and t.starts_on<=k.day
   and k.minute=any(t.reminder_minutes)
   and (t.recurrence='daily' or (t.recurrence='weekly' and t.weekday=extract(isodow from k.day)) or (t.recurrence='once' and t.scheduled_date=k.day))
   and not exists(select 1 from public.task_completions a where a.task_id=t.id and a.occurrence_date=k.day and a.status in('pending','approved')))
$$;
create function app_private.claim_push_due()
returns table(attempt_id uuid) language plpgsql security definer set search_path='' as $$
declare v_now timestamptz:=now(); v_slot timestamptz:=date_trunc('minute',now());
begin
 delete from app_private.push_attempts a where a.slot<v_now-interval '7 days';
 return query
 insert into app_private.push_attempts(device_id,slot)
 select d.device_id,v_slot from app_private.push_due_devices(v_slot,v_now) d order by d.device_id limit 200
 on conflict(device_id,slot) do nothing returning id;
end
$$;
create function app_private.validate_push_attempt(p_attempt uuid)
returns text language sql stable security definer set search_path='' as $$
 select d.endpoint from app_private.push_attempts a join app_private.push_devices d on d.id=a.device_id
 where a.id=p_attempt and a.slot<=now() and now()<a.slot+interval '90 seconds'
 and exists(select 1 from app_private.push_due_devices(a.slot,now()) due where due.device_id=d.id)
$$;
-- Expired subscriptions are deleted only if the attempt still belongs to that device.
create function app_private.expire_push_device(p_attempt uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 delete from app_private.push_devices d using app_private.push_attempts a where a.id=p_attempt and a.device_id=d.id;
 return found;
end
$$;
create function public.push_settings() returns table(child_id uuid,enabled boolean,quiet_start integer,quiet_end integer,device_count bigint)
language sql stable security invoker set search_path='' as $$ select * from app_private.push_settings() $$;
create function public.set_push_settings(p_child uuid,p_enabled boolean,p_quiet_start integer,p_quiet_end integer)
returns boolean language sql security invoker set search_path='' as $$ select app_private.set_push_settings(p_child,p_enabled,p_quiet_start,p_quiet_end) $$;
create function public.register_push_device(p_endpoint text) returns boolean language sql security invoker set search_path='' as $$ select app_private.register_push_device(p_endpoint) $$;
create function public.push_device_registered(p_endpoint text) returns boolean language sql stable security invoker set search_path='' as $$ select app_private.push_device_registered(p_endpoint) $$;
create function public.unregister_push_device(p_endpoint text) returns boolean language sql security invoker set search_path='' as $$ select app_private.unregister_push_device(p_endpoint) $$;
create function public.claim_push_due() returns table(attempt_id uuid)
language sql security invoker set search_path='' as $$ select * from app_private.claim_push_due() $$;
create function public.validate_push_attempt(p_attempt uuid) returns text language sql stable security invoker set search_path='' as $$ select app_private.validate_push_attempt(p_attempt) $$;
create function public.expire_push_device(p_attempt uuid) returns boolean language sql security invoker set search_path='' as $$ select app_private.expire_push_device(p_attempt) $$;
-- Explicit per-function grants, never grant schema-wide execution.
revoke all on function app_private.valid_push_endpoint(text),app_private.push_settings(),app_private.set_push_settings(uuid,boolean,integer,integer),
 app_private.register_push_device(text),app_private.push_device_registered(text),app_private.unregister_push_device(text),app_private.revoke_push_on_disable(),
 app_private.push_is_quiet(integer,integer,integer),app_private.push_due_devices(timestamptz,timestamptz),app_private.claim_push_due(),app_private.validate_push_attempt(uuid),app_private.expire_push_device(uuid),
 public.push_settings(),public.set_push_settings(uuid,boolean,integer,integer),public.register_push_device(text),public.push_device_registered(text),public.unregister_push_device(text),
 public.claim_push_due(),public.validate_push_attempt(uuid),public.expire_push_device(uuid) from public,anon,authenticated,service_role;
grant execute on function app_private.push_settings(),app_private.set_push_settings(uuid,boolean,integer,integer),app_private.register_push_device(text),
 app_private.push_device_registered(text),app_private.unregister_push_device(text),public.push_settings(),public.set_push_settings(uuid,boolean,integer,integer),
 public.register_push_device(text),public.push_device_registered(text),public.unregister_push_device(text) to authenticated;
grant execute on function app_private.claim_push_due(),app_private.validate_push_attempt(uuid),app_private.expire_push_device(uuid),
 public.claim_push_due(),public.validate_push_attempt(uuid),public.expire_push_device(uuid) to service_role;
