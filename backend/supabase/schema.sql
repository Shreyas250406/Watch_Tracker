-- Watch Tracker Supabase Schema & Storage Policies (Postgres 17+)
-- Supports nested complex folder hierarchies, pending/completed checklists, and S3 storage.

create table if not exists public.folders (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  parent_id uuid references public.folders(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists idx_folders_parent_id on public.folders(parent_id);

-- Enforce unique folder names per parent level (case-insensitive)
create unique index if not exists uq_folders_parent_lower_name
  on public.folders (
    coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid),
    lower(name)
  );

create table if not exists public.movies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  folder_id uuid not null references public.folders(id) on delete cascade,
  media_type text not null default 'movie' check (media_type in ('movie', 'webseries')),
  status text not null default 'pending' check (status in ('pending', 'completed')),
  image_url text,
  image_path text,
  added_by text not null default 'user' check (added_by in ('user', 'ai')),
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_movies_folder_id on public.movies(folder_id);
create index if not exists idx_movies_status on public.movies(status);

-- Security-invoker views for pending (ongoing) and completed names
create or replace view public.pending_movies
  with (security_invoker = true) as
  select m.id, m.name, m.media_type, m.image_url, f.name as folder_name, m.created_at
  from public.movies m
  join public.folders f on f.id = m.folder_id
  where m.status = 'pending';

create or replace view public.completed_movies
  with (security_invoker = true) as
  select m.id, m.name, m.media_type, m.image_url, f.name as folder_name, m.completed_at, m.created_at
  from public.movies m
  join public.folders f on f.id = m.folder_id
  where m.status = 'completed';

-- Grant Data API access and enable RLS on exposed public tables
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.folders to anon, authenticated;
grant select, insert, update, delete on public.movies to anon, authenticated;
grant select on public.pending_movies, public.completed_movies to anon, authenticated;

alter table public.folders enable row level security;
alter table public.movies enable row level security;

drop policy if exists "Allow all access to folders" on public.folders;
create policy "Allow all access to folders"
  on public.folders for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Allow all access to movies" on public.movies;
create policy "Allow all access to movies"
  on public.movies for all
  to anon, authenticated
  using (true)
  with check (true);

-- Storage bucket for movie / webseries images (S3-backed Supabase Storage)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'movie-images',
  'movie-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public read movie-images" on storage.objects;
create policy "Public read movie-images"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'movie-images');

drop policy if exists "Allow upload movie-images" on storage.objects;
create policy "Allow upload movie-images"
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'movie-images');

drop policy if exists "Allow update movie-images" on storage.objects;
create policy "Allow update movie-images"
  on storage.objects for update
  to anon, authenticated
  using (bucket_id = 'movie-images')
  with check (bucket_id = 'movie-images');

drop policy if exists "Allow delete movie-images" on storage.objects;
create policy "Allow delete movie-images"
  on storage.objects for delete
  to anon, authenticated
  using (bucket_id = 'movie-images');
