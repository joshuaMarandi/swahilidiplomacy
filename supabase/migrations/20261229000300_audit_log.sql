-- A record of every staff change. Written by triggers only and append-only.

create table public.audit_log (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  -- No foreign key: the history must survive the account.
  actor_id uuid,
  action text not null check (action in ('insert', 'update', 'delete')),
  table_name text not null,
  record_id text not null,
  old_values jsonb,
  new_values jsonb
);
create index audit_log_record on public.audit_log (table_name, record_id, occurred_at desc);
create index audit_log_recent on public.audit_log (occurred_at desc);

create function app_private.write_audit_log()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  before_row jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  after_row jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  full_row jsonb := coalesce(after_row, before_row);
begin
  if tg_op = 'UPDATE' then
    -- Keep only the fields that changed.
    select jsonb_object_agg(k, before_row -> k), jsonb_object_agg(k, after_row -> k)
      into before_row, after_row
      from jsonb_object_keys(full_row) k
      where k <> 'updated_at' and (to_jsonb(old) -> k) is distinct from (to_jsonb(new) -> k);
    if after_row is null then
      return null;
    end if;
  end if;

  insert into public.audit_log (actor_id, action, table_name, record_id, old_values, new_values)
  values (auth.uid(), lower(tg_op), tg_table_name,
    coalesce(full_row ->> 'id', full_row ->> 'user_id'), before_row, after_row);
  return null;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['profiles', 'staff_roles', 'programs', 'events', 'people',
    'partners', 'pages', 'site_settings'] loop
    execute format('create trigger write_audit_log after insert or update or delete on public.%I
      for each row execute function app_private.write_audit_log()', t);
  end loop;
end;
$$;

alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated, service_role;
grant select on public.audit_log to authenticated, service_role;
create policy "Administrator reads the audit log" on public.audit_log
  for select to authenticated using ((select app_private.has_role('administrator')));

-- Trigger functions are never called directly.
revoke execute on all functions in schema app_private from public;
grant execute on function app_private.has_role(public.staff_role[]) to anon, authenticated, service_role;
