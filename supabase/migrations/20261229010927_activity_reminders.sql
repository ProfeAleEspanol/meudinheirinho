-- Optional per-activity reminder schedule. Times are minutes after midnight
-- in America/Sao_Paulo. Existing tasks remain valid without reminders.
create function app_private.valid_reminder_minutes(v integer[])
returns boolean language sql immutable security invoker set search_path='' as $$
  select case
    when v is null then false
    when cardinality(v)=0 then true
    when cardinality(v)>3 or array_ndims(v)<>1 or array_lower(v,1)<>1 then false
    else array_position(v,null) is null
      and 0<=all(v) and 1439>=all(v)
      and v=(select array_agg(distinct minute order by minute) from unnest(v) as u(minute))
  end
$$;
revoke all on function app_private.valid_reminder_minutes(integer[]) from public,anon,authenticated;
grant execute on function app_private.valid_reminder_minutes(integer[]) to service_role;

alter table public.tasks
  add column reminder_minutes integer[] not null default '{}'::integer[],
  add constraint tasks_reminder_minutes_valid check (app_private.valid_reminder_minutes(reminder_minutes));

-- Keep the earlier API available for older clients during rollout. Creation
-- with reminders is atomic and uses the existing authorization and validation.
create function app_private.create_tasks_with_reminders(
  p_children uuid[],p_title text,p_kind text,p_amount integer,p_recurrence text,
  p_weekday smallint,p_date date,p_request text,p_reminders integer[])
returns integer language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid:=(select auth.uid());
  v_family uuid;
  v_count integer;
begin
  select family_id into v_family from public.memberships
    where user_id=v_actor and role='parent' and active for update;
  if v_family is null then raise exception 'Access denied' using errcode='42501'; end if;
  if not app_private.valid_reminder_minutes(p_reminders) then
    raise exception 'Invalid reminder times' using errcode='22023';
  end if;
  if exists(select 1 from public.tasks
    where family_id=v_family and created_by=v_actor and request_key=p_request
      and child_id=any(p_children) and reminder_minutes is distinct from p_reminders)
  then raise exception 'Request already used' using errcode='22023'; end if;
  v_count:=app_private.create_tasks(p_children,p_title,p_kind,p_amount,p_recurrence,p_weekday,p_date,p_request);
  update public.tasks set reminder_minutes=p_reminders
    where family_id=v_family and created_by=v_actor and request_key=p_request and child_id=any(p_children);
  return v_count;
end
$$;

create function app_private.set_task_reminders(p_task uuid,p_reminders integer[])
returns boolean language plpgsql security definer set search_path='' as $$
declare v_family uuid;
begin
  select family_id into v_family from public.memberships
    where user_id=(select auth.uid()) and role='parent' and active for update;
  if v_family is null then raise exception 'Access denied' using errcode='42501'; end if;
  if not app_private.valid_reminder_minutes(p_reminders) then
    raise exception 'Invalid reminder times' using errcode='22023';
  end if;
  update public.tasks t set reminder_minutes=p_reminders
    where t.id=p_task and t.family_id=v_family and t.active
      and exists(select 1 from public.children c join public.memberships m
        on m.user_id=c.user_id and m.family_id=c.family_id
        where c.id=t.child_id and c.family_id=t.family_id and m.role='child' and m.active);
  return found;
end
$$;

create function public.create_tasks_with_reminders(
  p_children uuid[],p_title text,p_kind text,p_amount integer,p_recurrence text,
  p_weekday smallint,p_date date,p_request text,p_reminders integer[])
returns integer language sql security invoker set search_path='' as $$
  select app_private.create_tasks_with_reminders(p_children,p_title,p_kind,p_amount,p_recurrence,p_weekday,p_date,p_request,p_reminders)
$$;
create function public.set_task_reminders(p_task uuid,p_reminders integer[])
returns boolean language sql security invoker set search_path='' as $$
  select app_private.set_task_reminders(p_task,p_reminders)
$$;

-- Calendar and clock from the same server timestamp for the agenda, not for authorizing credits.
create function public.task_clock() returns jsonb language sql stable security invoker set search_path='' as $$
  select jsonb_build_object('day',(now() at time zone 'America/Sao_Paulo')::date::text,
    'epoch_ms',floor(extract(epoch from now())*1000)::bigint)
$$;
revoke all on function public.task_clock(),public.create_tasks_with_reminders(uuid[],text,text,integer,text,smallint,date,text,integer[]),
  public.set_task_reminders(uuid,integer[]),app_private.create_tasks_with_reminders(uuid[],text,text,integer,text,smallint,date,text,integer[]),
  app_private.set_task_reminders(uuid,integer[]) from public,anon,authenticated;
grant execute on function public.task_clock(),public.create_tasks_with_reminders(uuid[],text,text,integer,text,smallint,date,text,integer[]),
  public.set_task_reminders(uuid,integer[]),app_private.create_tasks_with_reminders(uuid[],text,text,integer,text,smallint,date,text,integer[]),
  app_private.set_task_reminders(uuid,integer[]) to authenticated;
