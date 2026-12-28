-- Task assignments and completion history. One row per child, even for shared tasks.
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null,
  child_id uuid not null,
  created_by uuid not null,
  request_key text not null check (length(request_key) between 8 and 100),
  title text not null check (length(btrim(title)) between 1 and 100),
  kind text not null check (kind in ('regular','habit','extra')),
  amount_cents integer not null check (amount_cents between 0 and 5000),
  recurrence text not null check (recurrence in ('daily','weekly','once')),
  weekday smallint,
  scheduled_date date,
  starts_on date not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check ((kind='habit' and amount_cents=0) or (kind<>'habit' and amount_cents>0)),
  check ((recurrence='weekly' and weekday is not null and weekday between 1 and 7 and scheduled_date is null)
    or (recurrence='once' and weekday is null and scheduled_date is not null and scheduled_date>=starts_on)
    or (recurrence='daily' and weekday is null and scheduled_date is null)),
  foreign key (family_id,child_id) references public.children(family_id,id) on delete cascade,
  unique (family_id,child_id,id),
  unique (created_by,request_key,child_id)
);
create index tasks_child_idx on public.tasks(family_id,child_id);
create table public.task_completions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null,
  child_id uuid not null,
  task_id uuid not null,
  occurrence_date date not null,
  title text not null,
  kind text not null check (kind in ('regular','habit','extra')),
  amount_cents integer not null check (amount_cents between 0 and 5000),
  credited_cents integer not null default 0 check (credited_cents>=0 and credited_cents<=amount_cents),
  status text not null default 'pending' check (status in ('pending','approved','returned')),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid,
  check ((status='approved' and reviewed_at is not null and reviewed_by is not null)
    or (status='returned' and credited_cents=0 and reviewed_at is not null and reviewed_by is not null)
    or (status='pending' and credited_cents=0 and reviewed_at is null and reviewed_by is null)),
  foreign key (family_id,child_id,task_id) references public.tasks(family_id,child_id,id) on delete cascade,
  unique (task_id,occurrence_date),
  unique (family_id,child_id,id)
);
create index task_completions_month_idx on public.task_completions(child_id,occurrence_date,status);
create index task_completions_family_idx on public.task_completions(family_id,status,occurrence_date);
create table public.task_events (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null,
  child_id uuid not null,
  completion_id uuid not null,
  actor_id uuid not null,
  event_type text not null check (event_type in ('submitted','approved','returned')),
  credited_cents integer not null default 0 check (credited_cents between 0 and 5000),
  occurred_at timestamptz not null default now(),
  foreign key (family_id,child_id,completion_id) references public.task_completions(family_id,child_id,id) on delete cascade
);
create index task_events_completion_idx on public.task_events(completion_id);
alter table public.task_events enable row level security;
alter table public.tasks enable row level security;
alter table public.task_completions enable row level security;
revoke all on public.tasks,public.task_completions,public.task_events from public,anon,authenticated;
grant select on public.tasks,public.task_completions,public.task_events to authenticated;
grant select,insert,update,delete on public.tasks,public.task_completions,public.task_events to service_role;
create policy tasks_member_read on public.tasks for select to authenticated
using ((select app_private.is_active_parent(family_id)) or exists (
  select 1 from public.children c where c.id=tasks.child_id and c.family_id=tasks.family_id and c.user_id=(select auth.uid())
));
create policy completions_member_read on public.task_completions for select to authenticated
using ((select app_private.is_active_parent(family_id)) or exists (
  select 1 from public.children c where c.id=task_completions.child_id and c.family_id=task_completions.family_id and c.user_id=(select auth.uid())
));

create policy events_member_read on public.task_events for select to authenticated
using ((select app_private.is_active_parent(family_id)) or exists (
  select 1 from public.children c where c.id=task_events.child_id and c.family_id=task_events.family_id and c.user_id=(select auth.uid())
));

-- Server calendar (Brazil pilot). Privileged writes stay behind private functions
-- with explicit auth.uid(), membership checks and fully qualified identifiers.
create function public.task_today() returns date language sql stable security invoker set search_path='' as $$
  select (now() at time zone 'America/Sao_Paulo')::date
