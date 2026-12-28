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
