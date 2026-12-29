-- One-device manual test. No cron or automatic sending is enabled by this migration.
-- Only an administrator may temporarily allow a confirmed fictitious child profile.
create table app_private.push_test_targets (
 child_id uuid primary key references public.children(id) on delete cascade,
 expires_at timestamptz not null
);
alter table app_private.push_test_targets enable row level security;
revoke all on app_private.push_test_targets from public,anon,authenticated,service_role;
alter table app_private.push_devices add column last_test_at timestamptz;
create function app_private.push_test_allowed()
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from app_private.push_test_targets t
   join public.children c on c.id=t.child_id
   join public.memberships m on m.user_id=c.user_id and m.family_id=c.family_id and m.role='child' and m.active
   join app_private.push_preferences p on p.child_id=c.id and p.enabled
   where c.user_id=(select auth.uid()) and t.expires_at>now())
$$;
create function app_private.claim_push_test_device(p_actor uuid,p_endpoint text)
returns text language plpgsql security definer set search_path='' as $$
declare v_endpoint text;
begin
 -- Actor is derived from a verified Auth access token by the Edge Function, not supplied by the client.
 if p_actor is null or not app_private.valid_push_endpoint(p_endpoint) then return null; end if;
 update app_private.push_devices d set last_test_at=now()
 from public.children c,public.memberships m,app_private.push_preferences p,app_private.push_test_targets t
 where d.child_id=c.id and c.user_id=p_actor and d.endpoint=p_endpoint
 and m.user_id=c.user_id and m.family_id=c.family_id and m.role='child' and m.active
 and p.child_id=c.id and p.enabled and t.child_id=c.id and t.expires_at>now()
 and (d.last_test_at is null or d.last_test_at<=now()-interval '5 minutes')
 returning d.endpoint into v_endpoint;
 return v_endpoint;
end
$$;
create function public.push_test_allowed() returns boolean language sql stable security invoker set search_path='' as $$
 select app_private.push_test_allowed()
$$;
create function public.claim_push_test_device(p_actor uuid,p_endpoint text)
returns text language sql security invoker set search_path='' as $$
 select app_private.claim_push_test_device(p_actor,p_endpoint)
$$;
revoke all on function app_private.push_test_allowed(),public.push_test_allowed(),app_private.claim_push_test_device(uuid,text),public.claim_push_test_device(uuid,text) from public,anon,authenticated,service_role;
grant execute on function app_private.push_test_allowed(),public.push_test_allowed() to authenticated;
grant execute on function app_private.claim_push_test_device(uuid,text),public.claim_push_test_device(uuid,text) to service_role;
