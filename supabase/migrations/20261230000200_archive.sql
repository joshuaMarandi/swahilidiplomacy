-- Phase 3: the Pamoja Digital Cultural Archive.

create type public.archive_collection as enum
  ('sauti', 'lugha', 'mizizi', 'ladha', 'ngoma', 'maarifa', 'nyumbani', 'kumbukumbu');
create type public.archive_format as enum
  ('story', 'audio', 'video', 'photograph', 'recipe', 'object', 'document');
create type public.consent_state as enum ('not_recorded', 'granted', 'refused');
create type public.contribution_state as enum
  ('received', 'in_review', 'needs_clarification', 'approved', 'published', 'rejected', 'withdrawn', 'restricted');
create type public.contribution_ownership as enum ('mine', 'with_permission', 'community', 'unsure');
create type public.access_preference as enum ('public', 'ask_first');

-- Offers from the public. Private at every stage: publishing happens through a
-- separate archive record.
create table public.contributions (
  id uuid primary key default gen_random_uuid(),
  contact_name text not null check (char_length(contact_name) between 1 and 160),
  contact_email text not null check (char_length(contact_email) <= 254 and contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  -- The credit to show: a name or a pseudonym.
  display_name text not null check (char_length(display_name) between 1 and 160),
  title text not null check (char_length(title) between 1 and 200),
  description text not null check (char_length(description) between 1 and 10000),
  language text not null check (char_length(language) between 1 and 100),
  translation text check (char_length(translation) <= 10000),
  origin text check (char_length(origin) <= 200),
  ownership public.contribution_ownership not null,
  ownership_note text check (char_length(ownership_note) <= 2000),
  -- What the contributor agreed to, each asked on its own.
  allows_recording boolean not null default false,
  allows_display boolean not null default false,
  allows_reuse boolean not null default false,
  allows_translation boolean not null default false,
  access_preference public.access_preference not null default 'ask_first',
  state public.contribution_state not null default 'received',
  staff_notes text not null default '',
  confirmation_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create sequence public.archive_record_number;
revoke all on sequence public.archive_record_number from anon, authenticated;

create table public.archive_records (
  id uuid primary key default gen_random_uuid(),
  -- Stable and never reused, for example PAM-0001.
  code text not null unique,
  slug public.slug not null unique check (slug not in ('contribute', 'exhibitions', 'files')),
  title text not null check (char_length(title) between 1 and 200),
  collection public.archive_collection not null,
  format public.archive_format not null,
  summary text not null default '' check (char_length(summary) <= 600),
  cultural_context text not null default '',
  transcript text not null default '',
  translation text not null default '',
  languages text[] not null default '{}',
  tags text[] not null default '{}',
  -- Optional, and only as precise as the contributor agreed to.
  origin text check (char_length(origin) <= 200),
  origin_country text check (origin_country ~ '^[0-9]{3}$'),
  credit text not null default '',
  record_date text check (char_length(record_date) <= 100),
  rights_statement text not null default '',
  access_statement text not null default '',
  citation text,
  related_codes text[] not null default '{}',
  search_text text not null default '',
  status public.publish_status not null default 'draft',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Private from here on. The public can read only the columns granted below.
  contribution_id uuid unique references public.contributions (id) on delete set null,
  contact text,
  consent_recording public.consent_state not null default 'not_recorded',
  consent_display public.consent_state not null default 'not_recorded',
  consent_reuse public.consent_state not null default 'not_recorded',
  consent_translation public.consent_state not null default 'not_recorded',
  permission_evidence text not null default '',
  is_collective boolean not null default false,
  community_authority text not null default '',
  reviewer_notes text not null default '',

  constraint archive_published_is_complete check (
    status = 'draft' or (btrim(summary) <> '' and btrim(credit) <> ''
      and btrim(rights_statement) <> '' and cardinality(languages) > 0)),
  constraint archive_published_needs_display_consent
    check (status = 'draft' or (consent_display = 'granted' and btrim(permission_evidence) <> '')),
  constraint archive_published_needs_recording_consent
    check (status = 'draft' or format not in ('audio', 'video') or consent_recording = 'granted'),
  constraint archive_published_needs_translation_consent
    check (status = 'draft' or btrim(translation) = '' or consent_translation = 'granted'),
  -- One person ticking a box cannot authorise collective knowledge.
  constraint archive_published_needs_community_authority
    check (status = 'draft' or not is_collective or btrim(community_authority) <> '')
);
create index archive_records_public on public.archive_records (published_at desc) where status = 'published';

create table public.archive_files (
  id uuid primary key default gen_random_uuid(),
  contribution_id uuid references public.contributions (id) on delete cascade,
  record_id uuid references public.archive_records (id) on delete cascade,
  kind text not null default 'media' check (kind in ('media', 'consent')),
  storage_path text not null unique,
  original_name text not null check (char_length(original_name) between 1 and 200),
  mime_type text not null,
  byte_size bigint,
  scan_state text not null default 'pending' check (scan_state in ('pending', 'clean', 'rejected')),
  is_public boolean not null default false,
  alt_text text check (char_length(alt_text) <= 500),
  caption text check (char_length(caption) <= 500),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint archive_files_belong check (contribution_id is not null or record_id is not null),
  constraint archive_files_consent_is_private check (kind = 'media' or not is_public),
  constraint archive_files_public_is_checked check (not is_public or (scan_state = 'clean' and record_id is not null)),
  constraint archive_files_public_needs_description check (not is_public or coalesce(btrim(alt_text), '') <> '')
);
create index archive_files_record on public.archive_files (record_id);
create index archive_files_contribution on public.archive_files (contribution_id);

create table public.archive_exhibitions (
  id uuid primary key default gen_random_uuid(),
  slug public.slug not null unique,
  title text not null check (char_length(title) between 1 and 160),
  summary text not null default '' check (char_length(summary) <= 400),
  body text not null default '',
  image_path text,
  image_alt text,
  -- Shown in this order. Codes of unpublished records are skipped.
  record_codes text[] not null default '{}',
  sort_order integer not null default 0,
  status public.publish_status not null default 'draft',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint exhibitions_image_needs_alt check (image_path is null or coalesce(btrim(image_alt), '') <> ''),
  constraint exhibitions_published_is_complete check (status = 'draft' or btrim(summary) <> '')
);

-- Stable codes and the text that public search looks through.
create function app_private.prepare_archive_record()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.code := 'PAM-' || lpad(nextval('public.archive_record_number')::text, 4, '0');
  else
    new.code := old.code;
  end if;
  new.search_text := lower(concat_ws(' ', new.code, new.title, new.summary, new.cultural_context,
    new.transcript, new.translation, array_to_string(new.tags, ' ')));
  if new.status = 'published' and new.contribution_id is not null and not exists (
    select 1 from public.contributions c
    where c.id = new.contribution_id and c.state in ('approved', 'published')) then
    raise exception 'The contribution has not been approved' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger prepare_archive_record before insert or update on public.archive_records
  for each row execute function app_private.prepare_archive_record();

-- The contribution follows its record: published together, and back to
-- approved when the record is taken down.
create function app_private.follow_record_status()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    update public.contributions set state = 'approved'
      where id = old.contribution_id and state = 'published';
  elsif new.contribution_id is not null then
    update public.contributions set state = 'published'
      where id = new.contribution_id and new.status = 'published' and state = 'approved';
    update public.contributions set state = 'approved'
      where id = new.contribution_id and new.status = 'draft' and state = 'published';
  end if;
  return null;
end;
$$;
create trigger follow_record_status after insert or delete or update of status on public.archive_records
  for each row execute function app_private.follow_record_status();

create function app_private.guard_contribution_state()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  allowed public.contribution_state[] := case old.state
    when 'received' then '{in_review,rejected,withdrawn}'
    when 'in_review' then '{needs_clarification,approved,rejected,withdrawn,restricted}'
    when 'needs_clarification' then '{in_review,rejected,withdrawn,restricted}'
    when 'approved' then '{in_review,published,withdrawn,restricted}'
    when 'published' then '{approved,withdrawn,restricted}'
    else '{in_review}' end;
begin
  if new.state = old.state then
    return new;
  end if;
  if new.state <> all (allowed) then
    raise exception 'A contribution cannot go from % to %', old.state, new.state using errcode = '23514';
  end if;
  if new.state = 'published' and not exists (
    select 1 from public.archive_records r where r.contribution_id = new.id and r.status = 'published') then
    raise exception 'Publish the archive record instead' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger guard_contribution_state before update of state on public.contributions
  for each row execute function app_private.guard_contribution_state();

-- Withdrawn, restricted and rejected material leaves the website at once.
create function app_private.hide_withdrawn_record()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.state not in ('approved', 'published') then
    update public.archive_records set status = 'draft'
      where contribution_id = new.id and status = 'published';
  end if;
  return null;
end;
$$;
create trigger hide_withdrawn_record after update of state on public.contributions
  for each row execute function app_private.hide_withdrawn_record();

create trigger guard_publishing before insert or update on public.archive_records
  for each row execute function app_private.guard_publishing();
create trigger guard_publishing before insert or update on public.archive_exhibitions
  for each row execute function app_private.guard_publishing();

do $$
declare t text;
begin
  foreach t in array array['contributions', 'archive_records', 'archive_files', 'archive_exhibitions'] loop
    execute format('create trigger set_updated_at before update on public.%I
      for each row execute function app_private.set_updated_at()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, delete on public.%I to authenticated', t);
    execute format('create policy "Archive staff manage" on public.%I for all to authenticated
      using ((select app_private.has_role(''archive_curator'', ''publishing_lead'', ''administrator'')))
      with check ((select app_private.has_role(''archive_curator'', ''publishing_lead'', ''administrator'')))', t);
  end loop;
end;
$$;

grant update (state, staff_notes) on public.contributions to authenticated;
grant insert, update on public.archive_records, public.archive_exhibitions to authenticated;
-- Files arrive through the server, which checks them. Staff cannot mark a file
-- as checked themselves.
grant update (is_public, alt_text, caption, sort_order) on public.archive_files to authenticated;

-- What the public can read: published rows, and only these columns. A column
-- added later stays private until it is listed here.
grant select (id, code, slug, title, collection, format, summary, cultural_context, transcript, translation,
  languages, tags, origin, origin_country, credit, record_date, rights_statement, access_statement, citation,
  related_codes, search_text, status, published_at) on public.archive_records to anon;
create policy "Public reads published" on public.archive_records
  for select to anon using (status = 'published');

grant select (id, record_id, mime_type, alt_text, caption, sort_order, is_public) on public.archive_files to anon;
create policy "Public reads approved files" on public.archive_files
  for select to anon using (is_public and exists (
    select 1 from public.archive_records r where r.id = record_id and r.status = 'published'));

grant select on public.archive_exhibitions to anon;
create policy "Public reads published" on public.archive_exhibitions
  for select to anon using (status = 'published');

create trigger write_audit_log after insert or update or delete on public.archive_exhibitions
  for each row execute function app_private.write_audit_log();
create trigger write_audit_log after insert or update or delete on public.archive_records
  for each row execute function app_private.write_audit_log('id', 'code', 'slug', 'title', 'collection', 'format',
    'status', 'published_at', 'consent_recording', 'consent_display', 'consent_reuse', 'consent_translation',
    'is_collective');
create trigger write_audit_log after update or delete on public.contributions
  for each row execute function app_private.write_audit_log('id', 'state', 'created_at');
create trigger write_audit_log after insert or update or delete on public.archive_files
  for each row execute function app_private.write_audit_log('id', 'record_id', 'contribution_id', 'kind',
    'scan_state', 'is_public');

-- Turns an approved contribution into a draft record. Consent is carried over
-- only when the contributor speaks for the material alone; anything collective
-- or uncertain has to be confirmed by a curator.
create function public.create_record_from_contribution(contribution uuid)
returns uuid language plpgsql security invoker set search_path = ''
as $$
declare
  c public.contributions;
  record_id uuid;
  own boolean;
begin
  select * into c from public.contributions where id = contribution;
  if c.id is null then
    raise exception 'Contribution not found' using errcode = 'P0002';
  end if;
  if c.state <> 'approved' then
    raise exception 'The contribution has not been approved' using errcode = '23514';
  end if;
  own := c.ownership = 'mine';
  insert into public.archive_records (slug, title, collection, format, summary, transcript, translation, languages,
    origin, credit, contribution_id, contact, is_collective, consent_recording, consent_display, consent_reuse,
    consent_translation)
  values ('record-' || left(c.id::text, 8), c.title, 'sauti', 'story', left(c.description, 600), c.description,
    coalesce(c.translation, ''), array[c.language], c.origin, c.display_name, c.id,
    c.contact_name || ', ' || c.contact_email, c.ownership = 'community',
    (case when own and c.allows_recording then 'granted' else 'not_recorded' end)::public.consent_state,
    (case when own and c.allows_display then 'granted' else 'not_recorded' end)::public.consent_state,
    (case when own and c.allows_reuse then 'granted' else 'not_recorded' end)::public.consent_state,
    (case when own and c.allows_translation then 'granted' else 'not_recorded' end)::public.consent_state)
  returning id into record_id;
  perform app_private.attach_files(c.id, record_id);
  return record_id;
end;
$$;

create function app_private.attach_files(from_contribution uuid, to_record uuid)
returns void language sql security definer set search_path = ''
as $$
  update public.archive_files set record_id = to_record
  where contribution_id = from_contribution
    and app_private.has_role('archive_curator', 'publishing_lead', 'administrator');
$$;

-- Choices for the public search filters, taken from published records only.
create function public.archive_facets()
returns jsonb language sql stable security invoker set search_path = ''
as $$
  select jsonb_build_object(
    'languages', (select coalesce(jsonb_agg(distinct l order by l), '[]') from public.archive_records r, unnest(r.languages) l where r.status = 'published'),
    'topics', (select coalesce(jsonb_agg(distinct t order by t), '[]') from public.archive_records r, unnest(r.tags) t where r.status = 'published'),
    'origins', (select coalesce(jsonb_agg(distinct r.origin order by r.origin), '[]') from public.archive_records r where r.status = 'published' and btrim(r.origin) <> '')
  );
$$;

-- Everything the staff area needs before it can draw itself, in one request.
-- Counts respect the caller's own access.
create function public.staff_summary()
returns jsonb language sql stable security invoker set search_path = ''
as $$
  select jsonb_build_object(
    'display_name', p.display_name,
    'is_active', p.is_active,
    'roles', (select coalesce(jsonb_agg(r.role), '[]') from public.staff_roles r where r.user_id = p.id and p.is_active),
    'counts', jsonb_build_object(
      'submissions', (select count(*) from public.submissions s where s.state = 'new'),
      'contributions', (select count(*) from public.contributions c where c.state = 'received'))
  )
  from public.profiles p where p.id = (select auth.uid());
$$;

revoke execute on function public.create_record_from_contribution(uuid) from public, anon;
revoke execute on function public.staff_summary() from public, anon;
grant execute on function public.create_record_from_contribution(uuid), public.staff_summary() to authenticated;
grant execute on function public.archive_facets() to anon, authenticated;
revoke execute on all functions in schema app_private from public;
grant execute on function app_private.attach_files(uuid, uuid) to authenticated;

-- Private storage. No access policy exists on purpose: only the server, after
-- checking the person's role, can read or write here.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('archive-private', 'archive-private', false, 26214400,
  array['image/jpeg', 'image/png', 'image/webp', 'audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/ogg',
    'video/mp4', 'video/webm', 'application/pdf'])
on conflict (id) do nothing;
