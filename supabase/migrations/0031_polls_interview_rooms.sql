-- Community polls and group interview rooms. Additive only: creates new objects, alters nothing.
create table if not exists public.community_polls (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  author_email text not null default public.current_account_email(),
  question text not null check (char_length(question) between 5 and 200),
  options text[] not null check (cardinality(options) between 2 and 8),
  created_at timestamptz not null default now()
);
create table if not exists public.community_poll_votes (
  poll_id uuid not null references public.community_polls(id) on delete cascade,
  voter_email text not null default public.current_account_email(),
  choice int not null check (choice >= 0),
  primary key (poll_id, voter_email)
);
create or replace function public.is_active_member(cid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from community_members where community_id = cid and member_email = current_account_email() and status = 'active') $$;
alter table public.community_polls enable row level security;
alter table public.community_poll_votes enable row level security;
drop policy if exists polls_insert on public.community_polls;
create policy polls_insert on public.community_polls for insert with check (author_email = public.current_account_email() and public.is_active_member(community_id));
drop policy if exists polls_select on public.community_polls;
create policy polls_select on public.community_polls for select using (public.can_read_community(community_id));
drop policy if exists polls_delete on public.community_polls;
create policy polls_delete on public.community_polls for delete using (author_email = public.current_account_email() or public.is_community_mod(community_id));
-- Votes stay secret: people see their own row, and totals only through poll_feed().
drop policy if exists votes_own on public.community_poll_votes;
create policy votes_own on public.community_poll_votes for all using (voter_email = public.current_account_email())
  with check (voter_email = public.current_account_email() and exists (
    select 1 from public.community_polls p where p.id = poll_id and public.is_active_member(p.community_id) and choice < cardinality(p.options)));
create or replace function public.poll_feed(cid uuid) returns table (id uuid, question text, options text[], totals int[], mine int)
language sql stable security definer set search_path = public as $$
  select p.id, p.question, p.options,
    array(select (select count(*)::int from community_poll_votes v where v.poll_id = p.id and v.choice = i - 1) from generate_series(1, cardinality(p.options)) i),
    (select choice from community_poll_votes v where v.poll_id = p.id and v.voter_email = current_account_email())
  from community_polls p where p.community_id = cid and can_read_community(cid) order by p.created_at desc limit 20 $$;

create table if not exists public.interview_rooms (
  id uuid primary key default gen_random_uuid(),
  host_email text not null, title text not null check (char_length(title) between 3 and 120),
  starts_at timestamptz not null, created_at timestamptz not null default now()
);
create table if not exists public.interview_members (
  room_id uuid not null references public.interview_rooms(id) on delete cascade,
  email text not null, primary key (room_id, email)
);
create table if not exists public.interview_messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.interview_rooms(id) on delete cascade,
  sender_email text not null, body text not null check (char_length(body) between 1 and 2000),
  sent_at timestamptz not null default now()
);
-- No direct table access: everything goes through the functions, so candidates never see each other's email.
alter table public.interview_rooms enable row level security;
alter table public.interview_members enable row level security;
alter table public.interview_messages enable row level security;

create or replace function public.account_name(e text) returns text language sql stable security definer set search_path = public as $$
  -- Migration 0025 dropped preferred_display_name: a legal name is always what is shown. Do not read the dropped column.
  select legal_name from accounts where email = e $$;
revoke execute on function public.account_name(text) from public, anon, authenticated;
create or replace function public.interview_contacts() returns table (email text, name text)
language sql stable security definer set search_path = public as $$
  select distinct o.participant_email, account_name(o.participant_email)
  from conversation_participants me join conversation_participants o on o.conversation_id = me.conversation_id and o.participant_email <> me.participant_email
  where me.participant_email = current_account_email() and not is_blocked_pair(me.participant_email, o.participant_email) $$;
create or replace function public.create_interview_room(p_title text, p_starts timestamptz, p_candidates text[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare me text := current_account_email(); rid uuid;
begin
  if me is null or (select count(distinct c) from unnest(p_candidates) c) < 2 then raise exception 'Choose at least two candidates'; end if;
  if exists (select 1 from unnest(p_candidates) c where c not in (select email from interview_contacts())) then raise exception 'Candidates must be people you already message'; end if;
  insert into interview_rooms (host_email, title, starts_at) values (me, p_title, p_starts) returning id into rid;
  insert into interview_members select rid, c from (select distinct unnest(p_candidates || me) c) x;
  return rid;
end $$;
create or replace function public.my_interview_rooms() returns table (id uuid, title text, starts_at timestamptz, host_name text, people int)
language sql stable security definer set search_path = public as $$
  select r.id, r.title, r.starts_at, account_name(r.host_email), (select count(*)::int from interview_members x where x.room_id = r.id)
  from interview_rooms r join interview_members m on m.room_id = r.id and m.email = current_account_email() order by r.starts_at desc $$;
create or replace function public.interview_feed(rid uuid) returns table (id bigint, sender text, mine boolean, body text, sent_at timestamptz)
language sql stable security definer set search_path = public as $$
  select t.id, account_name(t.sender_email), t.sender_email = current_account_email(), t.body, t.sent_at
  from interview_messages t where t.room_id = rid and exists (select 1 from interview_members where room_id = rid and email = current_account_email()) order by t.id $$;
create or replace function public.send_interview_message(rid uuid, p_body text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from interview_members where room_id = rid and email = current_account_email()) then raise exception 'Not a member'; end if;
  insert into interview_messages (room_id, sender_email, body) values (rid, current_account_email(), p_body);
end $$;
