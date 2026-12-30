-- Staff profiles, roles and the helper functions every access policy relies on.

create schema if not exists app_private;
revoke all on schema app_private from public;
grant usage on schema app_private to anon, authenticated, service_role;

create type public.staff_role as enum (
  'archive_curator',
  'journal_editor',
  'events_editor',
  'publishing_lead',
  'administrator'
);

create type public.publish_status as enum ('draft', 'published');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 120),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.staff_roles (
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.staff_role not null,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

-- True only for an active staff member who has completed MFA in this session
-- (aal2) and holds at least one of the given roles.
create function app_private.has_role(variadic allowed public.staff_role[])
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    and exists (
      select 1
      from public.staff_roles r
      join public.profiles p on p.id = r.user_id
      where r.user_id = auth.uid()
        and p.is_active
        and r.role = any (allowed)
    );
$$;

create function app_private.set_updated_at()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Every new auth user gets a profile with no role, and so no access.
create function app_private.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function app_private.handle_new_user();

-- Nobody can change their own role, administrators included. This is a trigger
-- as well as a policy so that a later policy mistake cannot open the door.
create function app_private.guard_staff_roles()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if auth.uid() is not null
    and ((tg_op <> 'INSERT' and old.user_id = auth.uid())
      or (tg_op <> 'DELETE' and new.user_id = auth.uid())) then
    raise exception 'You cannot change your own role' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create trigger guard_staff_roles
  before insert or update or delete on public.staff_roles
  for each row execute function app_private.guard_staff_roles();

-- Staff may edit their own display name, but not switch themselves on or off.
create function app_private.guard_profiles()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.is_active is distinct from old.is_active
    and auth.uid() is not null
    and (old.id = auth.uid() or not app_private.has_role('administrator')) then
    raise exception 'You cannot change this account status' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger guard_profiles
  before update on public.profiles
  for each row execute function app_private.guard_profiles();

create trigger set_updated_at
  before update on public.profiles
  for each row execute function app_private.set_updated_at();

alter table public.profiles enable row level security;
alter table public.staff_roles enable row level security;

revoke all on public.profiles, public.staff_roles from anon, authenticated;
grant select on public.profiles, public.staff_roles to authenticated;
grant update (display_name, is_active) on public.profiles to authenticated;
grant insert, delete on public.staff_roles to authenticated;

create policy "Read own profile or all as administrator" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select app_private.has_role('administrator')));

create policy "Update own profile or any as administrator" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or (select app_private.has_role('administrator')))
  with check (id = (select auth.uid()) or (select app_private.has_role('administrator')));

create policy "Read own roles or all as administrator" on public.staff_roles
  for select to authenticated
  using (user_id = (select auth.uid()) or (select app_private.has_role('administrator')));

create policy "Administrator grants roles to others" on public.staff_roles
  for insert to authenticated
  with check (user_id <> (select auth.uid()) and (select app_private.has_role('administrator')));

create policy "Administrator removes roles from others" on public.staff_roles
  for delete to authenticated
  using (user_id <> (select auth.uid()) and (select app_private.has_role('administrator')));
