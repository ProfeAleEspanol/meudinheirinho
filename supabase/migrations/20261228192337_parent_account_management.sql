-- Only the trusted server/admin may run these transactional operations.
-- SECURITY INVOKER: no anonymous/authenticated caller can use this RPC.
create function public.admin_bootstrap_family(p_parent uuid, p_name text)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_family uuid;
begin
  insert into public.families(display_name) values (btrim(p_name)) returning id into v_family;
  insert into public.memberships(user_id,family_id,role) values (p_parent,v_family,'parent');
  return v_family;
end;
$$;

create function public.admin_attach_child(p_actor uuid, p_user uuid, p_name text)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_family uuid; v_child uuid;
begin
  -- Lock the acting parent's membership and family, then revalidate authorization.
  select family_id into v_family from public.memberships
    where user_id=p_actor and active and role='parent' for update;
  if v_family is null then raise exception 'Access denied' using errcode='42501'; end if;
  perform id from public.families where id=v_family for update;
  if (select count(*) from public.children where family_id=v_family) >= 10 then
    raise exception 'Pilot limit reached' using errcode='22023';
  end if;
  insert into public.memberships(user_id,family_id,role) values (p_user,v_family,'child');
  insert into public.children(family_id,user_id,display_name)
    values(v_family,p_user,btrim(p_name)) returning id into v_child;
  return v_child;
end;
$$;

create function public.admin_disable_child(p_actor uuid, p_child uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare v_family uuid;
begin
  select family_id into v_family from public.memberships
    where user_id=p_actor and active and role='parent' for update;
  if v_family is null then raise exception 'Access denied' using errcode='42501'; end if;
  update public.memberships m set active=false
    from public.children c
    where c.id=p_child and c.family_id=v_family
      and m.family_id=v_family and m.user_id=c.user_id and m.role='child';
  return found;
end;
$$;

revoke all on function public.admin_bootstrap_family(uuid,text) from public, anon, authenticated;
revoke all on function public.admin_attach_child(uuid,uuid,text) from public, anon, authenticated;
revoke all on function public.admin_disable_child(uuid,uuid) from public, anon, authenticated;
grant execute on function public.admin_bootstrap_family(uuid,text) to service_role;
grant execute on function public.admin_attach_child(uuid,uuid,text) to service_role;
grant execute on function public.admin_disable_child(uuid,uuid) to service_role;