$$;
create function app_private.create_tasks(p_children uuid[],p_title text,p_kind text,p_amount integer,p_recurrence text,p_weekday smallint,p_date date,p_request text)
returns integer language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=(select auth.uid()); v_family uuid; v_child uuid; v_count integer:=0; v_today date:=public.task_today(); v_existing public.tasks%rowtype;
begin
  select family_id into v_family from public.memberships where user_id=v_actor and role='parent' and active for update;
  if v_family is null then raise exception 'Access denied' using errcode='42501'; end if;
  if p_children is null or cardinality(p_children) not between 1 and 10 or p_request is null or length(p_request) not between 8 and 100 then
    raise exception 'Invalid assignment' using errcode='22023';
  end if;
  -- All requested profiles must be active in the actor's family.
  for v_child in select distinct x from unnest(p_children) x loop
    if not exists(select 1 from public.children c join public.memberships m on m.user_id=c.user_id and m.family_id=c.family_id
      where c.id=v_child and c.family_id=v_family and m.active and m.role='child') then raise exception 'Access denied' using errcode='42501'; end if;
    select * into v_existing from public.tasks where created_by=v_actor and request_key=p_request and child_id=v_child;
    if found then
      if v_existing.title is distinct from btrim(p_title) or v_existing.kind is distinct from p_kind or v_existing.amount_cents is distinct from p_amount
        or v_existing.recurrence is distinct from p_recurrence or v_existing.weekday is distinct from p_weekday or v_existing.scheduled_date is distinct from p_date
      then raise exception 'Request already used' using errcode='22023'; end if;
    else
      insert into public.tasks(family_id,child_id,created_by,request_key,title,kind,amount_cents,recurrence,weekday,scheduled_date,starts_on)
        values(v_family,v_child,v_actor,p_request,btrim(p_title),p_kind,p_amount,p_recurrence,p_weekday,p_date,v_today);
    end if;
    v_count:=v_count+1;
  end loop;
  return v_count;
