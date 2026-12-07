-- Liquidate: database setup for a free Supabase project.
-- Paste this whole file into Supabase → SQL Editor → New query → Run.
-- Safe to run again: it only adds what's missing and refreshes functions and policies.

create extension if not exists pgcrypto;

-- ---------- tables ----------
create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Our household' check (char_length(name) between 1 and 60),
  owner_id uuid not null references auth.users(id) on delete cascade,
  join_code text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default 'Family member' check (char_length(name) between 1 and 40),
  role text not null default 'member' check (role in ('owner', 'member')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'denied')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  primary key (household_id, user_id)
);
create index if not exists members_user_idx on public.members(user_id);

-- Every listing, family item and setup record is one JSON document.
-- path is the collection: 'items' (owner), 'fam/<user id>/items' (a member), 'prefs' (shared setup).
create table if not exists public.docs (
  household_id uuid not null references public.households(id) on delete cascade,
  path text not null check (char_length(path) <= 80),
  id text not null check (char_length(id) between 1 and 80),
  data jsonb not null check (octet_length(data::text) < 400000),
  updated_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  primary key (household_id, path, id)
);

-- Per-person daily AI counter, so a leaked login can't burn the free AI quota.
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default current_date,
  n int not null default 0,
  primary key (user_id, day)
);

-- ---------- helpers (security definer so policies don't recurse) ----------
create or replace function public.is_hh_owner(hh uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from households where id = hh and owner_id = auth.uid());
$$;

create or replace function public.is_hh_member(hh uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where household_id = hh and user_id = auth.uid() and status = 'approved');
$$;

-- Storage paths look like '<household id>/<user id>/<photo>.jpg'. Never throws on junk input.
create or replace function public.safe_uuid(t text) returns uuid
language plpgsql immutable as $$
begin
  return t::uuid;
exception when others then
  return null;
end $$;

create or replace function public.new_join_code() returns text
language plpgsql volatile as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  c text;
begin
  loop
    c := '';
    for i in 1..8 loop
      c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.households where join_code = c);
  end loop;
  return c;
end $$;

-- ---------- actions the app calls ----------
create or replace function public.create_household(p_name text, p_my_name text)
returns public.households
language plpgsql security definer set search_path = public as $$
declare h households;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if (select count(*) from households where owner_id = auth.uid()) >= 3 then
    raise exception 'You already own 3 households' using errcode = 'P0001';
  end if;
  insert into households (name, owner_id, join_code)
  values (coalesce(nullif(trim(left(p_name, 60)), ''), 'Our household'), auth.uid(), new_join_code())
  returning * into h;
  insert into members (household_id, user_id, name, role, status, decided_at)
  values (h.id, auth.uid(), coalesce(nullif(trim(left(p_my_name, 40)), ''), 'Owner'), 'owner', 'approved', now());
  return h;
end $$;

