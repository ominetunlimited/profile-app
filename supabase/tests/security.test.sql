-- Account integrity (0032) and Direct Connect (0030). Each check raises if the rule is broken.
\set ON_ERROR_STOP on
set client_min_messages = notice;

create function public.t_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', coalesce(uid::text, ''), false) $$;
create function public.t_fails(stmt text, label text) returns void language plpgsql as $$
begin
  begin execute stmt; exception when others then raise notice 'ok   %', label; return; end;
  raise exception 'FAIL %: statement succeeded', label;
end $$;
create function public.t_is(cond boolean, label text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL %', label; end if;
  raise notice 'ok   %', label;
end $$;
grant execute on function public.t_as(uuid), public.t_fails(text, text), public.t_is(boolean, text) to authenticated;

insert into auth.users values
  ('00000000-0000-0000-0000-000000000001', 'ada@x.test'),
  ('00000000-0000-0000-0000-000000000002', 'org@x.test'),
  ('00000000-0000-0000-0000-000000000003', 'mallory@x.test'),
  ('00000000-0000-0000-0000-000000000004', 'shut@x.test');
-- What the app sends at sign-up (0033).
update auth.users set raw_user_meta_data = '{"date_of_birth":"1990-01-01","consents":{"identity_and_conduct":"v1","privacy_and_data":"v1"}}';
insert into auth.users values
  ('00000000-0000-0000-0000-000000000005', 'young@x.test', jsonb_build_object('date_of_birth', (current_date - interval '15 years')::date, 'consents', '{"identity_and_conduct":"v1","privacy_and_data":"v1"}'::jsonb)),
  ('00000000-0000-0000-0000-000000000006', 'noconsent@x.test', '{"date_of_birth":"1990-01-01"}');

set role authenticated;
select t_as('00000000-0000-0000-0000-000000000003');
select t_fails($$insert into accounts (id,email,account_type,legal_name,country) values ('00000000-0000-0000-0000-000000000003','victim@x.test','individual','M','NG')$$, 'cannot take another email at sign-up');
insert into accounts (id,email,account_type,legal_name,username,country,org_type,registry_level)
  values ('00000000-0000-0000-0000-000000000003','mallory@x.test','organisation','Mallory Ltd','mallory','NG','Company','verified');
select t_is((select registry_level from accounts where email='mallory@x.test') = 'user_submitted', 'an organisation cannot sign up already verified');
select t_fails($$update accounts set registry_level='verified' where email='mallory@x.test'$$, 'cannot verify itself later');
select t_fails($$update accounts set email='victim@x.test' where email='mallory@x.test'$$, 'cannot change its email');
select t_fails($$update accounts set account_type='individual' where email='mallory@x.test'$$, 'cannot change its account type');
update accounts set legal_name = 'Mallory Limited' where email='mallory@x.test';
select t_is((select legal_name from accounts where email='mallory@x.test') = 'Mallory Limited', 'ordinary profile edits still work');

select t_as('00000000-0000-0000-0000-000000000001');
insert into accounts (id,email,account_type,legal_name,username,country) values ('00000000-0000-0000-0000-000000000001','Ada@x.test','individual','Ada','ada','NG');
select t_is(true, 'sign-up works when the email differs only by case');
select t_as('00000000-0000-0000-0000-000000000002');
insert into accounts (id,email,account_type,legal_name,username,country,org_type) values ('00000000-0000-0000-0000-000000000002','org@x.test','organisation','Open Org','openorg','NG','Company');
select t_as('00000000-0000-0000-0000-000000000004');
insert into accounts (id,email,account_type,legal_name,username,country,org_type) values ('00000000-0000-0000-0000-000000000004','shut@x.test','organisation','Shut Org','shutorg','NG','Company');

-- PROFILE verifies two organisations (service side). Only one opts in.
reset role; select t_as(null);
update accounts set registry_level='verified' where username in ('openorg','shutorg');
set role authenticated;
select t_as('00000000-0000-0000-0000-000000000002');
update accounts set open_to_direct_pitches=true where username='openorg';

select t_as('00000000-0000-0000-0000-000000000001');
select t_is((select count(*) from list_direct_connect_orgs()) = 1, 'directory lists only verified organisations that opted in');
select t_is((select to_jsonb(d)::text not like '%@%' from list_direct_connect_orgs() d), 'directory returns no email address');
select t_fails($$select send_direct_pitch('openorg', repeat('a',60))$$, 'unverified identity cannot pitch');
select t_fails($$insert into verification_requests (owner_email,module_key,module_name,identifier_value,issuer_name,status) values ('Ada@x.test','identity','Identity','1','x','verified')$$, 'cannot mark own identity verified');

reset role; select t_as(null);
insert into verification_requests (owner_email,module_key,module_name,identifier_value,issuer_name,status) values ('Ada@x.test','identity','Identity','1','PROFILE','verified');
set role authenticated;
select t_as('00000000-0000-0000-0000-000000000001');
select t_fails($$select send_direct_pitch('shutorg', repeat('a',60))$$, 'cannot pitch an organisation that has not opted in');
select t_fails($$select send_direct_pitch('openorg', 'too short')$$, 'short pitch refused');
select t_fails($$insert into direct_pitches (from_email,to_org_email,message) values ('Ada@x.test','org@x.test',repeat('a',60))$$, 'direct insert blocked');
select send_direct_pitch('openorg', repeat('a',60));
select t_is((select (evidence->>'identity_verified')::boolean from direct_pitches), 'evidence computed on the server');
select t_fails($$select send_direct_pitch('openorg', repeat('b',60))$$, 'cooldown on the same organisation');
update direct_pitches set status='responded';
delete from direct_pitches;
select t_is((select count(*) from direct_pitches where status='sent') = 1, 'sender cannot alter or delete a sent pitch');

select t_as('00000000-0000-0000-0000-000000000003');
select t_is((select count(*) from direct_pitches) = 0, 'outsider cannot read pitches');
select t_fails(format('select respond_direct_pitch(%L,%L)', (select gen_random_uuid()), 'declined'), 'outsider cannot respond');

select t_as('00000000-0000-0000-0000-000000000002');
select respond_direct_pitch((select id from direct_pitches), 'declined');
select t_is((select status from direct_pitches) = 'declined', 'organisation can answer');
select t_fails($$select respond_direct_pitch((select id from direct_pitches), 'responded')$$, 'an answer is final');

reset role; select t_as(null);
delete from direct_pitches;
insert into direct_pitches (from_email,to_org_email,message,created_at)
  select 'Ada@x.test','shut@x.test',repeat('a',60), now() - interval '1 day' from generate_series(1,5);
set role authenticated;
select t_as('00000000-0000-0000-0000-000000000001');
select t_fails($$select send_direct_pitch('openorg', repeat('c',60))$$, 'five pitches per 30 days');
reset role;

-- Consent and age (0033)
set role authenticated;
select t_as('00000000-0000-0000-0000-000000000005');
select t_fails($$insert into accounts (id,email,account_type,legal_name,country) values ('00000000-0000-0000-0000-000000000005','young@x.test','individual','Y','NG')$$, 'under 16 is refused by the database');
select t_as('00000000-0000-0000-0000-000000000006');
select t_fails($$insert into accounts (id,email,account_type,legal_name,country) values ('00000000-0000-0000-0000-000000000006','noconsent@x.test','individual','N','NG')$$, 'sign-up without consent is refused');
select t_as('00000000-0000-0000-0000-000000000001');
select t_is((select count(*) from consent_records) = 2, 'both consents recorded, and only your own are visible');
select t_is((select date_of_birth from account_private) = date '1990-01-01', 'date of birth stored privately');
delete from consent_records;
update consent_records set version = 'forged';
select t_is((select count(*) from consent_records where version = 'v1') = 2, 'consent records cannot be altered or deleted');
select t_fails($$insert into consent_records (user_id,document_group,version) values ('00000000-0000-0000-0000-000000000001','privacy_and_data','v9')$$, 'consent cannot be written directly');
reset role;
select t_is((select not (raw_user_meta_data ? 'date_of_birth') from auth.users where email = 'Ada@x.test' or email = 'ada@x.test'), 'date of birth removed from sign-in metadata');

-- Account deletion window (0034)
set role authenticated;
select t_as('00000000-0000-0000-0000-000000000001');
update accounts set profile_visibility = 'public' where username = 'ada';
insert into data_requests (user_email, kind, purge_after) values (current_account_email(), 'delete', now() - interval '1 day');
select t_is((select purge_after > now() + interval '29 days' from data_requests where kind = 'delete'), 'the database sets the 30-day window, not the client');
select t_is((select profile_visibility from accounts where username = 'ada') = 'private', 'profile hidden while deletion is pending');
select t_fails($$insert into data_requests (user_email, kind) values (current_account_email(), 'delete')$$, 'only one open deletion request');
reset role; select t_as(null);
select t_fails($$update data_requests set status = 'completed' where kind = 'delete'$$, 'cannot be completed inside the recovery window');
set role authenticated;
select t_as('00000000-0000-0000-0000-000000000003');
select t_fails($$select cancel_account_deletion()$$, 'cannot cancel someone else''s request');
select t_as('00000000-0000-0000-0000-000000000001');
select cancel_account_deletion();
select t_is((select status from data_requests where kind = 'delete') = 'cancelled', 'owner can cancel');
select t_is((select profile_visibility from accounts where username = 'ada') = 'public', 'visibility restored on cancel');
reset role;
