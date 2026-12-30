-- Phase 2: public forms, and the functions the staff area relies on.

create type public.submission_kind as enum ('join', 'contact', 'partner', 'takedown');
create type public.submission_state as enum ('new', 'in_progress', 'done', 'spam');

-- Everything sent through a public form. Written by the server only, never
-- published, and readable only by the staff who answer it.
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  kind public.submission_kind not null,
  name text not null check (char_length(name) between 1 and 160),
  email text not null check (char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  organisation text check (char_length(organisation) <= 200),
  interests text[] not null default '{}',
  accessibility_needs text check (char_length(accessibility_needs) <= 1000),
  message text check (char_length(message) <= 5000),
  -- For takedown requests: what the request is about.
  about_item text check (char_length(about_item) <= 500),
  newsletter boolean not null default false,
  state public.submission_state not null default 'new',
  staff_notes text not null default '',
  confirmation_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index submissions_recent on public.submissions (created_at desc);
create trigger set_updated_at before update on public.submissions
  for each row execute function app_private.set_updated_at();

alter table public.submissions enable row level security;
revoke all on public.submissions from anon, authenticated;
grant select, delete on public.submissions to authenticated;
grant update (state, staff_notes) on public.submissions to authenticated;

-- Takedown requests go to the people who can act on them.
create policy "Responsible staff manage" on public.submissions
  for all to authenticated
  using (
    (select app_private.has_role('publishing_lead', 'administrator'))
    or (kind <> 'takedown' and (select app_private.has_role('events_editor')))
    or (kind = 'takedown' and (select app_private.has_role('archive_curator')))
  );

-- Spam limits. Keys are one-way hashes, and are forgotten after a day.
create table public.form_attempts (
  key text not null,
  attempted_at timestamptz not null default now()
);
create index form_attempts_key on public.form_attempts (key, attempted_at);
alter table public.form_attempts enable row level security;
revoke all on public.form_attempts from anon, authenticated;

create function public.take_form_slot(slot_key text, max_attempts integer, period interval)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.form_attempts where attempted_at < now() - interval '1 day';
  perform pg_advisory_xact_lock(hashtext(slot_key));
  if (select count(*) from public.form_attempts a
      where a.key = slot_key and a.attempted_at > now() - period) >= max_attempts then
    return false;
  end if;
  insert into public.form_attempts (key) values (slot_key);
  return true;
end;
$$;
revoke execute on function public.take_form_slot(text, integer, interval) from public, anon, authenticated;
grant execute on function public.take_form_slot(text, integer, interval) to service_role;

-- Where a table holds personal details, the audit log keeps only the columns
-- named on the trigger. Deleting a person's message must really delete it.
create or replace function app_private.write_audit_log()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  before_row jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  after_row jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  full_row jsonb := coalesce(after_row, before_row);
  kept text[] := tg_argv[0:tg_nargs - 1];
begin
  if tg_op = 'UPDATE' then
    -- Keep only the fields that changed.
    select jsonb_object_agg(k, before_row -> k), jsonb_object_agg(k, after_row -> k)
      into before_row, after_row
      from jsonb_object_keys(full_row) k
      where k not in ('updated_at', 'search_text')
        and (to_jsonb(old) -> k) is distinct from (to_jsonb(new) -> k);
    if after_row is null then
      return null;
    end if;
  end if;

  if tg_nargs > 0 then
    select jsonb_object_agg(k, case when k = any (kept) then before_row -> k else '"(private)"'::jsonb end)
      into before_row from jsonb_object_keys(before_row) k;
    select jsonb_object_agg(k, case when k = any (kept) then after_row -> k else '"(private)"'::jsonb end)
      into after_row from jsonb_object_keys(after_row) k;
  end if;

  insert into public.audit_log (actor_id, action, table_name, record_id, old_values, new_values)
  values (auth.uid(), lower(tg_op), tg_table_name,
    coalesce(full_row ->> 'id', full_row ->> 'user_id'), before_row, after_row);
  return null;
end;
$$;
revoke execute on function app_private.write_audit_log() from public;

create trigger write_audit_log after update or delete on public.submissions
  for each row execute function app_private.write_audit_log('id', 'kind', 'state', 'created_at');

-- Which staff may see the history of a record.
create function app_private.can_see_history(of_table text, of_record text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select case
    when of_table in ('programs', 'events')
      then app_private.has_role('events_editor', 'publishing_lead', 'administrator')
    when of_table in ('people', 'partners', 'pages', 'site_settings')
      then app_private.has_role('publishing_lead', 'administrator')
    when of_table = 'submissions'
      then app_private.has_role('publishing_lead', 'administrator') or exists (
        select 1 from public.submissions s where s.id::text = of_record
          and app_private.has_role(case when s.kind = 'takedown'
            then 'archive_curator' else 'events_editor' end::public.staff_role))
    when of_table in ('archive_records', 'archive_exhibitions', 'contributions', 'archive_files')
      then app_private.has_role('archive_curator', 'publishing_lead', 'administrator')
    when of_table in ('profiles', 'staff_roles') then app_private.has_role('administrator')
    else false
  end;
$$;
revoke execute on function app_private.can_see_history(text, text) from public;
grant execute on function app_private.can_see_history(text, text) to authenticated;

-- Who did what to one record: names of changed fields, never their contents.
create function public.record_history(of_table text, of_record text)
returns table (id bigint, occurred_at timestamptz, actor text, action text, fields text[], new_state text)
language sql stable security definer set search_path = ''
as $$
  select l.id, l.occurred_at,
    case when l.actor_id is not null then coalesce(nullif(p.display_name, ''), 'A team member') end, l.action,
    case when l.action = 'update' then array(select jsonb_object_keys(l.new_values)) else '{}' end,
    coalesce(l.new_values ->> 'status', l.new_values ->> 'state')
  from public.audit_log l
  left join public.profiles p on p.id = l.actor_id
  where l.table_name = of_table and l.record_id = of_record
    and app_private.can_see_history(of_table, of_record)
  order by l.id desc
  limit 100;
$$;
revoke execute on function public.record_history(text, text) from public, anon;
grant execute on function public.record_history(text, text) to authenticated;

-- Accounts, for the administrator only.
create function public.list_staff()
returns table (id uuid, display_name text, email text, roles text[], is_active boolean,
  last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.display_name, u.email::text,
    array(select r.role::text from public.staff_roles r where r.user_id = p.id order by r.role),
    p.is_active, u.last_sign_in_at, p.created_at, p.updated_at
  from public.profiles p
  join auth.users u on u.id = p.id
  where app_private.has_role('administrator');
$$;
revoke execute on function public.list_staff() from public, anon;
grant execute on function public.list_staff() to authenticated;

-- Changes name, status and roles together or not at all. Runs with the
-- administrator's own rights, so every policy and guard still applies.
create function public.save_staff(person uuid, new_name text, new_active boolean, new_roles public.staff_role[])
returns void language plpgsql security invoker set search_path = ''
as $$
begin
  if not app_private.has_role('administrator') then
    raise exception 'Only an administrator can manage accounts' using errcode = '42501';
  end if;
  update public.profiles set display_name = new_name, is_active = new_active where id = person;
  if not found then
    raise exception 'Account not found' using errcode = 'P0002';
  end if;
  delete from public.staff_roles where user_id = person and role <> all (new_roles);
  insert into public.staff_roles (user_id, role)
    select person, r from unnest(new_roles) r
    where not exists (select 1 from public.staff_roles s where s.user_id = person and s.role = r);
end;
$$;
revoke execute on function public.save_staff(uuid, text, boolean, public.staff_role[]) from public, anon;
grant execute on function public.save_staff(uuid, text, boolean, public.staff_role[]) to authenticated;
