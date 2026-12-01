-- PLAYZONE Supabase setup
-- Run this entire script in Supabase SQL Editor.
-- First create your own admin user in Supabase Authentication > Users.
-- Then copy that user's UUID and replace ADMIN_USER_UUID below before running the INSERT.
-- Disable public sign-ups in Authentication settings after creating your admin account.

create extension if not exists pgcrypto;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 80),
  description text not null default '' check (char_length(description) <= 240),
  url text not null check (url ~* '^https?://'),
  thumbnail_url text,
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;
alter table public.games enable row level security;

-- A logged-in user can only see whether their own UID is allow-listed.
drop policy if exists "Admin can read own allowlist row" on public.admin_users;
create policy "Admin can read own allowlist row"
on public.admin_users for select to authenticated
using (user_id = (select auth.uid()));

-- Public visitors can read the public game catalogue.
drop policy if exists "Anyone can read games" on public.games;
create policy "Anyone can read games"
on public.games for select to anon, authenticated
using (true);

-- Only explicitly allow-listed administrator can write games.
drop policy if exists "Allowlisted admin can insert games" on public.games;
create policy "Allowlisted admin can insert games"
on public.games for insert to authenticated
with check (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())));

drop policy if exists "Allowlisted admin can update games" on public.games;
create policy "Allowlisted admin can update games"
on public.games for update to authenticated
using (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())))
with check (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())));

drop policy if exists "Allowlisted admin can delete games" on public.games;
create policy "Allowlisted admin can delete games"
on public.games for delete to authenticated
using (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())));

-- Create a public bucket for thumbnails. Images are public; upload/delete are admin-only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('game-thumbnails', 'game-thumbnails', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "Public can view game thumbnails" on storage.objects;
create policy "Public can view game thumbnails"
on storage.objects for select to anon, authenticated
using (bucket_id = 'game-thumbnails');

drop policy if exists "Admin can upload game thumbnails" on storage.objects;
create policy "Admin can upload game thumbnails"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'game-thumbnails'
  and exists (select 1 from public.admin_users a where a.user_id = (select auth.uid()))
);

drop policy if exists "Admin can update game thumbnails" on storage.objects;
create policy "Admin can update game thumbnails"
on storage.objects for update to authenticated
using (
  bucket_id = 'game-thumbnails'
  and exists (select 1 from public.admin_users a where a.user_id = (select auth.uid()))
)
with check (
  bucket_id = 'game-thumbnails'
  and exists (select 1 from public.admin_users a where a.user_id = (select auth.uid()))
);

drop policy if exists "Admin can delete game thumbnails" on storage.objects;
create policy "Admin can delete game thumbnails"
on storage.objects for delete to authenticated
using (
  bucket_id = 'game-thumbnails'
  and exists (select 1 from public.admin_users a where a.user_id = (select auth.uid()))
);

-- IMPORTANT: After creating your account in Authentication > Users,
-- replace the placeholder UUID and run this one statement:
-- insert into public.admin_users (user_id) values ('ADMIN_USER_UUID');
