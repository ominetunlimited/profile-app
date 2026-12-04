-- 0028: PROFILE References (Master Prompt v9 section 40.5)
-- A reference is evidence-linked (a reference with no linked activity cannot exist), written only by a referee whose own
-- identity is verified (section 50.1 ReferenceInvitation), and its ratings are never visible to anyone but the two people involved.
-- Writes happen through functions so the rules hold even if a client is modified.

create table if not exists public.reference_requests (
  id uuid primary key default gen_random_uuid(),
  subject_email text not null references public.accounts(email) on delete cascade,
  referee_email text not null references public.accounts(email) on delete cascade,
  relationship text not null check (length(relationship) between 2 and 60),
  category text not null check (category in ('employment', 'academic', 'professional', 'character', 'skills', 'government')),
  purpose text check (purpose is null or length(purpose) <= 60),
  evidence_activity_id uuid not null references public.activities(id) on delete cascade,
  evidence_title text not null default '' check (length(evidence_title) <= 200),
  message text not null default '' check (length(message) <= 1000),
  status text not null default 'requested' check (status in ('requested', 'accepted', 'declined', 'completed', 'withdrawn', 'expired')),
  requested_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (subject_email, referee_email, evidence_activity_id)
);
alter table public.reference_requests enable row level security;
drop policy if exists reference_requests_select on public.reference_requests;
create policy reference_requests_select on public.reference_requests for select
  using (subject_email = public.current_account_email() or referee_email = public.current_account_email());
drop policy if exists reference_requests_insert on public.reference_requests;
create policy reference_requests_insert on public.reference_requests for insert with check (
  subject_email = public.current_account_email()
  and subject_email <> referee_email
  and status = 'requested' and responded_at is null
  and public.can_see_account(referee_email)
  and exists (select 1 from public.activities a where a.id = evidence_activity_id and a.owner_email = subject_email)
);

create table if not exists public.professional_references (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references public.reference_requests(id) on delete cascade,
  subject_email text not null references public.accounts(email) on delete cascade,
  referee_email text not null references public.accounts(email) on delete cascade,
  referee_name text not null check (length(referee_name) between 1 and 120),
  relationship text not null,
  category text not null,
  template text not null check (length(template) <= 80),
  evidence_activity_id uuid not null references public.activities(id) on delete cascade,
  evidence_title text not null default '',
  narrative text not null check (length(narrative) between 40 and 4000),
  overall text check (overall is null or overall in ('excellent', 'very_good', 'good', 'satisfactory', 'developing')),
  would_recommend boolean,
  referee_identity_verified boolean not null,
  visibility text not null default 'private' check (visibility in ('private', 'public')),
  status text not null default 'completed' check (status in ('completed', 'withdrawn')),
  issued_at timestamptz not null default now()
);
alter table public.professional_references enable row level security;
drop policy if exists professional_references_select on public.professional_references;
create policy professional_references_select on public.professional_references for select using (
  subject_email = public.current_account_email()
  or referee_email = public.current_account_email()
  or (visibility = 'public' and status = 'completed' and public.can_see_account(subject_email))
);

-- Ratings live apart from the letter so a public reference can never leak them through the API.
create table if not exists public.reference_evaluations (
  reference_id uuid primary key references public.professional_references(id) on delete cascade,
  subject_email text not null,
  referee_email text not null,
  ratings jsonb not null default '{}'::jsonb
);
alter table public.reference_evaluations enable row level security;
drop policy if exists reference_evaluations_select on public.reference_evaluations;
create policy reference_evaluations_select on public.reference_evaluations for select
  using (subject_email = public.current_account_email() or referee_email = public.current_account_email());

