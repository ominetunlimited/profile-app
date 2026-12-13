-- 0030: Direct Connect (Master Prompt v9 section 39.13)
-- A verified professional can pitch a verified business, but ONLY a business that has explicitly opted in to being found.
-- Nothing here exports contact details: the directory returns no email address, and the pitch is delivered inside PROFILE.
-- Every rule is enforced in functions, so it holds even if a client is modified (section 37.17):
--   * the target must have opted in (never inferred, scraped or defaulted on) and be a verified organisation
--   * the sender must be an individual with a verified identity
--   * the evidence attached to a pitch is computed here from the sender's own records, never accepted from the client
--   * at most 5 pitches per sender per rolling 30 days, and a cooldown before pitching the same organisation again
-- No commission is taken on whatever is agreed afterwards (section 39.13).
-- All statements are written to be re-runnable.

-- 1. Organisation opt-in. Off by default, and only ever turned on by the organisation itself.
alter table public.accounts
  add column if not exists open_to_direct_pitches boolean not null default false,
  add column if not exists direct_pitch_categories text[] not null default '{}',
  add column if not exists direct_pitch_response text;

alter table public.accounts drop constraint if exists accounts_direct_pitch_categories_chk;
alter table public.accounts add constraint accounts_direct_pitch_categories_chk
  check (cardinality(direct_pitch_categories) <= 8);
alter table public.accounts drop constraint if exists accounts_direct_pitch_response_chk;
alter table public.accounts add constraint accounts_direct_pitch_response_chk
  check (direct_pitch_response is null or length(direct_pitch_response) <= 120);

-- 2. Pitches. No insert, update or delete policy: writes happen only through the functions below.
create table if not exists public.direct_pitches (
  id uuid primary key default gen_random_uuid(),
  from_email text not null references public.accounts(email) on delete cascade,
  to_org_email text not null references public.accounts(email) on delete cascade,
  message text not null check (length(message) between 40 and 1500),
  evidence jsonb not null default '{}'::jsonb,
  status text not null default 'sent' check (status in ('sent', 'viewed', 'responded', 'declined')),
  created_at timestamptz not null default now(),
  viewed_at timestamptz,
  responded_at timestamptz,
  check (from_email <> to_org_email)
);
create index if not exists direct_pitches_from_idx on public.direct_pitches (from_email, created_at desc);
create index if not exists direct_pitches_to_idx on public.direct_pitches (to_org_email, created_at desc);
alter table public.direct_pitches enable row level security;
drop policy if exists direct_pitches_select on public.direct_pitches;
create policy direct_pitches_select on public.direct_pitches for select
  using (from_email = public.current_account_email() or to_org_email = public.current_account_email());

-- 3. The directory: organisations that opted in. No email address is ever returned, and results are capped,
--    so this cannot be used to harvest a contact list.
create or replace function public.list_direct_connect_orgs(p_query text default '', p_category text default '')
returns table (username text, legal_name text, org_type text, country text, city text, categories text[], response_note text)
language plpgsql stable security definer set search_path = public as $$
declare me text := public.current_account_email(); q text := lower(trim(coalesce(p_query, ''))); c text := lower(trim(coalesce(p_category, '')));
begin
  if me is null then raise exception 'Not signed in.' using errcode = '42501'; end if;
  return query
    select a.username, a.legal_name, a.org_type, a.country, a.city, a.direct_pitch_categories, a.direct_pitch_response
    from public.accounts a
    where a.account_type = 'organisation'
      and a.open_to_direct_pitches
      and a.registry_level = 'verified'
      and a.username is not null
      and a.email <> me
      and not public.is_blocked_pair(me, a.email)
      and (q = '' or position(q in lower(a.legal_name)) > 0 or position(q in lower(coalesce(a.city, ''))) > 0 or position(q in lower(a.country)) > 0)
      and (c = '' or exists (select 1 from unnest(a.direct_pitch_categories) k where lower(k) = c))
    order by a.legal_name
    limit 30;
end $$;

