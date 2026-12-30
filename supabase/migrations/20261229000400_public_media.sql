-- Images for published website content. Files here are readable by anyone with
-- the address, so private archive and journal files must use their own private
-- buckets (Phases 3 and 4), never this one.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('public-media', 'public-media', true, 5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do nothing;

create policy "Content staff read public media" on storage.objects
  for select to authenticated
  using (bucket_id = 'public-media'
    and (select app_private.has_role('events_editor', 'publishing_lead', 'administrator')));
create policy "Content staff add public media" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'public-media'
    and (select app_private.has_role('events_editor', 'publishing_lead', 'administrator')));
create policy "Content staff replace public media" on storage.objects
  for update to authenticated
  using (bucket_id = 'public-media'
    and (select app_private.has_role('events_editor', 'publishing_lead', 'administrator')))
  with check (bucket_id = 'public-media'
    and (select app_private.has_role('events_editor', 'publishing_lead', 'administrator')));
create policy "Content staff delete public media" on storage.objects
  for delete to authenticated
  using (bucket_id = 'public-media'
    and (select app_private.has_role('events_editor', 'publishing_lead', 'administrator')));
