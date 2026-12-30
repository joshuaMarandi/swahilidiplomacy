-- Public content: programs, events, people, partners, pages and site settings.

create domain public.slug as text
  check (value ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(value) <= 100);

create domain public.web_url as text
  check (value ~* '^https?://[^\s]+$' and char_length(value) <= 2000);

create type public.event_state as enum ('scheduled', 'postponed', 'cancelled');
create type public.page_kind as enum ('page', 'policy');

create table public.programs (
  id uuid primary key default gen_random_uuid(),
  slug public.slug not null unique,
  title text not null check (char_length(title) between 1 and 160),
  swahili_title text,
  summary text not null default '' check (char_length(summary) <= 400),
  body text not null default '',
  image_path text,
  image_alt text,
  is_featured boolean not null default false,
  sort_order integer not null default 0,
  status public.publish_status not null default 'draft',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint programs_image_needs_alt
    check (image_path is null or coalesce(btrim(image_alt), '') <> ''),
  constraint programs_published_is_complete
    check (status = 'draft' or btrim(summary) <> '')
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  slug public.slug not null unique,
  title text not null check (char_length(title) between 1 and 160),
  description text not null default '',
  program_id uuid references public.programs (id) on delete set null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  time_zone text not null default 'America/Los_Angeles',
  venue text,
  online_url public.web_url,
  accessibility_contact text,
  rsvp_url public.web_url,
  image_path text,
  image_alt text,
  state public.event_state not null default 'scheduled',
  recap text,
  status public.publish_status not null default 'draft',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint events_end_after_start check (ends_at > starts_at),
  constraint events_image_needs_alt
    check (image_path is null or coalesce(btrim(image_alt), '') <> ''),
  constraint events_published_is_complete check (
    status = 'draft' or (
      btrim(description) <> ''
      and (coalesce(btrim(venue), '') <> '' or online_url is not null)
      and coalesce(btrim(accessibility_contact), '') <> ''
    )
  )
);
create index events_public_dates on public.events (starts_at) where status = 'published';
create index events_program on public.events (program_id);

create table public.people (
  id uuid primary key default gen_random_uuid(),
  slug public.slug not null unique,
  name text not null check (char_length(name) between 1 and 160),
  role_title text not null default '',
  bio text not null default '',
  image_path text,
  image_alt text,
  -- When the person agreed to appear on the website.
  consent_confirmed_at timestamptz,
  sort_order integer not null default 0,
  status public.publish_status not null default 'draft',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint people_image_needs_alt
    check (image_path is null or coalesce(btrim(image_alt), '') <> ''),
  constraint people_published_needs_consent
    check (status = 'draft' or consent_confirmed_at is not null)
);

create table public.partners (
  id uuid primary key default gen_random_uuid(),
  slug public.slug not null unique,
  name text not null check (char_length(name) between 1 and 160),
  description text not null default '',
  website_url public.web_url,
  image_path text,
  image_alt text,
  -- When the partner approved being named on the website.
  approved_at timestamptz,
  sort_order integer not null default 0,
  status public.publish_status not null default 'draft',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint partners_image_needs_alt
    check (image_path is null or coalesce(btrim(image_alt), '') <> ''),
  constraint partners_published_needs_approval
    check (status = 'draft' or approved_at is not null)
);

create table public.pages (
  id uuid primary key default gen_random_uuid(),
  slug public.slug not null unique,
  kind public.page_kind not null default 'page',
  title text not null check (char_length(title) between 1 and 160),
  summary text not null default '' check (char_length(summary) <= 400),
  body text not null default '',
  sort_order integer not null default 0,
  status public.publish_status not null default 'draft',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pages_published_is_complete check (status = 'draft' or btrim(body) <> '')
);

-- One row only. Holds what staff must be able to change without code.
create table public.site_settings (
  id boolean primary key default true check (id),
  contact_email text check (contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  instagram_url public.web_url,
  facebook_url public.web_url,
  linkedin_url public.web_url,
  youtube_url public.web_url,
  updated_at timestamptz not null default now()
);
insert into public.site_settings default values;

-- Web addresses stay stable: a slug is fixed once the item has been published.
create function app_private.guard_publishing()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.published_at is not null and new.slug is distinct from old.slug then
      raise exception 'The web address cannot change after publishing' using errcode = '23514';
    end if;
    new.published_at := old.published_at;
    new.created_at := old.created_at;
  else
    new.published_at := null;
  end if;
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end;
$$;

create function app_private.check_time_zone()
returns trigger language plpgsql set search_path = ''
as $$
begin
  perform now() at time zone new.time_zone;
  return new;
exception when invalid_parameter_value then
  raise exception 'Unknown time zone: %', new.time_zone using errcode = '23514';
end;
$$;

create trigger check_time_zone before insert or update of time_zone on public.events
  for each row execute function app_private.check_time_zone();

do $$
declare t text;
begin
  foreach t in array array['programs', 'events', 'people', 'partners', 'pages'] loop
    execute format('create trigger guard_publishing before insert or update on public.%I
      for each row execute function app_private.guard_publishing()', t);
    execute format('create trigger set_updated_at before update on public.%I
      for each row execute function app_private.set_updated_at()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format('grant insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "Anyone reads published" on public.%I
      for select to anon, authenticated using (status = ''published'')', t);
  end loop;

  -- Events and communications editors run programs and events.
  foreach t in array array['programs', 'events'] loop
    execute format('create policy "Responsible staff manage" on public.%I
      for all to authenticated
      using ((select app_private.has_role(''events_editor'', ''publishing_lead'', ''administrator'')))
      with check ((select app_private.has_role(''events_editor'', ''publishing_lead'', ''administrator'')))', t);
  end loop;

  -- Names, partners and policies speak for the whole club.
  foreach t in array array['people', 'partners', 'pages'] loop
    execute format('create policy "Responsible staff manage" on public.%I
      for all to authenticated
      using ((select app_private.has_role(''publishing_lead'', ''administrator'')))
      with check ((select app_private.has_role(''publishing_lead'', ''administrator'')))', t);
  end loop;
end;
$$;

create trigger set_updated_at before update on public.site_settings
  for each row execute function app_private.set_updated_at();
alter table public.site_settings enable row level security;
revoke all on public.site_settings from anon, authenticated;
grant select on public.site_settings to anon, authenticated;
grant update on public.site_settings to authenticated;
create policy "Anyone reads site settings" on public.site_settings
  for select to anon, authenticated using (true);
create policy "Responsible staff update" on public.site_settings
  for update to authenticated
  using ((select app_private.has_role('publishing_lead', 'administrator')))
  with check ((select app_private.has_role('publishing_lead', 'administrator')));