create or replace function public.join_household(p_code text, p_name text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare h households; m members;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into h from households where join_code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  if not found then raise exception 'That code doesn''t match a household' using errcode = 'P0002'; end if;
  insert into members (household_id, user_id, name, role, status)
  values (h.id, auth.uid(), coalesce(nullif(trim(left(p_name, 40)), ''), 'Family member'), 'member', 'pending')
  on conflict (household_id, user_id) do update
    set name = excluded.name,
        status = case when members.status = 'denied' then 'pending' else members.status end
  returning * into m;
  return jsonb_build_object('household_id', h.id, 'name', h.name, 'status', m.status, 'role', m.role);
end $$;

create or replace function public.rotate_join_code(p_household uuid)
returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not is_hh_owner(p_household) then raise exception 'Only the owner can do that' using errcode = '42501'; end if;
  c := new_join_code();
  update households set join_code = c where id = p_household;
  return c;
end $$;

create or replace function public.bump_ai_usage(p_limit int default 300)
returns int
language plpgsql security definer set search_path = public as $$
declare k int;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if not exists (select 1 from members where user_id = auth.uid() and status = 'approved') then
    raise exception 'Join or start a household first' using errcode = '42501';
  end if;
  insert into ai_usage (user_id, day, n) values (auth.uid(), current_date, 1)
  on conflict (user_id, day) do update set n = ai_usage.n + 1
  returning n into k;
  if k > p_limit then raise exception 'Daily AI limit reached' using errcode = 'P0003'; end if;
  return k;
end $$;

-- Members may only change their own name; owners decide status. Nobody changes role or household.
create or replace function public.members_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.household_id <> old.household_id or new.user_id <> old.user_id or new.role <> old.role then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if new.status <> old.status then
    if not is_hh_owner(old.household_id) or old.role = 'owner' then
      raise exception 'Only the owner can approve people' using errcode = '42501';
    end if;
    new.decided_at := now();
  end if;
  if new.name <> old.name and old.user_id <> auth.uid() and not is_hh_owner(old.household_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists members_guard on public.members;
create trigger members_guard before update on public.members for each row execute function public.members_guard();

create or replace function public.docs_touch() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;
drop trigger if exists docs_touch on public.docs;
create trigger docs_touch before insert or update on public.docs for each row execute function public.docs_touch();

-- ---------- row level security ----------
alter table public.households enable row level security;
alter table public.members enable row level security;
alter table public.docs enable row level security;
alter table public.ai_usage enable row level security;

drop policy if exists hh_select on public.households;
create policy hh_select on public.households for select to authenticated
  using (owner_id = auth.uid() or exists (select 1 from public.members m where m.household_id = households.id and m.user_id = auth.uid()));
drop policy if exists hh_update on public.households;
create policy hh_update on public.households for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists hh_delete on public.households;
create policy hh_delete on public.households for delete to authenticated using (owner_id = auth.uid());

drop policy if exists mem_select on public.members;
create policy mem_select on public.members for select to authenticated
  using (user_id = auth.uid() or public.is_hh_owner(household_id));
drop policy if exists mem_update on public.members;
create policy mem_update on public.members for update to authenticated
  using (user_id = auth.uid() or public.is_hh_owner(household_id));
drop policy if exists mem_delete on public.members;
create policy mem_delete on public.members for delete to authenticated
  using ((user_id = auth.uid() and role <> 'owner') or (public.is_hh_owner(household_id) and role <> 'owner'));

drop policy if exists docs_owner on public.docs;
create policy docs_owner on public.docs for all to authenticated
  using (public.is_hh_owner(household_id)) with check (public.is_hh_owner(household_id));
drop policy if exists docs_member_read on public.docs;
create policy docs_member_read on public.docs for select to authenticated
  using (public.is_hh_member(household_id) and (path = 'fam/' || auth.uid() || '/items' or path = 'prefs'));
drop policy if exists docs_member_write on public.docs;
create policy docs_member_write on public.docs for insert to authenticated
  with check (public.is_hh_member(household_id) and path = 'fam/' || auth.uid() || '/items');
drop policy if exists docs_member_update on public.docs;
create policy docs_member_update on public.docs for update to authenticated
  using (public.is_hh_member(household_id) and path = 'fam/' || auth.uid() || '/items')
  with check (public.is_hh_member(household_id) and path = 'fam/' || auth.uid() || '/items');
drop policy if exists docs_member_delete on public.docs;
create policy docs_member_delete on public.docs for delete to authenticated
  using (public.is_hh_member(household_id) and path = 'fam/' || auth.uid() || '/items');

drop policy if exists ai_self on public.ai_usage;
create policy ai_self on public.ai_usage for select to authenticated using (user_id = auth.uid());

revoke all on function public.create_household(text, text) from public, anon;
revoke all on function public.join_household(text, text) from public, anon;
revoke all on function public.rotate_join_code(uuid) from public, anon;
revoke all on function public.bump_ai_usage(int) from public, anon;
grant execute on function public.create_household(text, text) to authenticated;
grant execute on function public.join_household(text, text) to authenticated;
grant execute on function public.rotate_join_code(uuid) to authenticated;
grant execute on function public.bump_ai_usage(int) to authenticated;
grant select, update, delete on public.households to authenticated;
grant select, update, delete on public.members to authenticated;
grant select, insert, update, delete on public.docs to authenticated;
grant select on public.ai_usage to authenticated;

-- ---------- bring your own AI key ----------
-- Each person's key is encrypted in Supabase Vault. The app can save, replace or remove its own key and
-- see which provider and last 4 characters are on file. Nobody can read a key back except the ai
-- Edge Function, which calls ai_key_for() with the service role key.
create table if not exists public.ai_keys (
  user_id uuid primary key references auth.users(id) on delete cascade,
  provider text not null check (provider in ('gemini', 'claude', 'openai')),
  secret_id uuid not null,
  hint text not null default '',
  model text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.ai_keys enable row level security;
revoke all on public.ai_keys from public, anon, authenticated;

create or replace function public.set_my_ai_key(p_provider text, p_key text, p_model text default '')
returns jsonb
language plpgsql security definer set search_path = public, vault as $$
declare uid uuid := auth.uid(); sid uuid; k text := btrim(coalesce(p_key, ''));
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_provider not in ('gemini', 'claude', 'openai') then raise exception 'Pick Gemini, Claude or OpenAI' using errcode = '22023'; end if;
  if length(k) < 20 or length(k) > 300 or k ~ '\s' then raise exception 'That does not look like an API key' using errcode = '22023'; end if;
  select secret_id into sid from ai_keys where user_id = uid;
  if sid is null then
    sid := vault.create_secret(k, 'liq_ai_' || uid::text || '_' || floor(extract(epoch from clock_timestamp()) * 1000)::bigint, 'Liquidate AI key');
  else
    perform vault.update_secret(sid, k);
  end if;
  insert into ai_keys (user_id, provider, secret_id, hint, model, updated_at)
  values (uid, p_provider, sid, right(k, 4), left(btrim(coalesce(p_model, '')), 60), now())
  on conflict (user_id) do update set provider = excluded.provider, secret_id = excluded.secret_id, hint = excluded.hint, model = excluded.model, updated_at = now();
  return jsonb_build_object('provider', p_provider, 'hint', right(k, 4), 'model', left(btrim(coalesce(p_model, '')), 60));
end $$;

create or replace function public.clear_my_ai_key()
returns void
language plpgsql security definer set search_path = public, vault as $$
declare sid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '28000'; end if;
  delete from ai_keys where user_id = auth.uid() returning secret_id into sid;
  if sid is not null then delete from vault.secrets where id = sid; end if;
end $$;

create or replace function public.my_ai_key()
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('provider', provider, 'hint', hint, 'model', model, 'updated_at', updated_at)
  from ai_keys where user_id = auth.uid() $$;

create or replace function public.ai_key_for(p_user uuid)
returns jsonb
language sql stable security definer set search_path = public, vault as $$
  select jsonb_build_object('provider', k.provider, 'model', k.model, 'key', d.decrypted_secret)
  from ai_keys k join vault.decrypted_secrets d on d.id = k.secret_id where k.user_id = p_user $$;

revoke all on function public.set_my_ai_key(text, text, text) from public, anon;
revoke all on function public.clear_my_ai_key() from public, anon;
revoke all on function public.my_ai_key() from public, anon;
revoke all on function public.ai_key_for(uuid) from public, anon, authenticated;
grant execute on function public.set_my_ai_key(text, text, text) to authenticated;
grant execute on function public.clear_my_ai_key() to authenticated;
grant execute on function public.my_ai_key() to authenticated;
grant execute on function public.ai_key_for(uuid) to service_role;

-- ---------- live updates ----------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.docs; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.members; exception when duplicate_object then null; end;
  end if;
end $$;

-- ---------- photo backup bucket ----------
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('photos', 'photos', false, 6291456, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;
  end if;
end $$;

-- ---------- limits, so one account can't fill the free plan ----------
create or replace function public.hh_photos_ok(hh uuid) returns boolean
language sql stable security definer set search_path = public, storage as $$
  select count(*) < 5000 from storage.objects where bucket_id = 'photos' and name like hh::text || '/%' $$;

create or replace function public.docs_cap() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from docs where household_id = new.household_id) >= 10000 then
    raise exception 'This household has reached its storage limit' using errcode = 'P0004';
  end if;
  return new;
end $$;
drop trigger if exists docs_cap on public.docs;
create trigger docs_cap before insert on public.docs for each row execute function public.docs_cap();

-- ---------- invite-only sign-up ----------
-- New accounts need an invite: a one-time app invite link from an existing household owner, or a
-- household join link. Accounts that already exist are not affected.
-- To open sign-up to anyone again:  insert into app_settings values ('signup', 'open') on conflict (k) do update set v = 'open';
create table if not exists public.app_settings (k text primary key, v text not null);
alter table public.app_settings enable row level security;
revoke all on public.app_settings from public, anon, authenticated;

create table if not exists public.app_invites (
  code text primary key,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  used_by uuid,
  used_at timestamptz
);
alter table public.app_invites enable row level security;
revoke all on public.app_invites from public, anon, authenticated;

create or replace function public.signup_gate() returns trigger
language plpgsql security definer set search_path = public as $$
declare c text := upper(regexp_replace(coalesce(new.raw_user_meta_data ->> 'invite', ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if coalesce((select v from app_settings where k = 'signup'), 'invite') = 'open' then return new; end if;
  if c <> '' and exists (select 1 from households where join_code = c) then return new; end if;
  update app_invites set used_by = new.id, used_at = now() where code = c and used_by is null and expires_at > now();
  if found then return new; end if;
  raise exception 'Sign-up is invite-only' using errcode = '42501';
end $$;
drop trigger if exists signup_gate on auth.users;
create trigger signup_gate before insert on auth.users for each row execute function public.signup_gate();

create or replace function public.create_app_invite() returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not exists (select 1 from households where owner_id = auth.uid()) then
    raise exception 'Only a household owner can invite people' using errcode = '42501';
  end if;
  if (select count(*) from app_invites where created_by = auth.uid() and used_by is null and expires_at > now()) >= 10 then
    raise exception 'You have 10 unused invites already' using errcode = 'P0001';
  end if;
  c := new_join_code();
  insert into app_invites (code, created_by) values (c, auth.uid());
  return c;
end $$;

-- ---------- delete my account ----------
-- Removes the person's households (with every listing in them), their listings in other households,
-- their AI key and their login. The app deletes their photos first.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, vault, auth as $$
declare uid uuid := auth.uid(); sid uuid;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  delete from public.ai_keys where user_id = uid returning secret_id into sid;
  if sid is not null then delete from vault.secrets where id = sid; end if;
  delete from public.docs where path = 'fam/' || uid::text || '/items';
  delete from public.households where owner_id = uid;
  delete from public.app_invites where created_by = uid;
  delete from auth.users where id = uid;
end $$;

revoke all on function public.create_app_invite() from public, anon;
revoke all on function public.delete_my_account() from public, anon;
revoke all on function public.signup_gate() from public, anon, authenticated;
revoke all on function public.docs_cap() from public, anon, authenticated;
revoke all on function public.hh_photos_ok(uuid) from public, anon;
grant execute on function public.hh_photos_ok(uuid) to authenticated;
grant execute on function public.create_app_invite() to authenticated;
grant execute on function public.delete_my_account() to authenticated;

drop policy if exists photos_read on storage.objects;
create policy photos_read on storage.objects for select to authenticated using (
  bucket_id = 'photos' and (
    public.is_hh_owner(public.safe_uuid((storage.foldername(name))[1]))
    or ((storage.foldername(name))[2] = auth.uid()::text and public.is_hh_member(public.safe_uuid((storage.foldername(name))[1])))
  ));
drop policy if exists photos_insert on storage.objects;
create policy photos_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'photos' and (storage.foldername(name))[2] = auth.uid()::text
  and public.hh_photos_ok(public.safe_uuid((storage.foldername(name))[1])) and (
    public.is_hh_owner(public.safe_uuid((storage.foldername(name))[1]))
    or public.is_hh_member(public.safe_uuid((storage.foldername(name))[1]))
  ));
drop policy if exists photos_update on storage.objects;
create policy photos_update on storage.objects for update to authenticated using (
  bucket_id = 'photos' and (storage.foldername(name))[2] = auth.uid()::text and (
    public.is_hh_owner(public.safe_uuid((storage.foldername(name))[1]))
    or public.is_hh_member(public.safe_uuid((storage.foldername(name))[1]))
  ));
drop policy if exists photos_delete on storage.objects;
create policy photos_delete on storage.objects for delete to authenticated using (
  bucket_id = 'photos' and (
    public.is_hh_owner(public.safe_uuid((storage.foldername(name))[1]))
    or ((storage.foldername(name))[2] = auth.uid()::text and public.is_hh_member(public.safe_uuid((storage.foldername(name))[1])))
  ));