-- 4. Send a pitch.
create or replace function public.send_direct_pitch(p_org_username text, p_message text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me text := public.current_account_email();
  org public.accounts;
  msg text := trim(coalesce(p_message, ''));
  new_id uuid;
  ev jsonb;
begin
  if me is null then raise exception 'Not signed in.' using errcode = '42501'; end if;
  if not exists (select 1 from public.accounts where email = me and account_type = 'individual') then
    raise exception 'Only individual accounts can send a pitch.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.verification_requests v where v.owner_email = me and v.module_key = 'identity' and v.status = 'verified') then
    raise exception 'Verify your identity before sending a pitch.' using errcode = 'P0001';
  end if;
  if length(msg) < 40 then raise exception 'Write at least a couple of sentences so they know who you are and what you offer.' using errcode = 'P0001'; end if;
  if length(msg) > 1500 then raise exception 'Keep your pitch under 1,500 characters.' using errcode = 'P0001'; end if;

  -- One answer for "does not exist", "has not opted in" and "blocked you", so this cannot be used to probe.
  select * into org from public.accounts
    where lower(username) = lower(coalesce(p_org_username, ''))
      and account_type = 'organisation' and open_to_direct_pitches and registry_level = 'verified'
      and email <> me and not public.is_blocked_pair(me, email);
  if not found then raise exception 'This organisation is not open to pitches.' using errcode = 'P0001'; end if;

  if (select count(*) from public.direct_pitches where from_email = me and created_at > now() - interval '30 days') >= 5 then
    raise exception 'You have used your 5 pitches for this month. Your allowance renews on a rolling 30-day basis.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.direct_pitches
    where from_email = me and to_org_email = org.email
      and created_at > now() - (case when status = 'declined' then interval '90 days' else interval '30 days' end)
  ) then
    raise exception 'You have already pitched this organisation recently. Please give them time to respond.' using errcode = 'P0001';
  end if;

  -- Evidence is read from the sender's own records here, never taken from the request.
  ev := jsonb_build_object(
    'identity_verified', true,
    'recorded_work', (select count(*) from public.activities where owner_email = me),
    'confirmed_records', (select count(*) from public.verification_requests where owner_email = me and status = 'verified'),
    'references', (select count(*) from public.professional_references where subject_email = me and status = 'completed')
  );
  insert into public.direct_pitches (from_email, to_org_email, message, evidence)
    values (me, org.email, msg, ev) returning id into new_id;
  perform public.emit_notification(org.email, 'direct_pitch_received', '/org/me/direct-connect', 'direct_pitch', new_id::text, '{}'::jsonb);
  return new_id;
end $$;

-- 5. What I have sent.
create or replace function public.list_my_direct_pitches()
returns table (id uuid, org_name text, org_username text, message text, evidence jsonb, status text, created_at timestamptz, responded_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, o.legal_name, o.username, p.message, p.evidence, p.status, p.created_at, p.responded_at
  from public.direct_pitches p join public.accounts o on o.email = p.to_org_email
  where p.from_email = public.current_account_email()
  order by p.created_at desc limit 100;
$$;

-- 6. What my organisation has received. The sender chose to introduce themselves, so their name and address come with it.
create or replace function public.list_direct_pitches_received()
returns table (id uuid, sender_email text, sender_name text, sender_username text, sender_headline text, sender_country text,
               message text, evidence jsonb, status text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, s.email, s.legal_name, s.username, s.headline, s.country, p.message, p.evidence, p.status, p.created_at
  from public.direct_pitches p join public.accounts s on s.email = p.from_email
  where p.to_org_email = public.current_account_email()
  order by p.created_at desc limit 200;
$$;

-- 7. The organisation answers. Forward only: sent -> viewed -> responded or declined, and those two are final.
create or replace function public.respond_direct_pitch(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.current_account_email(); p public.direct_pitches;
begin
  if p_status not in ('viewed', 'responded', 'declined') then raise exception 'Invalid response.' using errcode = 'P0001'; end if;
  select * into p from public.direct_pitches where id = p_id and to_org_email = me;
  if not found then raise exception 'Pitch not found.' using errcode = '42501'; end if;
  if p.status in ('responded', 'declined') then raise exception 'This pitch has already been answered.' using errcode = 'P0001'; end if;
  if p_status = 'viewed' and p.status = 'viewed' then return; end if;
  update public.direct_pitches set
      status = p_status,
      viewed_at = coalesce(viewed_at, now()),
      responded_at = case when p_status in ('responded', 'declined') then now() else responded_at end
    where id = p_id;
  if p_status in ('responded', 'declined') then
    perform public.emit_notification(p.from_email, 'direct_pitch_response', '/direct-connect', 'direct_pitch', p_id::text,
      jsonb_build_object('detail', case when p_status = 'responded' then 'responded to' else 'declined' end));
  end if;
end $$;

revoke all on function public.list_direct_connect_orgs(text, text) from public;
revoke all on function public.send_direct_pitch(text, text) from public;
revoke all on function public.list_my_direct_pitches() from public;
revoke all on function public.list_direct_pitches_received() from public;
revoke all on function public.respond_direct_pitch(uuid, text) from public;
grant execute on function public.list_direct_connect_orgs(text, text) to authenticated;
grant execute on function public.send_direct_pitch(text, text) to authenticated;
grant execute on function public.list_my_direct_pitches() to authenticated;
grant execute on function public.list_direct_pitches_received() to authenticated;
grant execute on function public.respond_direct_pitch(uuid, text) to authenticated;

insert into public.notification_event_types (event_type, category, mandatory, self_allowed, group_window, template) values
  ('direct_pitch_received', 'professional', false, false, null, '{actor} sent your organisation a pitch.'),
  ('direct_pitch_response', 'professional', false, false, null, '{actor} {detail} your pitch.')
on conflict (event_type) do nothing;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'direct_pitches') then
    alter publication supabase_realtime add table public.direct_pitches;
  end if;
end $$;