end;
$$;
create function app_private.archive_task(p_task uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_family uuid;
begin
  select family_id into v_family from public.memberships where user_id=(select auth.uid()) and role='parent' and active for update;
  if v_family is null then raise exception 'Access denied' using errcode='42501'; end if;
  update public.tasks set active=false where id=p_task and family_id=v_family;
  return found;
end;
$$;
create function app_private.submit_task(p_task uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=(select auth.uid()); v_family uuid; v_child uuid; v_task public.tasks%rowtype; v_today date:=public.task_today(); v_id uuid;v_record_event boolean:=false;
begin
  select family_id into v_family from public.memberships where user_id=v_actor and role='child' and active for update;
  if v_family is null then raise exception 'Access denied' using errcode='42501'; end if;
  select id into v_child from public.children where user_id=v_actor and family_id=v_family;
  select * into v_task from public.tasks where id=p_task and family_id=v_family and child_id=v_child and active for update;
  if not found then raise exception 'Access denied' using errcode='42501'; end if;
  if v_today<v_task.starts_on or (v_task.recurrence='weekly' and extract(isodow from v_today)<>v_task.weekday)
    or (v_task.recurrence='once' and v_today<>v_task.scheduled_date)
  then raise exception 'Not scheduled today' using errcode='22023'; end if;
  insert into public.task_completions(family_id,child_id,task_id,occurrence_date,title,kind,amount_cents)
    values(v_family,v_child,p_task,v_today,v_task.title,v_task.kind,v_task.amount_cents)
    on conflict(task_id,occurrence_date) do nothing returning id into v_id;
  if v_id is not null then v_record_event:=true; end if;
  if v_id is null then
    select id into v_id from public.task_completions where task_id=p_task and occurrence_date=v_today;
    update public.task_completions set status='pending',submitted_at=now(),reviewed_at=null,reviewed_by=null
      where id=v_id and status='returned';
    v_record_event:=found;
  end if;
  if v_record_event then insert into public.task_events(family_id,child_id,completion_id,actor_id,event_type) values(v_family,v_child,v_id,v_actor,'submitted'); end if;
  return v_id;
end;
$$;
create function app_private.review_task(p_completion uuid,p_decision text)
returns integer language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=(select auth.uid());v_family uuid;v_completion public.task_completions%rowtype;v_credit integer:=0;v_total integer;v_month date;
begin
  select family_id into v_family from public.memberships where user_id=v_actor and role='parent' and active for update;
  if v_family is null then raise exception 'Access denied' using errcode='42501'; end if;
  if p_decision not in ('approved','returned') or p_decision is null then raise exception 'Invalid decision' using errcode='22023'; end if;
  select * into v_completion from public.task_completions where id=p_completion and family_id=v_family for update;
  if not found then raise exception 'Access denied' using errcode='42501'; end if;
  -- Idempotency: an approved entry is immutable; retry returns existing credit.
  if v_completion.status<>'pending' then
    if v_completion.status=p_decision then return v_completion.credited_cents; end if;
    raise exception 'Already reviewed' using errcode='22023';
  end if;
  -- Serialize monthly credit calculations for this child, even with two parents.
  perform id from public.children where id=v_completion.child_id and family_id=v_family for update;
  if p_decision='approved' then
    if v_completion.kind='regular' then
      v_month:=date_trunc('month',v_completion.occurrence_date)::date;
      select coalesce(sum(credited_cents),0)::integer into v_total from public.task_completions
        where child_id=v_completion.child_id and family_id=v_family and kind='regular' and status='approved'
          and occurrence_date>=v_month and occurrence_date<(v_month+interval '1 month');
      v_credit:=least(v_completion.amount_cents,greatest(5000-v_total,0));
    elsif v_completion.kind='extra' then v_credit:=v_completion.amount_cents; end if;
  end if;
  update public.task_completions set status=p_decision,credited_cents=v_credit,reviewed_by=v_actor,reviewed_at=now() where id=p_completion;
  insert into public.task_events(family_id,child_id,completion_id,actor_id,event_type,credited_cents) values(v_family,v_completion.child_id,p_completion,v_actor,p_decision,v_credit);
  return v_credit;
end;
$$;
-- Invoker wrappers expose only narrowly authorized operations via PostgREST.
create function public.create_tasks(p_children uuid[],p_title text,p_kind text,p_amount integer,p_recurrence text,p_weekday smallint,p_date date,p_request text)
returns integer language sql security invoker set search_path='' as $$
  select app_private.create_tasks(p_children,p_title,p_kind,p_amount,p_recurrence,p_weekday,p_date,p_request)
$$;
create function public.archive_task(p_task uuid) returns boolean language sql security invoker set search_path='' as $$ select app_private.archive_task(p_task) $$;
create function public.submit_task(p_task uuid) returns uuid language sql security invoker set search_path='' as $$ select app_private.submit_task(p_task) $$;
create function public.review_task(p_completion uuid,p_decision text) returns integer language sql security invoker set search_path='' as $$ select app_private.review_task(p_completion,p_decision) $$;
revoke all on function public.task_today() from public,anon,authenticated;
grant execute on function public.task_today() to authenticated;
revoke all on function app_private.create_tasks(uuid[],text,text,integer,text,smallint,date,text),app_private.archive_task(uuid),app_private.submit_task(uuid),app_private.review_task(uuid,text),
  public.create_tasks(uuid[],text,text,integer,text,smallint,date,text),public.archive_task(uuid),public.submit_task(uuid),public.review_task(uuid,text) from public,anon,authenticated;
grant execute on function app_private.create_tasks(uuid[],text,text,integer,text,smallint,date,text),app_private.archive_task(uuid),app_private.submit_task(uuid),app_private.review_task(uuid,text),
  public.create_tasks(uuid[],text,text,integer,text,smallint,date,text),public.archive_task(uuid),public.submit_task(uuid),public.review_task(uuid,text) to authenticated;