create or replace function public.respond_reference_request(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_status not in ('accepted', 'declined') then raise exception 'Invalid response.'; end if;
  if p_status = 'accepted' and not exists (
    select 1 from public.verification_requests v
    where v.owner_email = public.current_account_email() and v.module_key = 'identity' and v.status = 'verified'
  ) then
    raise exception 'Verify your own identity before writing a reference.' using errcode = 'P0001';
  end if;
  update public.reference_requests set status = p_status, responded_at = now()
    where id = p_id and referee_email = public.current_account_email() and status = 'requested';
  if not found then raise exception 'Request not found.' using errcode = '42501'; end if;
end $$;

create or replace function public.withdraw_reference_request(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.reference_requests set status = 'withdrawn', responded_at = now()
    where id = p_id and subject_email = public.current_account_email() and status in ('requested', 'accepted');
  if not found then raise exception 'Request not found.' using errcode = '42501'; end if;
end $$;

create or replace function public.submit_reference(
  p_request_id uuid, p_template text, p_ratings jsonb, p_narrative text, p_overall text, p_would_recommend boolean, p_referee_name text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare r public.reference_requests; new_id uuid;
begin
  select * into r from public.reference_requests
    where id = p_request_id and referee_email = public.current_account_email() and status = 'accepted';
  if not found then raise exception 'Request not found.' using errcode = '42501'; end if;
  if not exists (
    select 1 from public.verification_requests v
    where v.owner_email = r.referee_email and v.module_key = 'identity' and v.status = 'verified'
  ) then raise exception 'Verify your own identity before writing a reference.' using errcode = 'P0001'; end if;
  insert into public.professional_references
    (request_id, subject_email, referee_email, referee_name, relationship, category, template, evidence_activity_id, evidence_title,
     narrative, overall, would_recommend, referee_identity_verified)
  values
    (r.id, r.subject_email, r.referee_email, left(p_referee_name, 120), r.relationship, r.category, left(p_template, 80), r.evidence_activity_id, r.evidence_title,
     p_narrative, p_overall, p_would_recommend, true)
  returning id into new_id;
  insert into public.reference_evaluations (reference_id, subject_email, referee_email, ratings)
    values (new_id, r.subject_email, r.referee_email, coalesce(p_ratings, '{}'::jsonb));
  update public.reference_requests set status = 'completed', responded_at = now() where id = r.id;
  return new_id;
end $$;

create or replace function public.set_reference_visibility(p_id uuid, p_visibility text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_visibility not in ('private', 'public') then raise exception 'Invalid visibility.'; end if;
  update public.professional_references set visibility = p_visibility
    where id = p_id and subject_email = public.current_account_email() and status = 'completed';
  if not found then raise exception 'Reference not found.' using errcode = '42501'; end if;
end $$;

create or replace function public.withdraw_reference(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.professional_references set status = 'withdrawn', visibility = 'private'
    where id = p_id and referee_email = public.current_account_email() and status = 'completed';
  if not found then raise exception 'Reference not found.' using errcode = '42501'; end if;
end $$;

revoke all on function public.respond_reference_request(uuid, text) from public;
revoke all on function public.withdraw_reference_request(uuid) from public;
revoke all on function public.submit_reference(uuid, text, jsonb, text, text, boolean, text) from public;
revoke all on function public.set_reference_visibility(uuid, text) from public;
revoke all on function public.withdraw_reference(uuid) from public;
grant execute on function public.respond_reference_request(uuid, text) to authenticated;
grant execute on function public.withdraw_reference_request(uuid) to authenticated;
grant execute on function public.submit_reference(uuid, text, jsonb, text, text, boolean, text) to authenticated;
grant execute on function public.set_reference_visibility(uuid, text) to authenticated;
grant execute on function public.withdraw_reference(uuid) to authenticated;

insert into public.notification_event_types (event_type, category, mandatory, self_allowed, group_window, template) values
  ('reference_requested', 'professional', false, false, null, '{actor} asked you for a professional reference on "{title}".'),
  ('reference_response',  'professional', false, false, null, '{actor} {detail} your reference request.'),
  ('reference_received',  'professional', false, false, null, '{actor} wrote you a professional reference.')
on conflict (event_type) do nothing;

do $$
declare t text;
begin
  foreach t in array array['reference_requests', 'professional_references', 'reference_evaluations'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
