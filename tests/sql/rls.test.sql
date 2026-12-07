-- RLS and household flow tests. Run by tests/sql/run.sh against a throwaway Postgres.
\set ON_ERROR_STOP 1
\pset tuples_only on
\o /dev/null
-- Invite-only is the default: a bare sign-up is refused.
do $$ begin insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000ff', 'walkin@example.com'); raise exception 'uninvited sign-up accepted'; exception when insufficient_privilege then null; end $$;
insert into app_settings values ('signup', 'open');
insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-00000000000a', 'sam@example.com'),
 ('00000000-0000-0000-0000-00000000000b', 'friend@example.com'),
 ('00000000-0000-0000-0000-00000000000c', 'stranger@example.com');

create function pg_temp.as_user(u text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claims', json_build_object('sub', u)::text, false); end $$;
create function pg_temp.expect_fail(q text, why text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then return; end;
  raise exception 'EXPECTED FAILURE did not happen: %', why;
end $$;

set role authenticated;
-- A: owner creates a household
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
create temp table t_hh as select * from public.create_household('Rivera house', 'Sam');
do $$ begin assert (select count(*) from households) = 1, 'owner sees household'; assert (select length(join_code) from households) = 8; end $$;
insert into docs (household_id, path, id, data) select id, 'items', 'i1', '{"id":"i1","title":"Fender amp"}' from t_hh;
insert into docs (household_id, path, id, data) select id, 'prefs', 'setup', '{"ebay":true}' from t_hh;
do $$ begin assert (select updated_by from docs where id='i1') = '00000000-0000-0000-0000-00000000000a'; end $$;
select pg_temp.expect_fail($q$ select bump_ai_usage(0) $q$, 'over daily limit');
do $$ begin assert bump_ai_usage(10) >= 1; end $$;

-- B: friend joins with the code, starts pending
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ begin assert (select count(*) from households) = 0, 'friend cannot see before joining'; end $$;
select pg_temp.expect_fail($q$ select join_household('NOPE1234', 'X') $q$, 'bad code');
reset role; create temp table t_code as select join_code from households; grant select on t_code to authenticated; set role authenticated;
select join_household(lower((select join_code from t_code)), 'Sam') ->> 'status' as status;
do $$ begin assert (select status from members where user_id = auth.uid()) = 'pending'; end $$;
do $$ begin assert (select count(*) from docs) = 0, 'pending member sees no docs'; end $$;
select pg_temp.expect_fail($q$ insert into docs (household_id, path, id, data) select household_id, 'fam/00000000-0000-0000-0000-00000000000b/items', 'x', '{}' from members where user_id = auth.uid() $q$, 'pending cannot write');
select pg_temp.expect_fail($q$ update members set status = 'approved' where user_id = auth.uid() $q$, 'self-approve');
select pg_temp.expect_fail($q$ select bump_ai_usage(10) $q$, 'pending has no AI');
reset role; create temp table t_bump as select 1; set role authenticated;

-- A approves B
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
do $$ begin assert (select count(*) from members where status = 'pending') = 1, 'owner sees pending'; end $$;
update members set status = 'approved' where user_id = '00000000-0000-0000-0000-00000000000b';
do $$ begin assert (select decided_at is not null from members where user_id = '00000000-0000-0000-0000-00000000000b'); end $$;
select pg_temp.expect_fail($q$ update members set role = 'owner' where user_id = '00000000-0000-0000-0000-00000000000b' $q$, 'no role change');
delete from members where user_id = '00000000-0000-0000-0000-00000000000a';
do $$ begin assert (select count(*) from members where role='owner') = 1; end $$;

-- B is approved: own fam path + prefs read only
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
insert into docs (household_id, path, id, data) select household_id, 'fam/00000000-0000-0000-0000-00000000000b/items', 'f1', '{"id":"f1","status":"review"}' from members where user_id = auth.uid();
update docs set data = '{"id":"f1","status":"review","title":"Desk"}' where id = 'f1';
do $$ begin assert (select count(*) from docs) = 2, 'member sees own item + prefs'; assert not exists (select 1 from docs where path = 'items'); end $$;
select pg_temp.expect_fail($q$ insert into docs (household_id, path, id, data) select household_id, 'items', 'hack', '{}' from members where user_id = auth.uid() $q$, 'member cannot write owner items');
select pg_temp.expect_fail($q$ insert into docs (household_id, path, id, data) select household_id, 'fam/00000000-0000-0000-0000-00000000000c/items', 'hack', '{}' from members where user_id = auth.uid() $q$, 'member cannot write others path');
update docs set data = '{"hacked":true}' where path = 'prefs';
do $$ begin assert (select count(*) from docs where data ? 'hacked') = 0, 'prefs update silently blocked'; end $$;
update members set name = 'Sammy' where user_id = auth.uid();
do $$ begin assert (select count(*) from members) = 1, 'member sees only own membership row'; end $$;
do $$ begin assert bump_ai_usage(10) = 1; end $$;
-- storage: own folder only
insert into storage.objects (bucket_id, name) select 'photos', household_id || '/00000000-0000-0000-0000-00000000000b/p1.jpg' from members where user_id = auth.uid();
select pg_temp.expect_fail($q$ insert into storage.objects (bucket_id, name) select 'photos', household_id || '/00000000-0000-0000-0000-00000000000a/p2.jpg' from members where user_id = auth.uid() $q$, 'no upload into owner folder');
select pg_temp.expect_fail($q$ insert into storage.objects (bucket_id, name) values ('photos', 'garbage/path.jpg') $q$, 'junk path');

-- A sees B's item and photo, can edit B's item (approve)
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
update docs set data = data || '{"status":"draft"}' where id = 'f1';
do $$ begin assert (select data->>'status' from docs where id = 'f1') = 'draft'; assert (select count(*) from storage.objects) = 1, 'owner sees member photo'; end $$;
insert into storage.objects (bucket_id, name) select 'photos', id || '/00000000-0000-0000-0000-00000000000a/o1.jpg' from households;

-- C: stranger sees nothing, cannot touch anything
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  assert (select count(*) from households) = 0; assert (select count(*) from docs) = 0;
  assert (select count(*) from members) = 0; assert (select count(*) from storage.objects) = 0;
end $$;
select pg_temp.expect_fail($q$ select rotate_join_code((select id from t_hh limit 1)) $q$, 'stranger cannot rotate');
update docs set data = '{}'; delete from docs; delete from households;
select pg_temp.expect_fail($q$ select bump_ai_usage(10) $q$, 'stranger has no AI');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
do $$ begin assert (select count(*) from docs) = 3, 'stranger changed nothing'; end $$;

-- B leaves; access ends
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
delete from members where user_id = auth.uid();
do $$ begin assert (select count(*) from docs) = 0, 'left member loses access'; end $$;

-- A rotates code, denies a re-join, deletes household (cascade)
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
do $$ declare old text; begin select join_code into old from households; assert rotate_join_code((select id from households)) <> old; end $$;
reset role; delete from t_code; insert into t_code select join_code from households; set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select join_household((select join_code from t_code), 'Sam again');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
update members set status = 'denied' where user_id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ begin assert (select status from members) = 'denied'; assert (select count(*) from docs) = 0; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
delete from households;
do $$ begin assert (select count(*) from docs) = 0 and (select count(*) from members) = 0, 'cascade'; end $$;

-- Own AI keys: save, replace, see only provider and last 4; nobody else (and not even you) can read the key
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
do $$ begin
  assert (set_my_ai_key('gemini', 'AIzaFAKEKEY-0123456789abcd') ->> 'hint') = 'abcd';
  assert (set_my_ai_key('openai', 'sk-FAKEKEY-0123456789wxyz', 'gpt-5-mini') ->> 'provider') = 'openai';
  assert (my_ai_key() ->> 'hint') = 'wxyz';
  assert not (my_ai_key() ? 'key');
end $$;
do $$ begin perform set_my_ai_key('gemini', 'short'); raise exception 'short key accepted'; exception when sqlstate '22023' then null; end $$;
do $$ begin perform * from ai_keys; raise exception 'ai_keys readable'; exception when insufficient_privilege then null; end $$;
do $$ begin perform ai_key_for(auth.uid()); raise exception 'ai_key_for callable by a user'; exception when insufficient_privilege then null; end $$;
do $$ begin perform * from vault.secrets; raise exception 'vault readable'; exception when insufficient_privilege or invalid_schema_name then null; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ begin assert my_ai_key() is null, 'B sees no key'; end $$;
reset role;
set role service_role;
do $$ begin assert (ai_key_for('00000000-0000-0000-0000-00000000000a') ->> 'key') = 'sk-FAKEKEY-0123456789wxyz', 'function reads it'; end $$;
reset role; set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select clear_my_ai_key();
do $$ begin assert my_ai_key() is null; end $$;
reset role;
do $$ begin assert (select count(*) from vault.secrets) = 0, 'secret removed'; end $$;
set role authenticated;

-- Invite-only sign-up, invites, limits and account deletion
reset role;
delete from app_settings where k = 'signup';
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.expect_fail($q$ select create_app_invite() $q$, 'non-owner cannot invite');
do $$ begin perform * from app_invites; raise exception 'invites readable'; exception when insufficient_privilege then null; end $$;
do $$ begin perform * from app_settings; raise exception 'settings readable'; exception when insufficient_privilege then null; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
create temp table t_h2 as select * from public.create_household('Second', 'Owner');
create temp table t_inv as select create_app_invite() as c;
reset role;
-- a used or wrong code is refused; a good code works once; a household join code works
do $$ begin insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000f1', 'w1@example.com', '{"invite":"NOPE1234"}'); raise exception 'bad invite accepted'; exception when insufficient_privilege then null; end $$;
insert into auth.users (id, email, raw_user_meta_data) select '00000000-0000-0000-0000-0000000000f2', 'friend2@example.com', jsonb_build_object('invite', lower(c)) from t_inv;
do $$ begin assert (select used_by from app_invites) = '00000000-0000-0000-0000-0000000000f2', 'invite marked used'; end $$;
do $$ begin insert into auth.users (id, email, raw_user_meta_data) select '00000000-0000-0000-0000-0000000000f3', 'w3@example.com', jsonb_build_object('invite', c) from t_inv; raise exception 'invite reused'; exception when insufficient_privilege then null; end $$;
insert into auth.users (id, email, raw_user_meta_data) select '00000000-0000-0000-0000-0000000000f4', 'fam@example.com', jsonb_build_object('invite', join_code) from households where id = (select id from t_h2);
-- delete my account: households, listings, key, login gone; nobody else touched
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f2');
create temp table t_h3 as select * from public.create_household('Friend house', 'Pal');
insert into docs (household_id, path, id, data) select id, 'items', 'x1', '{"t":1}' from t_h3;
select set_my_ai_key('gemini', 'AIzaFRIENDKEY-0123456789abcd');
select delete_my_account();
reset role;
do $$ begin
  assert not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-0000000000f2'), 'login gone';
  assert not exists (select 1 from households where owner_id = '00000000-0000-0000-0000-0000000000f2'), 'households gone';
  assert not exists (select 1 from docs where id = 'x1'), 'listings gone';
  assert (select count(*) from vault.secrets) = 0, 'key gone';
  assert exists (select 1 from auth.users where id = '00000000-0000-0000-0000-00000000000a'), 'others untouched';
end $$;
set role anon;
do $$ begin perform delete_my_account(); raise exception 'anon can call delete'; exception when insufficient_privilege then null; end $$;
reset role;
-- photo cap
do $$ begin assert hh_photos_ok((select id from t_h2)); end $$;
insert into storage.objects (bucket_id, name) select 'photos', (select id from t_h2)::text || '/x/' || g || '.jpg' from generate_series(1, 5000) g;
do $$ begin assert not hh_photos_ok((select id from t_h2)), 'photo cap'; end $$;
set role authenticated;
\o
\echo ALL SQL TESTS PASSED
