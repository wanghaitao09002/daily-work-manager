create table if not exists public.work_manager_states (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.work_manager_states enable row level security;

drop policy if exists "Users can read own work manager state" on public.work_manager_states;
create policy "Users can read own work manager state"
on public.work_manager_states
for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Users can insert own work manager state" on public.work_manager_states;
create policy "Users can insert own work manager state"
on public.work_manager_states
for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "Users can update own work manager state" on public.work_manager_states;
create policy "Users can update own work manager state"
on public.work_manager_states
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can delete own work manager state" on public.work_manager_states;
create policy "Users can delete own work manager state"
on public.work_manager_states
for delete
to authenticated
using (auth.uid() = user_id);

-- Member login support.
-- Run this whole file in the Supabase SQL editor before member accounts can
-- read or update tasks across accounts. Do not open work_manager_states to
-- members; these functions return only the signed-in member's own tasks.

create or replace function public.normalize_login_email(value text)
returns text
language sql
immutable
as $$
  select lower(trim(coalesce(value, '')));
$$;

create or replace function public.member_task_visible(task jsonb, member_id text)
returns boolean
language sql
immutable
as $$
  select coalesce((task->>'deleted')::boolean, false) = false
    and (
      task->>'memberId' = member_id
      or exists (
        select 1
        from jsonb_array_elements_text(coalesce(task->'collaboratorIds', '[]'::jsonb)) as collaborator_id
        where collaborator_id = member_id
      )
    );
$$;

create or replace function public.find_member_binding(member_email text)
returns table(manager_user_id uuid, member_id text, member_record jsonb, workspace jsonb)
language plpgsql
security definer
set search_path = public
as $$
declare
  rec record;
  found_member jsonb;
begin
  if member_email is null or member_email = '' then
    return;
  end if;

  for rec in
    select user_id, data, updated_at
    from public.work_manager_states
    where user_id <> auth.uid()
    order by updated_at desc
  loop
    select m
      into found_member
    from jsonb_array_elements(coalesce(rec.data->'members', '[]'::jsonb)) as m
    where public.normalize_login_email(m->>'loginEmail') = member_email
    limit 1;

    if found_member is not null then
      manager_user_id := rec.user_id;
      member_id := found_member->>'id';
      member_record := found_member;
      workspace := rec.data;
      return next;
      return;
    end if;
  end loop;
end;
$$;

create or replace function public.get_member_workspace()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  member_email text := public.normalize_login_email(auth.jwt() ->> 'email');
  binding record;
  filtered_tasks jsonb;
  safe_member jsonb;
begin
  if auth.uid() is null or member_email = '' then
    return null;
  end if;

  select * into binding from public.find_member_binding(member_email);
  if binding.manager_user_id is null then
    return null;
  end if;

  select coalesce(jsonb_agg(task), '[]'::jsonb)
    into filtered_tasks
  from jsonb_array_elements(coalesce(binding.workspace->'tasks', '[]'::jsonb)) as task
  where public.member_task_visible(task, binding.member_id);

  safe_member := jsonb_build_object(
    'id', binding.member_record->>'id',
    'name', coalesce(binding.member_record->>'name', ''),
    'role', coalesce(binding.member_record->>'role', ''),
    'note', coalesce(binding.member_record->>'note', ''),
    'active', coalesce((binding.member_record->>'active')::boolean, true),
    'loginEmail', member_email
  );

  return jsonb_build_object(
    'role', 'member',
    'memberId', binding.member_id,
    'data', jsonb_build_object(
      'members', jsonb_build_array(safe_member),
      'tasks', filtered_tasks,
      'events', '[]'::jsonb,
      'projects', coalesce(binding.workspace->'projects', '[]'::jsonb)
    )
  );
end;
$$;

create or replace function public.update_member_task(
  p_task_id text,
  p_status text,
  p_progress integer,
  p_check_note text,
  p_completed_at text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  member_email text := public.normalize_login_email(auth.jwt() ->> 'email');
  binding record;
  tasks jsonb;
  task jsonb;
  next_tasks jsonb := '[]'::jsonb;
  next_status text;
  next_progress integer;
  found boolean := false;
begin
  if auth.uid() is null or member_email = '' then
    raise exception 'not authenticated';
  end if;

  if p_status is null or p_status not in ('todo', 'doing', 'done', 'delayed') then
    raise exception 'invalid status';
  end if;

  next_progress := greatest(0, least(100, coalesce(p_progress, 0)));
  next_status := p_status;
  if next_progress >= 100 then
    next_status := 'done';
  end if;

  select * into binding from public.find_member_binding(member_email);
  if binding.manager_user_id is null then
    raise exception 'member workspace not found';
  end if;

  tasks := coalesce(binding.workspace->'tasks', '[]'::jsonb);
  for task in select value from jsonb_array_elements(tasks)
  loop
    if task->>'id' = p_task_id then
      if not public.member_task_visible(task, binding.member_id) then
        raise exception 'task not visible to member';
      end if;
      task := task
        || jsonb_build_object(
          'status', next_status,
          'progress', next_progress,
          'checkNote', coalesce(p_check_note, task->>'checkNote', ''),
          'completedAt', case when next_status = 'done' then coalesce(nullif(p_completed_at, ''), to_char(now(), 'YYYY-MM-DD')) else '' end,
          'updatedAt', to_char(now(), 'YYYY-MM-DD')
        );
      found := true;
    end if;
    next_tasks := next_tasks || jsonb_build_array(task);
  end loop;

  if not found then
    raise exception 'task not found';
  end if;

  update public.work_manager_states
     set data = jsonb_set(binding.workspace, '{tasks}', next_tasks, true),
         updated_at = now()
   where user_id = binding.manager_user_id;

  return public.get_member_workspace();
end;
$$;

revoke all on function public.normalize_login_email(text) from public;
revoke all on function public.member_task_visible(jsonb, text) from public;
revoke all on function public.find_member_binding(text) from public;
revoke all on function public.get_member_workspace() from public;
revoke all on function public.update_member_task(text, text, integer, text, text) from public;

grant execute on function public.get_member_workspace() to authenticated;
grant execute on function public.update_member_task(text, text, integer, text, text) to authenticated;
