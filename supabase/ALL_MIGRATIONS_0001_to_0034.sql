-- ALL_MIGRATIONS_0001_to_0034.sql
-- Every migration, in order, as one script. Safe to run on an empty database AND on one that already has some or all of them:
-- every statement is written to be re-runnable. Paste the whole file into Supabase > SQL Editor > New query, then Run.

-- ==================================================================
-- 0001_init.sql
-- ==================================================================
-- PROFILE backend — Phase A foundation schema.
-- Mirrors the existing client-side TypeScript shapes in src/app/*.ts as
-- closely as possible (Account/OrganisationAccount in accountTypes.ts,
-- ActivityRecord in activityStore.ts, ConnectionRecord in connectionStore.ts,
-- FollowRecord in followStore.ts, CommentRecord in commentStore.ts,
-- MessageRecord/ConversationSummary in messageStore.ts, NotificationRecord
-- in notificationStore.ts) rather than the Master Prompt's more elaborate
-- prose schema, per this project's own "extend in place" rule — the goal is
-- the existing ~40 store modules can be repointed at these tables with their
-- exported function signatures unchanged, not a rename sweep across 100+
-- screens. Reactions are modelled as one generic table (target_type/
-- target_id) reused by activities and comments, per the pipeline-repair
-- brief's R7.2, even though comment-reaction UI wiring is a later phase.

-- ============================================================
-- 1. accounts — one row per auth.users row, discriminated by account_type
-- ============================================================
create table if not exists public.accounts (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  account_type text not null check (account_type in ('individual', 'organisation')),
  legal_name text not null,
  username text unique,
  country text not null,

  -- individual-only fields (accountTypes.ts IndividualAccount)
  pathway text check (pathway in ('professional', 'competence', 'hybrid')),
  career_stage text,
  preferred_display_name text,
  headline text,
  city text,
  state_or_region text,
  linked_in_url text,
  external_website_url text,
  phone text,

  -- organisation-only fields (accountTypes.ts OrganisationAccount)
  org_type text,
  official_email text,
  registry_level text check (registry_level in ('verified', 'recognized', 'user_submitted', 'rejected')),
  org_role text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists accounts_username_idx on public.accounts (lower(username));
create index if not exists accounts_email_idx on public.accounts (lower(email));

-- Real search needs typo-tolerant, case/diacritic-insensitive name matching
-- (Pipeline brief R4.4) — pg_trgm gives that without a separate search
-- service, which is enough for Phase A's "search works cross-device" goal.
create extension if not exists pg_trgm;
create index if not exists accounts_legal_name_trgm_idx on public.accounts using gin (legal_name gin_trgm_ops);

-- ============================================================
-- 2. activities — mirrors ActivityRecord in activityStore.ts exactly
-- ============================================================
create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  owner_email text not null references public.accounts(email) on delete cascade,
  type text not null,
  title text not null,
  description text not null default '',
  role text,
  organisation text,
  location text,
  skills text[] not null default '{}',
  tools text[] not null default '{}',
  collaborators text[] not null default '{}',
  cv_portfolio_include boolean not null default true,
  visibility text not null default 'public' check (visibility in ('public', 'connections_only', 'private')),
  created_at timestamptz not null default now()
);

create index if not exists activities_owner_idx on public.activities (owner_email);
create index if not exists activities_visibility_idx on public.activities (visibility);
create index if not exists activities_title_trgm_idx on public.activities using gin (title gin_trgm_ops);

-- ============================================================
-- 3. connections — mirrors ConnectionRecord in connectionStore.ts
-- ============================================================
create table if not exists public.connections (
  id uuid primary key default gen_random_uuid(),
  requester_email text not null references public.accounts(email) on delete cascade,
  recipient_email text not null references public.accounts(email) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  requested_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (requester_email, recipient_email)
);

create index if not exists connections_recipient_idx on public.connections (recipient_email);

-- ============================================================
-- 4. follows — mirrors FollowRecord in followStore.ts
-- ============================================================
create table if not exists public.follows (
  follower_email text not null references public.accounts(email) on delete cascade,
  org_email text not null references public.accounts(email) on delete cascade,
  followed_at timestamptz not null default now(),
  primary key (follower_email, org_email)
);

-- ============================================================
-- 5. comments — mirrors CommentRecord in commentStore.ts
-- ============================================================
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities(id) on delete cascade,
  author_email text not null references public.accounts(email) on delete cascade,
  text text not null,
  created_at timestamptz not null default now()
);

create index if not exists comments_activity_idx on public.comments (activity_id);

-- ============================================================
-- 6. reactions — generic target_type/target_id, reused by activities +
--    comments (pipeline-repair brief R7.2's "same reaction service" rule)
-- ============================================================
create table if not exists public.reactions (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('activity', 'comment')),
  target_id uuid not null,
  user_email text not null references public.accounts(email) on delete cascade,
  reaction_type text not null check (reaction_type in ('appreciate', 'respect', 'insightful', 'support', 'skilled', 'well_explained')),
  created_at timestamptz not null default now(),
  unique (target_type, target_id, user_email)
);

create index if not exists reactions_target_idx on public.reactions (target_type, target_id);

-- ============================================================
-- 7. conversations + participants + messages — mirrors messageStore.ts's
--    conversationIdFor() canonical-id scheme (sorted emails joined by '::')
-- ============================================================
create table if not exists public.conversations (
  id text primary key,
  conversation_type text not null default 'Collaboration' check (
    conversation_type in ('Hiring', 'Collaboration', 'Verification', 'Partnership', 'Consulting', 'Marketplace')
  ),
  created_at timestamptz not null default now()
);

create table if not exists public.conversation_participants (
  conversation_id text not null references public.conversations(id) on delete cascade,
  participant_email text not null references public.accounts(email) on delete cascade,
  primary key (conversation_id, participant_email)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id text not null references public.conversations(id) on delete cascade,
  sender_email text not null references public.accounts(email) on delete cascade,
  text text not null,
  sent_at timestamptz not null default now()
);

create index if not exists messages_conversation_idx on public.messages (conversation_id, sent_at);

-- ============================================================
-- 8. notifications — mirrors NotificationRecord in notificationStore.ts
-- ============================================================
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_email text not null references public.accounts(email) on delete cascade,
  category text not null check (category in ('verification', 'messages', 'opportunities', 'community', 'security', 'marketing')),
  text text not null,
  deep_link text not null,
  created_at timestamptz not null default now(),
  read boolean not null default false
);

create index if not exists notifications_recipient_idx on public.notifications (recipient_email, created_at desc);

-- ============================================================
-- Helper function — one place to resolve "who is calling", explicit
-- search_path per Master Prompt §37.4 ("every SQL function must set
-- explicit search_path").
-- ============================================================
create or replace function public.current_account_email()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select email from public.accounts where id = auth.uid()
$$;

-- ============================================================
-- Row Level Security — every table gets RLS enabled AND an explicit policy.
-- §37.5's own hard rule: "no table may ship with an unrestricted policy...
-- no policy defined is a security defect." This is the canView predicate
-- (§4.3 visibility + connection status) enforced in Postgres itself, not
-- just in application code.
-- ============================================================
alter table public.accounts enable row level security;
alter table public.activities enable row level security;
alter table public.connections enable row level security;
alter table public.follows enable row level security;
alter table public.comments enable row level security;
alter table public.reactions enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;

-- accounts: the directory is the whole point of fixing S1/S2 — public read
-- (including signed-out visitors, matching the brief's own share-link
-- requirement), write restricted to the row's own owner.
drop policy if exists accounts_select_all on public.accounts;
create policy accounts_select_all on public.accounts for select using (true);
drop policy if exists accounts_insert_self on public.accounts;
create policy accounts_insert_self on public.accounts for insert with check (auth.uid() = id);
drop policy if exists accounts_update_self on public.accounts;
create policy accounts_update_self on public.accounts for update using (auth.uid() = id);

-- activities: public / owner / accepted-connection, never anything else.
drop policy if exists activities_select on public.activities;
create policy activities_select on public.activities for select using (
  visibility = 'public'
  or owner_email = public.current_account_email()
  or (
    visibility = 'connections_only'
    and exists (
      select 1 from public.connections c
      where c.status = 'accepted'
        and (
          (c.requester_email = activities.owner_email and c.recipient_email = public.current_account_email())
          or (c.recipient_email = activities.owner_email and c.requester_email = public.current_account_email())
        )
    )
  )
);
drop policy if exists activities_insert_self on public.activities;
create policy activities_insert_self on public.activities for insert with check (owner_email = public.current_account_email());
drop policy if exists activities_update_self on public.activities;
create policy activities_update_self on public.activities for update using (owner_email = public.current_account_email());
drop policy if exists activities_delete_self on public.activities;
create policy activities_delete_self on public.activities for delete using (owner_email = public.current_account_email());

-- connections: only the two participants ever see or act on a request.
drop policy if exists connections_select_participant on public.connections;
create policy connections_select_participant on public.connections for select using (
  requester_email = public.current_account_email() or recipient_email = public.current_account_email()
);
drop policy if exists connections_insert_self on public.connections;
create policy connections_insert_self on public.connections for insert with check (requester_email = public.current_account_email());
drop policy if exists connections_update_participant on public.connections;
create policy connections_update_participant on public.connections for update using (
  requester_email = public.current_account_email() or recipient_email = public.current_account_email()
);

-- follows: follower counts are shown publicly on org profiles (§24.2), so
-- read is public; only the follower can create/remove their own follow.
drop policy if exists follows_select_all on public.follows;
create policy follows_select_all on public.follows for select using (true);
drop policy if exists follows_insert_self on public.follows;
create policy follows_insert_self on public.follows for insert with check (follower_email = public.current_account_email());
drop policy if exists follows_delete_self on public.follows;
create policy follows_delete_self on public.follows for delete using (follower_email = public.current_account_email());

-- comments: visible exactly where the parent activity is visible (same
-- canView predicate, joined through).
drop policy if exists comments_select_via_activity on public.comments;
create policy comments_select_via_activity on public.comments for select using (
  exists (
    select 1 from public.activities a
    where a.id = comments.activity_id
      and (
        a.visibility = 'public'
        or a.owner_email = public.current_account_email()
        or (
          a.visibility = 'connections_only'
          and exists (
            select 1 from public.connections c
            where c.status = 'accepted'
              and (
                (c.requester_email = a.owner_email and c.recipient_email = public.current_account_email())
                or (c.recipient_email = a.owner_email and c.requester_email = public.current_account_email())
              )
          )
        )
      )
  )
);
drop policy if exists comments_insert_self on public.comments;
create policy comments_insert_self on public.comments for insert with check (author_email = public.current_account_email());
drop policy if exists comments_delete_self on public.comments;
create policy comments_delete_self on public.comments for delete using (author_email = public.current_account_email());

-- reactions: raw rows (which reveal WHO reacted) are readable only by the
-- reactor themselves — totals are exposed instead via the public
-- reaction_counts view below, per Constraint 1's "individual choices not
-- public" rule and the brief's own R7.1 REACTION_RULES.
drop policy if exists reactions_select_self on public.reactions;
create policy reactions_select_self on public.reactions for select using (user_email = public.current_account_email());
drop policy if exists reactions_upsert_self on public.reactions;
create policy reactions_upsert_self on public.reactions for insert with check (user_email = public.current_account_email());
drop policy if exists reactions_update_self on public.reactions;
create policy reactions_update_self on public.reactions for update using (user_email = public.current_account_email());
drop policy if exists reactions_delete_self on public.reactions;
create policy reactions_delete_self on public.reactions for delete using (user_email = public.current_account_email());

-- conversations/messages: participants only, ever.
drop policy if exists conversations_select_participant on public.conversations;
create policy conversations_select_participant on public.conversations for select using (
  exists (
    select 1 from public.conversation_participants cp
    where cp.conversation_id = conversations.id and cp.participant_email = public.current_account_email()
  )
);
drop policy if exists conversations_insert_participant on public.conversations;
create policy conversations_insert_participant on public.conversations for insert with check (true);

drop policy if exists conversation_participants_select on public.conversation_participants;
create policy conversation_participants_select on public.conversation_participants for select using (
  participant_email = public.current_account_email()
);
drop policy if exists conversation_participants_insert on public.conversation_participants;
create policy conversation_participants_insert on public.conversation_participants for insert with check (
  participant_email = public.current_account_email()
);

drop policy if exists messages_select_participant on public.messages;
create policy messages_select_participant on public.messages for select using (
  exists (
    select 1 from public.conversation_participants cp
    where cp.conversation_id = messages.conversation_id and cp.participant_email = public.current_account_email()
  )
);
drop policy if exists messages_insert_participant on public.messages;
create policy messages_insert_participant on public.messages for insert with check (
  sender_email = public.current_account_email()
  and exists (
    select 1 from public.conversation_participants cp
    where cp.conversation_id = messages.conversation_id and cp.participant_email = public.current_account_email()
  )
);

-- notifications: any authenticated user may create one addressed to someone
-- else (that's how a comment/follow/etc. notifies its target), but only the
-- recipient can ever read or mark their own as read.
drop policy if exists notifications_select_recipient on public.notifications;
create policy notifications_select_recipient on public.notifications for select using (
  recipient_email = public.current_account_email()
);
drop policy if exists notifications_insert_any_authenticated on public.notifications;
create policy notifications_insert_any_authenticated on public.notifications for insert with check (auth.role() = 'authenticated');
drop policy if exists notifications_update_recipient on public.notifications;
create policy notifications_update_recipient on public.notifications for update using (
  recipient_email = public.current_account_email()
);

-- Public, anonymised reaction totals — never exposes who reacted, only
-- counts per target, matching Constraint 1's "totals public, individual
-- choices private, never a ranking input" rule. Deliberately NOT
-- security_invoker: this must aggregate every user's reactions regardless
-- of who's asking, which is exactly the one place running as the view's
-- definer (bypassing each caller's own row-level restriction on the base
-- table) is correct rather than a bug — the view itself only ever exposes
-- a count, never the underlying user_email column.
create or replace view public.reaction_counts as
select target_type, target_id, reaction_type, count(*) as total
from public.reactions
group by target_type, target_id, reaction_type;

grant select on public.reaction_counts to anon, authenticated;


-- ==================================================================
-- 0002_realtime_accounts.sql
-- ==================================================================
-- Pipeline repair Phase A — the `accounts` cache in demoAccountStore.ts is
-- kept live across devices via a Realtime subscription (postgres_changes),
-- which requires the table to be in the `supabase_realtime` publication.
-- Wrapped in a DO block so re-running this migration (e.g. pasted into the
-- SQL editor a second time, or after it was already applied via the
-- Management API) is a no-op instead of erroring with 42710 duplicate_object.
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.accounts;
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;


-- ==================================================================
-- 0003_jobs_applications.sql
-- ==================================================================
-- Pipeline repair Phase A continued — real backend for Opportunity Hub /
-- Recruiter Workflow / Apply With PROFILE, mirroring jobStore.ts's
-- JobListing and applicationStore.ts's Application shapes exactly, same
-- migration strategy as 0001 (preserve every store function's name/shape,
-- reimplement the body against these tables).

create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  org_email text not null references public.accounts(email) on delete cascade,
  title text not null,
  work_type text not null check (work_type in ('remote', 'hybrid', 'on_site')),
  location text not null default '',
  description text not null default '',
  required_skills text[] not null default '{}',
  salary_range text,
  closing_date date,
  -- §9 free-tier hire cap (FREE_TIER_MAX_HIRES = 5 in jobStore.ts) — stored
  -- per-listing rather than hardcoded so a future paid tier can override it
  -- without a schema change.
  max_hires integer not null default 5,
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now()
);

create index if not exists jobs_org_idx on public.jobs (org_email);
create index if not exists jobs_status_idx on public.jobs (status);
create extension if not exists pg_trgm;
create index if not exists jobs_title_trgm_idx on public.jobs using gin (title gin_trgm_ops);

alter table public.jobs enable row level security;

-- Job listings are the public "storefront" of Opportunity Hub — anyone
-- (including anon, matching §17 Discover/Search) can browse open jobs.
drop policy if exists jobs_select_public on public.jobs;
create policy jobs_select_public on public.jobs for select using (true);
drop policy if exists jobs_insert_org on public.jobs;
create policy jobs_insert_org on public.jobs for insert with check (org_email = current_account_email());
drop policy if exists jobs_update_org on public.jobs;
create policy jobs_update_org on public.jobs for update using (org_email = current_account_email());

create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  applicant_email text not null references public.accounts(email) on delete cascade,
  org_email text not null references public.accounts(email) on delete cascade,
  cover_letter text not null default '',
  status text not null default 'submitted' check (
    status in ('submitted', 'received', 'under_review', 'shortlisted', 'interview', 'offer', 'rejected', 'withdrawn')
  ),
  -- Design handoff gap audit — Recruiter Workflow's Interview-stage cards
  -- show a scheduled slot as a pill (applicationStore.ts's interviewSlot).
  interview_slot text,
  submitted_at timestamptz not null default now(),
  -- §6.1 "one application per job per applicant" — a real DB constraint,
  -- not just an app-layer check, so it holds even across devices.
  unique (job_id, applicant_email)
);

create index if not exists applications_applicant_idx on public.applications (applicant_email);
create index if not exists applications_org_idx on public.applications (org_email);
create index if not exists applications_job_idx on public.applications (job_id);

alter table public.applications enable row level security;

-- Visible to the applicant themselves and the hiring org — never a third
-- party, and never every applicant to every other applicant.
drop policy if exists applications_select_applicant_or_org on public.applications;
create policy applications_select_applicant_or_org on public.applications for select
  using (applicant_email = current_account_email() or org_email = current_account_email());
drop policy if exists applications_insert_applicant on public.applications;
create policy applications_insert_applicant on public.applications for insert
  with check (applicant_email = current_account_email());
-- The org drives the hiring pipeline (status/interview_slot); the applicant
-- can only ever change their own row to 'withdrawn' (enforced by the app
-- layer's withdrawApplication, which always sets status='withdrawn' —
-- RLS itself can't distinguish "which column changed" without a trigger,
-- and a self-withdraw is low-risk enough not to need one yet).
drop policy if exists applications_update_applicant_or_org on public.applications;
create policy applications_update_applicant_or_org on public.applications for update
  using (applicant_email = current_account_email() or org_email = current_account_email());

-- Realtime — every table a screen needs to update live without a manual
-- refresh (feed, chat, recruiter pipeline, notification badge). Each ADD is
-- wrapped so re-running this migration is a no-op instead of erroring with
-- 42710 duplicate_object (see 0002's fix for the same issue).
do $$
declare
  t text;
begin
  foreach t in array array['activities', 'comments', 'reactions', 'conversations', 'conversation_participants', 'messages', 'notifications', 'jobs', 'applications', 'connections', 'follows']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then
      null;
    end;
  end loop;
end $$;


-- ==================================================================
-- 0004_connections_delete_policy.sql
-- ==================================================================
-- Pipeline repair Phase A continued — connectionStore.ts's removeConnection
-- (used by ConnectionsPage.tsx to disconnect) had no matching DELETE policy
-- in 0001, so every real disconnect attempt was silently a no-op (RLS
-- filters deletes to 0 affected rows rather than erroring). Participant-only,
-- same shape as connections_update_participant.
do $$
begin
  create policy connections_delete_participant on public.connections for delete
    using (requester_email = current_account_email() or recipient_email = current_account_email());
exception when duplicate_object then
  null;
end $$;


-- ==================================================================
-- 0005_platform_admins.sql
-- ==================================================================
-- Real Admin Centre backend — replaces the dev-only, client-side-only
-- `staffRole` self-assignment hole (AccountSwitcher.tsx, now gated behind
-- import.meta.env.DEV) with a genuine, server-verified platform-admin
-- identity, separate from the consumer `accounts` table: PROFILE staff
-- aren't content-posting individual/organisation accounts, matching the
-- WordPress wp-admin vs. public-site-user split.
--
-- §37.6 PlatformRole, verbatim (super_administrator, admin, moderator,
-- customer_support, compliance_officer) plus verification_officer (named
-- in §42.2's org-role set and reused here for PROFILE's own verification
-- queue staff, since the Master Prompt doesn't give platform staff a
-- distinct verification role of their own).
create table if not exists public.platform_admins (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  display_name text,
  role text not null check (role in ('super_administrator', 'admin', 'moderator', 'customer_support', 'compliance_officer', 'verification_officer')),
  status text not null default 'active' check (status in ('active', 'revoked')),
  created_at timestamptz not null default now(),
  created_by text
);

-- security definer so it can be called from a policy's USING/CHECK clause
-- without that clause itself needing select rights on platform_admins —
-- same pattern as current_account_email() in 0001_init.sql.
create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.platform_admins
    where id = auth.uid() and role = 'super_administrator' and status = 'active'
  )
$$;

alter table public.platform_admins enable row level security;

-- Anyone can read their own row — this is how a signed-in user finds out
-- they ARE (or are not) a platform admin at all.
drop policy if exists platform_admins_select_self on public.platform_admins;
create policy platform_admins_select_self on public.platform_admins
  for select using (id = auth.uid());

-- Only a super_administrator can see/manage the full roster (the Users &
-- Roles screen). The very first row (the seeded master admin) is inserted
-- via the service_role key directly, which bypasses RLS entirely — there is
-- no other way to satisfy is_super_admin() before any row exists.
drop policy if exists platform_admins_select_super on public.platform_admins;
create policy platform_admins_select_super on public.platform_admins
  for select using (is_super_admin());
drop policy if exists platform_admins_insert_super on public.platform_admins;
create policy platform_admins_insert_super on public.platform_admins
  for insert with check (is_super_admin());
drop policy if exists platform_admins_update_super on public.platform_admins;
create policy platform_admins_update_super on public.platform_admins
  for update using (is_super_admin());
drop policy if exists platform_admins_delete_super on public.platform_admins;
create policy platform_admins_delete_super on public.platform_admins
  for delete using (is_super_admin());


-- ==================================================================
-- 0006_media_assets.sql
-- ==================================================================
-- Real activity media-upload pipeline (§11.4 COMPOSER_UPLOAD_SPEC, §37.21
-- file-upload security, §50.10.5 processing pipeline). Polymorphic
-- target_type/target_id, same pattern as `reactions`/`comments` — 'activity'
-- for the Composer today, 'credential' reserved for TrustPassport's identity-
-- document upload (wired in the same pass, closing its existing "PDF storage
-- needs a real file backend" gap).
--
-- Honest scope note: §37.21/§50.10.5 specify resumable uploads up to 20GB,
-- server-side virus scanning, and automatic thumbnail/preview generation.
-- This is a direct (non-resumable) Supabase Storage upload with a practical
-- client-side size cap, no virus scanning, no server-side thumbnailing —
-- flagged here and in the client code, not silently narrowed.
create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  owner_email text not null references public.accounts(email) on delete cascade,
  target_type text not null check (target_type in ('activity', 'credential')),
  target_id text not null,
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null,
  file_category text not null check (file_category in ('image', 'video', 'audio', 'pdf', 'docx', 'pptx', 'xlsx', 'epub', 'other')),
  size_bytes bigint not null,
  -- §11.4/§50.10.8's Copyright ID — the Master Prompt itself is inconsistent
  -- on exact digit count (#PRF-YYYY-XXXX vs -XXXXXX elsewhere); picked 6
  -- alphanumeric characters here and documented the choice rather than
  -- silently picking one with no record of the discrepancy.
  copyright_id text not null unique,
  content_hash text not null,
  created_at timestamptz not null default now()
);

create index if not exists media_assets_target_idx on public.media_assets (target_type, target_id);
create index if not exists media_assets_owner_idx on public.media_assets (owner_email);
create index if not exists media_assets_content_hash_idx on public.media_assets (content_hash);

alter table public.media_assets enable row level security;

-- Visible to whoever can see the parent entity — mirrors activities' own
-- visibility rule exactly (same EXISTS shape as comments_select_via_activity
-- in 0001_init.sql). 'credential' rows are owner-only (identity documents
-- are never public).
drop policy if exists media_assets_select_via_target on public.media_assets;
create policy media_assets_select_via_target on public.media_assets for select
  using (
    (target_type = 'activity' and exists (
      select 1 from public.activities a
      where a.id::text = media_assets.target_id
        and (
          a.visibility = 'public'
          or a.owner_email = current_account_email()
          or (a.visibility = 'connections_only' and exists (
            select 1 from public.connections c
            where c.status = 'accepted'
              and ((c.requester_email = a.owner_email and c.recipient_email = current_account_email())
                or (c.recipient_email = a.owner_email and c.requester_email = current_account_email()))
          ))
        )
    ))
    or (target_type = 'credential' and owner_email = current_account_email())
  );

drop policy if exists media_assets_insert_self on public.media_assets;
create policy media_assets_insert_self on public.media_assets for insert
  with check (owner_email = current_account_email());
drop policy if exists media_assets_delete_self on public.media_assets;
create policy media_assets_delete_self on public.media_assets for delete
  using (owner_email = current_account_email());

do $$
begin
  alter publication supabase_realtime add table public.media_assets;
exception when duplicate_object then
  null;
end $$;

-- Storage bucket — private (public = false): every read goes through a
-- signed, time-limited URL (§37.21's own requirement for private files),
-- which Supabase only issues if the requester's RLS check below passes.
insert into storage.buckets (id, name, public, file_size_limit)
values ('activity-media', 'activity-media', false, 52428800) -- 50MB practical cap, see note above re: the spec's 20GB/resumable requirement
on conflict (id) do nothing;

-- Path convention: `{owner_email}/{media_asset_id}/{filename}` — the first
-- path segment is the uploader's own email, which is what makes the upload
-- policy a simple prefix check.
do $$
begin
  create policy activity_media_insert_own_prefix on storage.objects for insert
    with check (bucket_id = 'activity-media' and (storage.foldername(name))[1] = current_account_email());
exception when duplicate_object then null;
end $$;

do $$
begin
  create policy activity_media_delete_own_prefix on storage.objects for delete
    using (bucket_id = 'activity-media' and (storage.foldername(name))[1] = current_account_email());
exception when duplicate_object then null;
end $$;

-- Read (and createSignedUrl, which itself requires a passing SELECT policy)
-- mirrors media_assets' own visibility rule by joining back to it via path.
do $$
begin
  create policy activity_media_select_via_asset on storage.objects for select
    using (
      bucket_id = 'activity-media' and exists (
        select 1 from public.media_assets ma
        where ma.storage_path = storage.objects.name
      )
    );
exception when duplicate_object then null;
end $$;


-- ==================================================================
-- 0007_realtime_chat.sql
-- ==================================================================
-- Phase 1 — real-time chat: atomic conversation start, blocks, reactions,
-- attachments, read state, soft delete, authorised realtime channels.
--
-- SECURITY FIX folded in: 0001 let any signed-in user insert THEMSELVES into
-- any conversation (conversation ids are sorted emails, so guessable) and
-- then read its messages. Membership now changes only through SECURITY
-- DEFINER functions below; the open insert policies are dropped.

-- ---------------------------------------------------------------- blocks
create table if not exists public.user_blocks (
  blocker_email text not null references public.accounts(email) on delete cascade,
  blocked_email text not null references public.accounts(email) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_email, blocked_email),
  check (blocker_email <> blocked_email)
);
alter table public.user_blocks enable row level security;
drop policy if exists user_blocks_select_self on public.user_blocks;
create policy user_blocks_select_self on public.user_blocks for select using (blocker_email = public.current_account_email());
drop policy if exists user_blocks_insert_self on public.user_blocks;
create policy user_blocks_insert_self on public.user_blocks for insert with check (blocker_email = public.current_account_email());
drop policy if exists user_blocks_delete_self on public.user_blocks;
create policy user_blocks_delete_self on public.user_blocks for delete using (blocker_email = public.current_account_email());

-- Either direction. SECURITY DEFINER so a blocked user can be refused
-- without ever being able to read who blocked them.
create or replace function public.is_blocked_pair(a text, b text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_blocks
    where (blocker_email = lower(a) and blocked_email = lower(b))
       or (blocker_email = lower(b) and blocked_email = lower(a))
  )
$$;

-- --------------------------------------------------- membership helpers
create or replace function public.is_conversation_member(conv text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.conversation_participants cp
    where cp.conversation_id = conv and cp.participant_email = public.current_account_email()
  )
$$;

create or replace function public.conversation_has_block(conv text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.conversation_participants cp
    where cp.conversation_id = conv
      and cp.participant_email <> public.current_account_email()
      and public.is_blocked_pair(public.current_account_email(), cp.participant_email)
  )
$$;

-- ------------------------------------------------- atomic conversation start
create or replace function public.start_conversation(other_email text)
returns text language plpgsql security definer set search_path = public as $$
declare
  me text := public.current_account_email();
  other text := lower(other_email);
  conv text;
begin
  if me is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if other = me then raise exception 'cannot start a conversation with yourself'; end if;
  if not exists (select 1 from public.accounts where email = other) then
    raise exception 'recipient not found';
  end if;
  if public.is_blocked_pair(me, other) then
    raise exception 'conversation unavailable' using errcode = '42501';
  end if;
  conv := case when me < other then me || '::' || other else other || '::' || me end;
  insert into public.conversations (id) values (conv) on conflict (id) do nothing;
  insert into public.conversation_participants (conversation_id, participant_email)
    values (conv, me), (conv, other) on conflict do nothing;
  return conv;
end $$;
revoke all on function public.start_conversation(text) from public;
grant execute on function public.start_conversation(text) to authenticated;

-- Backfill: every pre-existing 1:1 conversation gets both participants, so
-- recipients who never opened a thread now receive it.
insert into public.conversation_participants (conversation_id, participant_email)
select c.id, e.email
from public.conversations c
cross join lateral unnest(string_to_array(c.id, '::')) as e(email)
where c.id like '%::%' and exists (select 1 from public.accounts a where a.email = e.email)
on conflict do nothing;

-- Close the membership hole: no direct client inserts.
drop policy if exists conversations_insert_participant on public.conversations;
drop policy if exists conversation_participants_insert on public.conversation_participants;

-- ---------------------------------------------- participants: read state
alter table public.conversation_participants
  add column if not exists last_read_at timestamptz not null default now(),
  add column if not exists muted boolean not null default false,
  add column if not exists archived boolean not null default false;

-- Members can see each other's rows (needed for read receipts).
drop policy if exists conversation_participants_select on public.conversation_participants;
create policy conversation_participants_select on public.conversation_participants for select using (
  public.is_conversation_member(conversation_id)
);
drop policy if exists conversation_participants_update_self on public.conversation_participants;
create policy conversation_participants_update_self on public.conversation_participants for update
  using (participant_email = public.current_account_email())
  with check (participant_email = public.current_account_email());

-- ------------------------------------------------------- messages upgrades
alter table public.messages
  add column if not exists client_id uuid,
  add column if not exists reply_to uuid references public.messages(id) on delete set null,
  add column if not exists deleted_at timestamptz,
  add column if not exists kind text not null default 'text' check (kind in ('text', 'attachment', 'shared_item'));

-- Idempotent sends: a retried send with the same client_id is a no-op.
create unique index if not exists messages_client_id_uniq on public.messages (conversation_id, client_id) where client_id is not null;
create index if not exists messages_conversation_recent_idx on public.messages (conversation_id, sent_at desc);

-- Only soft-delete is mutable on a message; the sender cannot rewrite history.
create or replace function public.messages_guard_update() returns trigger language plpgsql as $$
begin
  if new.id is distinct from old.id or new.conversation_id is distinct from old.conversation_id
     or new.sender_email is distinct from old.sender_email or new.text is distinct from old.text
     or new.sent_at is distinct from old.sent_at or new.client_id is distinct from old.client_id
     or new.reply_to is distinct from old.reply_to or new.kind is distinct from old.kind then
    raise exception 'messages are immutable except deleted_at';
  end if;
  return new;
end $$;
drop trigger if exists messages_guard_update on public.messages;
create trigger messages_guard_update before update on public.messages for each row execute function public.messages_guard_update();

drop policy if exists messages_update_own_delete on public.messages;
create policy messages_update_own_delete on public.messages for update
  using (sender_email = public.current_account_email())
  with check (sender_email = public.current_account_email());

-- Replace insert policy: must be a member AND no block with any other member.
drop policy if exists messages_insert_participant on public.messages;
create policy messages_insert_participant on public.messages for insert with check (
  sender_email = public.current_account_email()
  and public.is_conversation_member(conversation_id)
  and not public.conversation_has_block(conversation_id)
);

-- --------------------------------------------------- message reactions
create table if not exists public.message_reactions (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_email text not null references public.accounts(email) on delete cascade,
  type text not null check (type in ('appreciate', 'respect', 'insightful', 'support', 'skilled', 'well_explained')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_email)
);
create index if not exists message_reactions_message_idx on public.message_reactions (message_id);
alter table public.message_reactions enable row level security;

create or replace function public.can_see_message(mid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.messages m
    where m.id = mid and public.is_conversation_member(m.conversation_id)
  )
$$;

drop policy if exists message_reactions_select on public.message_reactions;
create policy message_reactions_select on public.message_reactions for select using (public.can_see_message(message_id));
drop policy if exists message_reactions_insert on public.message_reactions;
create policy message_reactions_insert on public.message_reactions for insert
  with check (user_email = public.current_account_email() and public.can_see_message(message_id));
drop policy if exists message_reactions_update on public.message_reactions;
create policy message_reactions_update on public.message_reactions for update
  using (user_email = public.current_account_email()) with check (user_email = public.current_account_email());
drop policy if exists message_reactions_delete on public.message_reactions;
create policy message_reactions_delete on public.message_reactions for delete using (user_email = public.current_account_email());

-- ------------------------------------------------------ message attachments
create table if not exists public.message_attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  owner_email text not null references public.accounts(email) on delete cascade,
  storage_path text not null,
  preview_path text,
  thumb_path text,
  file_name text not null,
  mime_type text not null,
  file_category text not null check (file_category in ('image', 'audio', 'pdf', 'zip', 'video', 'docx', 'pptx', 'xlsx', 'epub', 'other')),
  size_bytes bigint not null,
  content_hash text not null,
  width integer,
  height integer,
  duration_seconds numeric,
  created_at timestamptz not null default now()
);
create index if not exists message_attachments_message_idx on public.message_attachments (message_id);
alter table public.message_attachments enable row level security;

drop policy if exists message_attachments_select on public.message_attachments;
create policy message_attachments_select on public.message_attachments for select using (public.can_see_message(message_id));
drop policy if exists message_attachments_insert on public.message_attachments;
create policy message_attachments_insert on public.message_attachments for insert with check (
  owner_email = public.current_account_email()
  and exists (select 1 from public.messages m where m.id = message_id and m.sender_email = public.current_account_email())
);
drop policy if exists message_attachments_delete on public.message_attachments;
create policy message_attachments_delete on public.message_attachments for delete using (owner_email = public.current_account_email());

-- Private bucket; objects readable only by members of the message's conversation
-- (the EXISTS inherits message_attachments' own RLS, same trick as 0006).
insert into storage.buckets (id, name, public, file_size_limit)
values ('message-media', 'message-media', false, 52428800)
on conflict (id) do nothing;

drop policy if exists message_media_insert on storage.objects;
create policy message_media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'message-media' and (storage.foldername(name))[1] = public.current_account_email());
drop policy if exists message_media_delete on storage.objects;
create policy message_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'message-media' and (storage.foldername(name))[1] = public.current_account_email());
drop policy if exists message_media_select on storage.objects;
create policy message_media_select on storage.objects for select to authenticated using (
  bucket_id = 'message-media' and (
    (storage.foldername(name))[1] = public.current_account_email()
    or exists (
      select 1 from public.message_attachments ma
      where name in (ma.storage_path, ma.preview_path, ma.thumb_path)
    )
  )
);

-- ------------------------------------------- authorised realtime channels
-- Typing/presence travel on private channels named `conv:<conversation_id>`;
-- only members of that conversation may join or broadcast on them.
drop policy if exists conv_channel_select on realtime.messages;
create policy conv_channel_select on realtime.messages for select to authenticated
  using (realtime.topic() like 'conv:%' and public.is_conversation_member(substring(realtime.topic() from 6)));
drop policy if exists conv_channel_insert on realtime.messages;
create policy conv_channel_insert on realtime.messages for insert to authenticated
  with check (realtime.topic() like 'conv:%' and public.is_conversation_member(substring(realtime.topic() from 6)));

-- ------------------------------------------------------- realtime publication
do $$
declare t text;
begin
  foreach t in array array['messages', 'conversation_participants', 'message_reactions', 'message_attachments']
  loop
    if not exists (
      select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ------------------------------------------- conversation list in one query
-- security INVOKER: RLS still decides which conversations/messages are visible.
create or replace function public.my_conversations()
returns table (
  conversation_id text,
  other_email text,
  last_message_id uuid,
  last_text text,
  last_sender text,
  last_sent_at timestamptz,
  last_kind text,
  last_deleted boolean,
  unread_count bigint,
  muted boolean,
  archived boolean,
  my_last_read_at timestamptz,
  other_last_read_at timestamptz
)
language sql stable set search_path = public as $$
  with me as (select public.current_account_email() as email)
  select
    c.id,
    o.participant_email,
    lm.id, lm.text, lm.sender_email, lm.sent_at, lm.kind, (lm.deleted_at is not null),
    (select count(*) from public.messages m
       where m.conversation_id = c.id and m.sent_at > cp.last_read_at
         and m.sender_email <> (select email from me) and m.deleted_at is null),
    cp.muted, cp.archived, cp.last_read_at, o.last_read_at
  from public.conversation_participants cp
  join public.conversations c on c.id = cp.conversation_id
  left join public.conversation_participants o
    on o.conversation_id = c.id and o.participant_email <> cp.participant_email
  left join lateral (
    select * from public.messages m where m.conversation_id = c.id order by m.sent_at desc limit 1
  ) lm on true
  where cp.participant_email = (select email from me)
  order by coalesce(lm.sent_at, c.created_at) desc
$$;
grant execute on function public.my_conversations() to authenticated;

-- ---------------------------------------------------- send-rate limiting
-- RLS cannot rate-limit; this trigger caps a sender at 120 messages/minute.
create or replace function public.messages_rate_limit() returns trigger language plpgsql as $$
begin
  if (select count(*) from public.messages
        where sender_email = new.sender_email and sent_at > now() - interval '1 minute') >= 120 then
    raise exception 'rate limit exceeded' using errcode = '54000';
  end if;
  return new;
end $$;
drop trigger if exists messages_rate_limit on public.messages;
create trigger messages_rate_limit before insert on public.messages for each row execute function public.messages_rate_limit();
create index if not exists messages_sender_recent_idx on public.messages (sender_email, sent_at desc);

-- ------------------------------------------ generic reports (reused later)
create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_email text not null references public.accounts(email) on delete cascade,
  target_type text not null check (target_type in ('message', 'user', 'activity', 'comment', 'community', 'community_post', 'job', 'advert')),
  target_id text not null,
  reason text not null,
  status text not null default 'open' check (status in ('open', 'reviewing', 'actioned', 'dismissed')),
  created_at timestamptz not null default now()
);
alter table public.content_reports enable row level security;
drop policy if exists content_reports_insert_self on public.content_reports;
create policy content_reports_insert_self on public.content_reports for insert with check (reporter_email = public.current_account_email());
drop policy if exists content_reports_select_self on public.content_reports;
create policy content_reports_select_self on public.content_reports for select using (reporter_email = public.current_account_email());
drop policy if exists content_reports_select_admin on public.content_reports;
create policy content_reports_select_admin on public.content_reports for select using (
  exists (select 1 from public.platform_admins pa where pa.id = auth.uid() and pa.status = 'active')
);
drop policy if exists content_reports_update_admin on public.content_reports;
create policy content_reports_update_admin on public.content_reports for update using (
  exists (select 1 from public.platform_admins pa where pa.id = auth.uid() and pa.status = 'active')
);

-- Server-clock read marker (client clocks skew; unread math must use one clock).
create or replace function public.mark_conversation_read(conv text) returns void
language sql security invoker set search_path = public as $$
  update public.conversation_participants set last_read_at = now()
  where conversation_id = conv and participant_email = public.current_account_email()
$$;
grant execute on function public.mark_conversation_read(text) to authenticated;

-- ------------------------------------------ activity media: optimised variants
alter table public.media_assets
  add column if not exists preview_path text,
  add column if not exists thumb_path text,
  add column if not exists width integer,
  add column if not exists height integer;

drop policy if exists activity_media_select_via_asset on storage.objects;
drop policy if exists activity_media_select on storage.objects;
create policy activity_media_select on storage.objects for select to authenticated using (
  bucket_id = 'activity-media' and (
    (storage.foldername(name))[1] = public.current_account_email()
    or exists (
      select 1 from public.media_assets ma
      where name in (ma.storage_path, ma.preview_path, ma.thumb_path)
    )
  )
);


-- ==================================================================
-- 0008_social_actions.sql
-- ==================================================================
-- Phase 2 — platform-wide social actions: polymorphic reactions/comments
-- (activity | job | advert | repost), reposts with commentary, bookmarks,
-- recommendations (endorsements), and REAL adverts (ad_campaigns was
-- localStorage-only, so one user's ad could never be seen by another).

-- ------------------------------------------------------------------ helpers
create or replace function public.are_connected(a text, b text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.connections c
    where c.status = 'accepted'
      and ((c.requester_email = lower(a) and c.recipient_email = lower(b))
        or (c.requester_email = lower(b) and c.recipient_email = lower(a)))
  )
$$;

-- ------------------------------------------------------------- ad_campaigns
create table if not exists public.ad_campaigns (
  id uuid primary key default gen_random_uuid(),
  advertiser_email text not null references public.accounts(email) on delete cascade,
  ad_type text not null,
  title text not null,
  description text not null default '',
  destination text not null default '',
  target_country text,
  placements text[] not null default '{}',
  duration_days integer not null check (duration_days > 0),
  estimated_cost_usd numeric not null default 0,
  status text not null default 'draft' check (status in ('draft', 'pending_payment', 'active', 'ended')),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  ends_at timestamptz
);
create index if not exists ad_campaigns_advertiser_idx on public.ad_campaigns (advertiser_email);
create index if not exists ad_campaigns_active_idx on public.ad_campaigns (status, ends_at);
alter table public.ad_campaigns enable row level security;

-- Anyone signed in sees live, non-expired campaigns (that's what an ad is);
-- advertisers additionally see their own drafts/ended campaigns.
drop policy if exists ad_campaigns_select on public.ad_campaigns;
create policy ad_campaigns_select on public.ad_campaigns for select using (
  advertiser_email = public.current_account_email()
  or (status = 'active' and (ends_at is null or ends_at > now()))
);
drop policy if exists ad_campaigns_insert_own on public.ad_campaigns;
create policy ad_campaigns_insert_own on public.ad_campaigns for insert with check (advertiser_email = public.current_account_email());
drop policy if exists ad_campaigns_update_own on public.ad_campaigns;
create policy ad_campaigns_update_own on public.ad_campaigns for update
  using (advertiser_email = public.current_account_email()) with check (advertiser_email = public.current_account_email());
drop policy if exists ad_campaigns_delete_own on public.ad_campaigns;
create policy ad_campaigns_delete_own on public.ad_campaigns for delete using (advertiser_email = public.current_account_email() and status = 'draft');

-- ------------------------------------------------------------------- reposts
create table if not exists public.reposts (
  id uuid primary key default gen_random_uuid(),
  reposter_email text not null references public.accounts(email) on delete cascade,
  original_type text not null check (original_type in ('activity', 'job', 'advert')),
  original_id uuid not null,
  original_author_email text not null references public.accounts(email) on delete cascade,
  commentary text,
  visibility text not null default 'public' check (visibility in ('public', 'connections_only', 'private')),
  status text not null default 'active' check (status in ('active', 'removed')),
  created_at timestamptz not null default now(),
  unique (reposter_email, original_type, original_id)
);
create index if not exists reposts_reposter_idx on public.reposts (reposter_email, created_at desc);
create index if not exists reposts_original_idx on public.reposts (original_type, original_id);
alter table public.reposts enable row level security;

-- Visibility of the things a social row can point at. SECURITY INVOKER on
-- purpose: each branch runs under the caller's own RLS, so "can I see the
-- target" is answered by the target's own policy, never duplicated here.
create or replace function public.can_view_target(t text, tid uuid)
returns boolean language sql stable set search_path = public as $$
  select case t
    when 'activity' then exists (select 1 from public.activities a where a.id = tid)
    when 'job' then exists (select 1 from public.jobs j where j.id = tid)
    when 'advert' then exists (select 1 from public.ad_campaigns c where c.id = tid)
    when 'repost' then exists (select 1 from public.reposts r where r.id = tid)
    when 'comment' then exists (select 1 from public.comments c where c.id = tid)
    else false
  end
$$;

drop policy if exists reposts_select on public.reposts;
create policy reposts_select on public.reposts for select using (
  reposter_email = public.current_account_email()
  or (
    status = 'active'
    and not public.is_blocked_pair(reposter_email, public.current_account_email())
    and public.can_view_target(original_type, original_id)
    and (visibility = 'public' or (visibility = 'connections_only' and public.are_connected(reposter_email, public.current_account_email())))
  )
);
drop policy if exists reposts_insert on public.reposts;
create policy reposts_insert on public.reposts for insert with check (
  reposter_email = public.current_account_email()
  and public.can_view_target(original_type, original_id)
  and not public.is_blocked_pair(reposter_email, original_author_email)
);
drop policy if exists reposts_update_own on public.reposts;
create policy reposts_update_own on public.reposts for update
  using (reposter_email = public.current_account_email()) with check (reposter_email = public.current_account_email());
drop policy if exists reposts_delete_own on public.reposts;
create policy reposts_delete_own on public.reposts for delete using (reposter_email = public.current_account_email());

-- ----------------------------------------------------------------- bookmarks
create table if not exists public.bookmarks (
  user_email text not null references public.accounts(email) on delete cascade,
  target_type text not null check (target_type in ('activity', 'job', 'advert', 'repost')),
  target_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_email, target_type, target_id)
);
alter table public.bookmarks enable row level security;
drop policy if exists bookmarks_select_self on public.bookmarks;
create policy bookmarks_select_self on public.bookmarks for select using (user_email = public.current_account_email());
drop policy if exists bookmarks_insert_self on public.bookmarks;
create policy bookmarks_insert_self on public.bookmarks for insert
  with check (user_email = public.current_account_email() and public.can_view_target(target_type, target_id));
drop policy if exists bookmarks_delete_self on public.bookmarks;
create policy bookmarks_delete_self on public.bookmarks for delete using (user_email = public.current_account_email());

-- ------------------------------------------------ recommendations (endorse)
create table if not exists public.endorsements (
  user_email text not null references public.accounts(email) on delete cascade,
  target_type text not null check (target_type in ('activity', 'job', 'advert', 'repost')),
  target_id uuid not null,
  note text,
  created_at timestamptz not null default now(),
  primary key (user_email, target_type, target_id)
);
create index if not exists endorsements_target_idx on public.endorsements (target_type, target_id);
alter table public.endorsements enable row level security;
-- Public social proof: visible to whoever can see the thing being recommended.
drop policy if exists endorsements_select on public.endorsements;
create policy endorsements_select on public.endorsements for select using (
  user_email = public.current_account_email() or public.can_view_target(target_type, target_id)
);
drop policy if exists endorsements_insert_self on public.endorsements;
create policy endorsements_insert_self on public.endorsements for insert
  with check (user_email = public.current_account_email() and public.can_view_target(target_type, target_id));
drop policy if exists endorsements_delete_self on public.endorsements;
create policy endorsements_delete_self on public.endorsements for delete using (user_email = public.current_account_email());

-- ----------------------------------------- comments → polymorphic + replies
alter table public.comments
  add column if not exists target_type text not null default 'activity',
  add column if not exists target_id uuid,
  add column if not exists parent_comment_id uuid references public.comments(id) on delete cascade;
update public.comments set target_id = activity_id where target_id is null;
alter table public.comments alter column target_id set not null;
alter table public.comments alter column activity_id drop not null;
alter table public.comments drop constraint if exists comments_target_type_check;
alter table public.comments add constraint comments_target_type_check check (target_type in ('activity', 'job', 'advert', 'repost'));
create index if not exists comments_target_idx on public.comments (target_type, target_id, created_at);

drop policy if exists comments_select_via_activity on public.comments;
drop policy if exists comments_select_via_target on public.comments;
create policy comments_select_via_target on public.comments for select using (
  not public.is_blocked_pair(author_email, public.current_account_email())
  and public.can_view_target(target_type, target_id)
);
drop policy if exists comments_insert_self on public.comments;
create policy comments_insert_self on public.comments for insert with check (
  author_email = public.current_account_email() and public.can_view_target(target_type, target_id)
);

-- ------------------------------------------------ reactions on more targets
alter table public.reactions drop constraint if exists reactions_target_type_check;
alter table public.reactions add constraint reactions_target_type_check check (target_type in ('activity', 'comment', 'job', 'advert', 'repost'));
drop policy if exists reactions_upsert_self on public.reactions;
create policy reactions_upsert_self on public.reactions for insert
  with check (user_email = public.current_account_email() and public.can_view_target(target_type, target_id));

-- ------------------------------------------- anonymised engagement totals
-- Counts only, never identities (same stance as reaction_counts); definer so
-- it aggregates across every user.
create or replace view public.engagement_counts as
  select target_type, target_id, 'comment'::text as kind, count(*)::int as total
    from public.comments group by target_type, target_id
  union all
  select original_type, original_id, 'repost'::text, count(*)::int
    from public.reposts where status = 'active' group by original_type, original_id
  union all
  select target_type, target_id, 'endorsement'::text, count(*)::int
    from public.endorsements group by target_type, target_id;
grant select on public.engagement_counts to anon, authenticated;

-- ---------------------------------------------------- realtime publication
do $$
declare t text;
begin
  foreach t in array array['ad_campaigns', 'reposts', 'bookmarks', 'endorsements']
  loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Keep the currently-deployed client working during rollout: it still inserts
-- only activity_id, so derive the polymorphic target from it.
create or replace function public.comments_default_target() returns trigger language plpgsql as $$
begin
  if new.target_id is null then new.target_id := new.activity_id; end if;
  return new;
end $$;
drop trigger if exists comments_default_target on public.comments;
create trigger comments_default_target before insert on public.comments for each row execute function public.comments_default_target();


-- ==================================================================
-- 0009_notification_engine.sql
-- ==================================================================
-- Phase 3 — central notification engine.
--
-- Feature event -> emit_notification() -> event rules (category / mandatory /
-- grouping / template) -> eligibility (blocks, mute, self) -> user preferences
-- -> grouped insert -> Realtime delivery -> read state.
--
-- Text is composed SERVER-SIDE from a fixed template + a few sanitised slots,
-- so a client can no longer author an arbitrary notification for someone else
-- (the old "any authenticated user may insert any text for anyone" policy is
-- removed in 0010 once the new client is deployed). Core social + messaging
-- events are emitted by database triggers, so they cannot be skipped or
-- forged by a client; failures in the engine never block the user's action.

-- ------------------------------------------------------ table upgrades
alter table public.notifications
  add column if not exists event_type text,
  add column if not exists actor_email text,
  add column if not exists target_type text,
  add column if not exists target_id text,
  add column if not exists actors text[] not null default '{}',
  add column if not exists group_count integer not null default 1;

alter table public.notifications drop constraint if exists notifications_category_check;
alter table public.notifications add constraint notifications_category_check check (
  category in ('verification', 'messages', 'opportunities', 'community', 'security', 'marketing',
               'social', 'professional', 'profile', 'career', 'system')
);
create index if not exists notifications_group_idx on public.notifications (recipient_email, event_type, target_type, target_id) where read = false;
create index if not exists notifications_actor_recent_idx on public.notifications (actor_email, recipient_email, created_at desc);

-- --------------------------------------------------- event rules (data)
create table if not exists public.notification_event_types (
  event_type text primary key,
  category text not null,
  mandatory boolean not null default false,
  self_allowed boolean not null default false,
  group_window interval,
  template text not null
);
alter table public.notification_event_types enable row level security;
drop policy if exists notification_event_types_read on public.notification_event_types;
create policy notification_event_types_read on public.notification_event_types for select to authenticated using (true);

insert into public.notification_event_types (event_type, category, mandatory, self_allowed, group_window, template) values
  ('reaction',            'social',        false, false, interval '6 hours',  '{actor} marked "{title}" as {detail}.'),
  ('comment',             'social',        false, false, interval '6 hours',  '{actor} commented on "{title}".'),
  ('reply',               'social',        false, false, null,                '{actor} replied to your comment on "{title}".'),
  ('mention',             'social',        false, false, null,                '{actor} mentioned you in a comment on "{title}".'),
  ('repost',              'social',        false, false, null,                '{actor} reposted "{title}".'),
  ('repost_comment',      'social',        false, false, null,                '{actor} reposted "{title}" with a comment.'),
  ('recommend',           'social',        false, false, interval '6 hours',  '{actor} recommended "{title}".'),
  ('follow',              'social',        false, false, null,                '{actor} started following you.'),
  ('credit',              'social',        false, false, null,                '{actor} credited you as "{role}" on an activity.'),
  ('credit_dispute',      'social',        false, false, null,                '{actor} disputed the "{role}" credit you gave them.'),
  ('tag_request',         'social',        false, false, null,                '{actor} wants to be tagged as "{role}" on "{title}".'),
  ('tag_response',        'social',        false, false, null,                'Your tag request on "{title}" was {detail}.'),
  ('message_new',         'messages',      false, false, interval '10 minutes', '{actor} sent you a message.'),
  ('message_reaction',    'messages',      false, false, null,                '{actor} reacted to your message.'),
  ('connection_request',  'professional',  false, false, null,                '{actor} sent you a connection request.'),
  ('connection_accepted', 'professional',  false, false, null,                '{actor} accepted your connection request.'),
  ('mentorship_request',  'professional',  false, false, null,                '{actor} requested mentorship from you.'),
  ('mentorship_response', 'professional',  false, false, null,                '{actor} {detail} your mentorship request.'),
  ('staff_invite',        'professional',  false, false, null,                '{actor} invited you to join their PROFILE workspace as {role}.'),
  ('job_posted',          'opportunities', false, false, null,                '{actor} posted a new opportunity: {title}.'),
  ('application_received','opportunities', false, false, null,                '{actor} applied with PROFILE for "{title}".'),
  ('application_status',  'opportunities', false, false, null,                'Your application for "{title}" at {actor} is now "{detail}".'),
  ('interview_scheduled', 'opportunities', false, false, null,                '{actor} scheduled an interview for "{title}" — {detail}.'),
  ('passport_revoked',    'security',      true,  true,  null,                'You revoked {detail}''s access to your Trust Passport.')
on conflict (event_type) do update set
  category = excluded.category, mandatory = excluded.mandatory, self_allowed = excluded.self_allowed,
  group_window = excluded.group_window, template = excluded.template;

-- -------------------------------------------------------- preferences
create table if not exists public.notification_preferences (
  user_email text not null references public.accounts(email) on delete cascade,
  category text not null check (category in ('verification', 'messages', 'opportunities', 'community', 'security', 'marketing',
                                              'social', 'professional', 'profile', 'career', 'system')),
  in_app boolean not null default true,
  email boolean not null default true,
  push boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (user_email, category)
);
alter table public.notification_preferences enable row level security;
drop policy if exists notification_preferences_own on public.notification_preferences;
create policy notification_preferences_own on public.notification_preferences for all
  using (user_email = public.current_account_email()) with check (user_email = public.current_account_email());
-- Security/system notices can never be switched off.
create or replace function public.notification_preferences_guard() returns trigger language plpgsql as $$
begin
  if new.category in ('security', 'system') then new.in_app := true; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists notification_preferences_guard on public.notification_preferences;
create trigger notification_preferences_guard before insert or update on public.notification_preferences
  for each row execute function public.notification_preferences_guard();

-- --------------------------------------------------------- helpers
create or replace function public.clean_notification_text(v text) returns text
language sql immutable as $$ select regexp_replace(left(coalesce(v, ''), 140), '[\x00-\x1f]', '', 'g') $$;

create or replace function public.target_title(t text, tid text) returns text
language plpgsql stable security definer set search_path = public as $$
declare r text;
begin
  if tid is null then return null; end if;
  if t = 'activity' then select title into r from activities where id::text = tid;
  elsif t = 'job' then select title into r from jobs where id::text = tid;
  elsif t = 'advert' then select title into r from ad_campaigns where id::text = tid;
  elsif t = 'repost' then
    select case rp.original_type
      when 'activity' then (select title from activities where id = rp.original_id)
      when 'job' then (select title from jobs where id = rp.original_id)
      else (select title from ad_campaigns where id = rp.original_id) end
    into r from reposts rp where rp.id::text = tid;
  end if;
  return r;
end $$;

create or replace function public.target_author(t text, tid text) returns text
language plpgsql stable security definer set search_path = public as $$
declare r text;
begin
  if tid is null then return null; end if;
  if t = 'activity' then select owner_email into r from activities where id::text = tid;
  elsif t = 'job' then select org_email into r from jobs where id::text = tid;
  elsif t = 'advert' then select advertiser_email into r from ad_campaigns where id::text = tid;
  elsif t = 'repost' then select reposter_email into r from reposts where id::text = tid;
  end if;
  return r;
end $$;

create or replace function public.target_link(t text, tid text) returns text
language plpgsql stable security definer set search_path = public as $$
declare oid uuid; ot text;
begin
  if t = 'activity' then return '/activity/' || tid; end if;
  if t = 'job' then return '/job/' || tid; end if;
  if t = 'repost' then
    select original_type, original_id into ot, oid from reposts where id::text = tid;
    if ot is not null then return public.target_link(ot, oid::text); end if;
  end if;
  return '/home';
end $$;

create or replace function public.profile_link(p_email text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select '/profile/' || a.username from accounts a where a.email = lower(p_email) and a.username is not null and a.username <> ''), '/notifications')
$$;

create or replace function public.render_notification(tpl text, actors text[], n integer, title text, detail text, role text)
returns text language plpgsql stable security definer set search_path = public as $$
declare lead text; actor_label text;
begin
  select coalesce(legal_name, 'Someone') into lead from accounts where email = actors[array_upper(actors, 1)];
  lead := coalesce(lead, 'Someone');
  actor_label := case when n <= 1 then lead when n = 2 then lead || ' and 1 other' else lead || ' and ' || (n - 1) || ' others' end;
  return replace(replace(replace(replace(tpl, '{actor}', actor_label),
    '{title}', coalesce(title, 'a post')), '{detail}', coalesce(detail, '')), '{role}', coalesce(role, ''));
end $$;

-- ---------------------------------------------------------- the engine
create or replace function public.emit_notification(
  p_recipient text, p_event text, p_deep_link text,
  p_target_type text default null, p_target_id text default null,
  p_vars jsonb default '{}'::jsonb
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  actor text := public.current_account_email();
  rcpt text := lower(p_recipient);
  et public.notification_event_types%rowtype;
  pref boolean;
  ttl text;
  detail text := public.clean_notification_text(p_vars->>'detail');
  role text := public.clean_notification_text(p_vars->>'role');
  existing public.notifications%rowtype;
  new_actors text[];
  new_id uuid;
begin
  if actor is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  select * into et from public.notification_event_types where event_type = p_event;
  if not found then raise exception 'unknown notification event %', p_event; end if;

  -- eligibility
  if rcpt = actor and not et.self_allowed then return null; end if;
  if not exists (select 1 from public.accounts where email = rcpt) then return null; end if;
  if rcpt <> actor and public.is_blocked_pair(actor, rcpt) then return null; end if;

  -- user preferences (mandatory events ignore them)
  if not et.mandatory then
    select in_app into pref from public.notification_preferences where user_email = rcpt and category = et.category;
    if pref is false then return null; end if;
  end if;

  -- muted conversation
  if et.category = 'messages' and p_target_type = 'conversation' and p_target_id is not null then
    if exists (select 1 from public.conversation_participants where conversation_id = p_target_id and participant_email = rcpt and muted) then
      return null;
    end if;
  end if;

  -- abuse guard: at most 30 notifications from one actor to one recipient per minute
  if rcpt <> actor and (select count(*) from public.notifications
        where actor_email = actor and recipient_email = rcpt and created_at > now() - interval '1 minute') >= 30 then
    return null;
  end if;

  ttl := coalesce(public.clean_notification_text(public.target_title(p_target_type, p_target_id)), public.clean_notification_text(p_vars->>'title'));

  -- grouping: fold repeats on the same target into one unread notification
  if et.group_window is not null and p_target_id is not null then
    select * into existing from public.notifications
      where recipient_email = rcpt and event_type = p_event and target_type is not distinct from p_target_type
        and target_id is not distinct from p_target_id and read = false and created_at > now() - et.group_window
      order by created_at desc limit 1;
    if found then
      if actor = any(existing.actors) then return existing.id; end if;
      new_actors := array_append(existing.actors, actor);
      update public.notifications set
        actors = new_actors, group_count = array_length(new_actors, 1), actor_email = actor,
        text = public.render_notification(et.template, new_actors, array_length(new_actors, 1), ttl, detail, role),
        created_at = now()
      where id = existing.id;
      return existing.id;
    end if;
  end if;

  insert into public.notifications (recipient_email, category, text, deep_link, event_type, actor_email, target_type, target_id, actors, group_count)
  values (rcpt, et.category, public.render_notification(et.template, array[actor], 1, ttl, detail, role), p_deep_link,
          p_event, actor, p_target_type, p_target_id, array[actor], 1)
  returning id into new_id;
  return new_id;
end $$;
revoke all on function public.emit_notification(text, text, text, text, text, jsonb) from public;
grant execute on function public.emit_notification(text, text, text, text, text, jsonb) to authenticated;

-- ---------------------------------------------- trigger-based emission
-- Every trigger swallows engine errors: a notification problem must never
-- block the user's real action (and service-role/admin SQL has no actor).
create or replace function public.trg_notify_message() returns trigger language plpgsql security definer set search_path = public as $$
declare p record;
begin
  begin
    if new.deleted_at is null then
      for p in select participant_email from conversation_participants where conversation_id = new.conversation_id and participant_email <> new.sender_email loop
        perform public.emit_notification(p.participant_email, 'message_new', '/messages?with=' || new.sender_email, 'conversation', new.conversation_id);
      end loop;
    end if;
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists trg_notify_message on public.messages;
create trigger trg_notify_message after insert on public.messages for each row execute function public.trg_notify_message();

create or replace function public.trg_notify_message_reaction() returns trigger language plpgsql security definer set search_path = public as $$
declare m record;
begin
  begin
    select sender_email, conversation_id into m from messages where id = new.message_id;
    if m.sender_email is not null then
      perform public.emit_notification(m.sender_email, 'message_reaction', '/messages?with=' || new.user_email, 'conversation', m.conversation_id);
    end if;
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists trg_notify_message_reaction on public.message_reactions;
create trigger trg_notify_message_reaction after insert on public.message_reactions for each row execute function public.trg_notify_message_reaction();

create or replace function public.trg_notify_reaction() returns trigger language plpgsql security definer set search_path = public as $$
declare a text;
begin
  begin
    if new.target_type <> 'comment' then
      a := public.target_author(new.target_type, new.target_id::text);
      if a is not null then
        perform public.emit_notification(a, 'reaction', public.target_link(new.target_type, new.target_id::text), new.target_type, new.target_id::text,
          jsonb_build_object('detail', initcap(replace(new.reaction_type, '_', ' '))));
      end if;
    end if;
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists trg_notify_reaction on public.reactions;
create trigger trg_notify_reaction after insert on public.reactions for each row execute function public.trg_notify_reaction();

create or replace function public.trg_notify_comment() returns trigger language plpgsql security definer set search_path = public as $$
declare
  a text; parent_author text; link text; handle text; mentioned text; done text[] := array[lower(new.author_email)];
begin
  begin
    link := public.target_link(new.target_type, new.target_id::text);
    -- @mentions first (a mention supersedes the generic comment notice for that person)
    for handle in select (regexp_matches(new.text, '@([A-Za-z0-9_]{3,30})', 'g'))[1] loop
      select email into mentioned from accounts where lower(username) = lower(handle);
      if mentioned is not null and not (lower(mentioned) = any(done)) then
        done := array_append(done, lower(mentioned));
        perform public.emit_notification(mentioned, 'mention', link, new.target_type, new.target_id::text);
      end if;
    end loop;
    if new.parent_comment_id is not null then
      select author_email into parent_author from comments where id = new.parent_comment_id;
      if parent_author is not null and not (lower(parent_author) = any(done)) then
        done := array_append(done, lower(parent_author));
        perform public.emit_notification(parent_author, 'reply', link, new.target_type, new.target_id::text);
      end if;
    end if;
    a := public.target_author(new.target_type, new.target_id::text);
    if a is not null and not (lower(a) = any(done)) then
      perform public.emit_notification(a, 'comment', link, new.target_type, new.target_id::text);
    end if;
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists trg_notify_comment on public.comments;
create trigger trg_notify_comment after insert on public.comments for each row execute function public.trg_notify_comment();

create or replace function public.trg_notify_repost() returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    perform public.emit_notification(new.original_author_email,
      case when new.commentary is not null and new.commentary <> '' then 'repost_comment' else 'repost' end,
      public.target_link(new.original_type, new.original_id::text), new.original_type, new.original_id::text);
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists trg_notify_repost on public.reposts;
create trigger trg_notify_repost after insert on public.reposts for each row execute function public.trg_notify_repost();

create or replace function public.trg_notify_endorsement() returns trigger language plpgsql security definer set search_path = public as $$
declare a text;
begin
  begin
    a := public.target_author(new.target_type, new.target_id::text);
    if a is not null then
      perform public.emit_notification(a, 'recommend', public.target_link(new.target_type, new.target_id::text), new.target_type, new.target_id::text);
    end if;
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists trg_notify_endorsement on public.endorsements;
create trigger trg_notify_endorsement after insert on public.endorsements for each row execute function public.trg_notify_endorsement();

create or replace function public.trg_notify_follow() returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    perform public.emit_notification(new.org_email, 'follow', public.profile_link(new.follower_email));
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists trg_notify_follow on public.follows;
create trigger trg_notify_follow after insert on public.follows for each row execute function public.trg_notify_follow();

create or replace function public.trg_notify_connection() returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    if tg_op = 'INSERT' then
      perform public.emit_notification(new.recipient_email, 'connection_request', '/connections');
    elsif tg_op = 'UPDATE' and new.status = 'accepted' and old.status <> 'accepted' then
      perform public.emit_notification(new.requester_email, 'connection_accepted', public.profile_link(new.recipient_email));
    end if;
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists trg_notify_connection on public.connections;
create trigger trg_notify_connection after insert or update on public.connections for each row execute function public.trg_notify_connection();

-- Unread count + mark-all-read in one round trip each.
create or replace function public.mark_all_notifications_read() returns integer
language sql security invoker set search_path = public as $$
  with u as (update public.notifications set read = true where recipient_email = public.current_account_email() and read = false returning 1)
  select count(*)::int from u
$$;
grant execute on function public.mark_all_notifications_read() to authenticated;

-- New job -> every follower of the posting organisation (set-based, server side).
create or replace function public.trg_notify_job() returns trigger language plpgsql security definer set search_path = public as $$
declare f record;
begin
  begin
    for f in select follower_email from follows where org_email = new.org_email loop
      perform public.emit_notification(f.follower_email, 'job_posted', '/job/' || new.id, 'job', new.id::text);
    end loop;
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists trg_notify_job on public.jobs;
create trigger trg_notify_job after insert on public.jobs for each row execute function public.trg_notify_job();


-- ==================================================================
-- 0010_lock_notification_inserts.sql
-- ==================================================================
-- Applied after the Phase 3 client was deployed: notifications can now only be
-- created by the server-side engine (emit_notification / trg_notify_*), which
-- composes the text itself. The old policy let any signed-in user insert any
-- text for any recipient (a phishing/spam vector).
drop policy if exists notifications_insert_any_authenticated on public.notifications;


-- ==================================================================
-- 0011_communities.sql
-- ==================================================================
-- Phase 4 — real communities & groups (Master Prompt §21.2 GROUP_TYPES, §50.6).
--
-- Roles: owner > admin > moderator > member. Every privileged action goes
-- through a SECURITY DEFINER function that re-checks the caller's role in
-- Postgres; there are no client write policies on members/requests/invites/
-- audit, so a client cannot grant itself anything. Content is RLS-gated by
-- membership + privacy. Platform staff (platform_admins) keep oversight.

-- ----------------------------------------------------------------- helpers
create or replace function public.is_platform_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.platform_admins pa where pa.id = auth.uid() and pa.status = 'active')
$$;

create or replace function public.role_rank(r text) returns integer
language sql immutable as $$ select case r when 'owner' then 4 when 'admin' then 3 when 'moderator' then 2 when 'member' then 1 else 0 end $$;

-- ------------------------------------------------------------------ tables
create table if not exists public.communities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null check (char_length(name) between 3 and 80),
  kind text not null default 'community' check (kind in ('community', 'group')),
  type text not null check (type in ('Guild', 'Trade Association', 'Industry Network', 'Research Group', 'Learning Cohort', 'Mentorship Circle', 'Professional Community')),
  description text not null default '' check (char_length(description) <= 1000),
  rules text not null default '' check (char_length(rules) <= 2000),
  privacy text not null default 'public' check (privacy in ('public', 'private', 'invite_only')),
  owner_email text not null references public.accounts(email) on delete cascade,
  avatar_path text,
  cover_path text,
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now()
);
create index if not exists communities_owner_idx on public.communities (owner_email);

create table if not exists public.community_members (
  community_id uuid not null references public.communities(id) on delete cascade,
  member_email text not null references public.accounts(email) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'moderator', 'member')),
  status text not null default 'active' check (status in ('active', 'banned')),
  muted_until timestamptz,
  joined_at timestamptz not null default now(),
  primary key (community_id, member_email)
);
create index if not exists community_members_email_idx on public.community_members (member_email);

create table if not exists public.community_join_requests (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  requester_email text not null references public.accounts(email) on delete cascade,
  message text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decided_by text,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists community_join_requests_pending_uniq on public.community_join_requests (community_id, requester_email) where status = 'pending';

create table if not exists public.community_invites (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  invitee_email text not null references public.accounts(email) on delete cascade,
  invited_by text not null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now()
);
create unique index if not exists community_invites_pending_uniq on public.community_invites (community_id, invitee_email) where status = 'pending';

create table if not exists public.community_posts (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  author_email text not null references public.accounts(email) on delete cascade,
  kind text not null default 'discussion' check (kind in ('discussion', 'announcement')),
  body text not null check (char_length(body) between 1 and 5000),
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by text
);
create index if not exists community_posts_feed_idx on public.community_posts (community_id, pinned desc, created_at desc);

create table if not exists public.community_audit_log (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  actor text not null,
  action text not null,
  target text,
  detail text,
  created_at timestamptz not null default now()
);
create index if not exists community_audit_idx on public.community_audit_log (community_id, created_at desc);

create table if not exists public.community_appeals (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  member_email text not null references public.accounts(email) on delete cascade,
  message text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decided_by text,
  created_at timestamptz not null default now()
);
create unique index if not exists community_appeals_pending_uniq on public.community_appeals (community_id, member_email) where status = 'pending';

alter table public.content_reports add column if not exists community_id uuid references public.communities(id) on delete cascade;

-- ------------------------------------------------------- role/visibility fns
create or replace function public.community_role(cid uuid) returns text
language sql stable security definer set search_path = public as $$
  select m.role from public.community_members m
  where m.community_id = cid and m.member_email = public.current_account_email() and m.status = 'active'
$$;

create or replace function public.is_community_mod(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.community_role(cid) in ('owner', 'admin', 'moderator'), false)
$$;

create or replace function public.community_can_post(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.community_members m join public.communities c on c.id = m.community_id
    where m.community_id = cid and m.member_email = public.current_account_email() and m.status = 'active'
      and (m.muted_until is null or m.muted_until < now()) and c.status = 'active'
  )
$$;

create or replace function public.can_read_community(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_platform_staff() or (
    exists (select 1 from public.communities c where c.id = cid and c.status = 'active'
            and (c.privacy = 'public' or public.community_role(cid) is not null))
    and not exists (select 1 from public.community_members b where b.community_id = cid
                    and b.member_email = public.current_account_email() and b.status = 'banned')
  )
$$;

-- ---------------------------------------------------------------------- RLS
alter table public.communities enable row level security;
alter table public.community_members enable row level security;
alter table public.community_join_requests enable row level security;
alter table public.community_invites enable row level security;
alter table public.community_posts enable row level security;
alter table public.community_audit_log enable row level security;
alter table public.community_appeals enable row level security;

drop policy if exists communities_select on public.communities;
create policy communities_select on public.communities for select using (
  public.is_platform_staff()
  or owner_email = public.current_account_email()
  or (status = 'active' and (
    privacy in ('public', 'private')
    or public.community_role(id) is not null
    or exists (select 1 from public.community_invites i where i.community_id = communities.id and i.invitee_email = public.current_account_email() and i.status = 'pending')
  ))
);
drop policy if exists communities_update_settings on public.communities;
create policy communities_update_settings on public.communities for update
  using (public.community_role(id) in ('owner', 'admin')) with check (public.community_role(id) in ('owner', 'admin'));

-- Settings editors may change identity/rules/privacy, never ownership/status/slug.
create or replace function public.communities_guard_update() returns trigger language plpgsql as $$
begin
  if public.is_platform_staff() or current_setting('app.community_internal', true) = 'on' then return new; end if;
  if new.id is distinct from old.id or new.slug is distinct from old.slug or new.kind is distinct from old.kind
     or new.owner_email is distinct from old.owner_email or new.status is distinct from old.status or new.created_at is distinct from old.created_at then
    raise exception 'ownership, status and slug can only change through their dedicated actions';
  end if;
  return new;
end $$;
drop trigger if exists communities_guard_update on public.communities;
create trigger communities_guard_update before update on public.communities for each row execute function public.communities_guard_update();

drop policy if exists community_members_select on public.community_members;
create policy community_members_select on public.community_members for select using (
  member_email = public.current_account_email() or public.community_role(community_id) is not null or public.is_platform_staff()
);

drop policy if exists community_join_requests_select on public.community_join_requests;
create policy community_join_requests_select on public.community_join_requests for select using (
  requester_email = public.current_account_email() or public.is_community_mod(community_id) or public.is_platform_staff()
);
drop policy if exists community_invites_select on public.community_invites;
create policy community_invites_select on public.community_invites for select using (
  invitee_email = public.current_account_email() or public.is_community_mod(community_id) or public.is_platform_staff()
);
drop policy if exists community_audit_select on public.community_audit_log;
create policy community_audit_select on public.community_audit_log for select using (public.is_community_mod(community_id) or public.is_platform_staff());
drop policy if exists community_appeals_select on public.community_appeals;
create policy community_appeals_select on public.community_appeals for select using (
  member_email = public.current_account_email() or public.is_community_mod(community_id) or public.is_platform_staff()
);

drop policy if exists community_posts_select on public.community_posts;
create policy community_posts_select on public.community_posts for select using (
  public.can_read_community(community_id)
  and (deleted_at is null or author_email = public.current_account_email() or public.is_community_mod(community_id) or public.is_platform_staff())
);
drop policy if exists community_posts_insert on public.community_posts;
create policy community_posts_insert on public.community_posts for insert with check (
  author_email = public.current_account_email()
  and public.community_can_post(community_id)
  and (kind = 'discussion' or public.is_community_mod(community_id))
);

-- Reports: community moderators can read/handle reports raised inside their community.
drop policy if exists content_reports_select_community_mod on public.content_reports;
create policy content_reports_select_community_mod on public.content_reports for select using (community_id is not null and public.is_community_mod(community_id));
drop policy if exists content_reports_update_community_mod on public.content_reports;
create policy content_reports_update_community_mod on public.content_reports for update using (community_id is not null and public.is_community_mod(community_id));

-- ------------------------------- social actions on community posts (Phase 2)
alter table public.comments drop constraint if exists comments_target_type_check;
alter table public.comments add constraint comments_target_type_check check (target_type in ('activity', 'job', 'advert', 'repost', 'community_post'));
alter table public.reactions drop constraint if exists reactions_target_type_check;
alter table public.reactions add constraint reactions_target_type_check check (target_type in ('activity', 'comment', 'job', 'advert', 'repost', 'community_post'));
alter table public.bookmarks drop constraint if exists bookmarks_target_type_check;
alter table public.bookmarks add constraint bookmarks_target_type_check check (target_type in ('activity', 'job', 'advert', 'repost', 'community_post'));
alter table public.endorsements drop constraint if exists endorsements_target_type_check;
alter table public.endorsements add constraint endorsements_target_type_check check (target_type in ('activity', 'job', 'advert', 'repost', 'community_post'));

create or replace function public.can_view_target(t text, tid uuid)
returns boolean language sql stable set search_path = public as $$
  select case t
    when 'activity' then exists (select 1 from public.activities a where a.id = tid)
    when 'job' then exists (select 1 from public.jobs j where j.id = tid)
    when 'advert' then exists (select 1 from public.ad_campaigns c where c.id = tid)
    when 'repost' then exists (select 1 from public.reposts r where r.id = tid)
    when 'comment' then exists (select 1 from public.comments c where c.id = tid)
    when 'community_post' then exists (select 1 from public.community_posts p where p.id = tid)
    else false
  end
$$;

-- Only members (not mere viewers of a public community) may interact with its posts.
create or replace function public.can_interact_target(t text, tid uuid) returns boolean
language sql stable set search_path = public as $$
  select public.can_view_target(t, tid) and (
    t <> 'community_post' or exists (select 1 from public.community_posts p where p.id = tid and public.community_can_post(p.community_id))
  )
$$;
drop policy if exists comments_insert_self on public.comments;
create policy comments_insert_self on public.comments for insert with check (author_email = public.current_account_email() and public.can_interact_target(target_type, target_id));
drop policy if exists reactions_upsert_self on public.reactions;
create policy reactions_upsert_self on public.reactions for insert with check (user_email = public.current_account_email() and public.can_interact_target(target_type, target_id));
drop policy if exists endorsements_insert_self on public.endorsements;
create policy endorsements_insert_self on public.endorsements for insert with check (user_email = public.current_account_email() and public.can_interact_target(target_type, target_id));

-- Notification helpers learn the new target types.
create or replace function public.target_title(t text, tid text) returns text
language plpgsql stable security definer set search_path = public as $$
declare r text;
begin
  if tid is null then return null; end if;
  if t = 'activity' then select title into r from activities where id::text = tid;
  elsif t = 'job' then select title into r from jobs where id::text = tid;
  elsif t = 'advert' then select title into r from ad_campaigns where id::text = tid;
  elsif t = 'community' then select name into r from communities where id::text = tid;
  elsif t = 'community_post' then select left(body, 50) into r from community_posts where id::text = tid;
  elsif t = 'repost' then
    select case rp.original_type
      when 'activity' then (select title from activities where id = rp.original_id)
      when 'job' then (select title from jobs where id = rp.original_id)
      else (select title from ad_campaigns where id = rp.original_id) end
    into r from reposts rp where rp.id::text = tid;
  end if;
  return r;
end $$;

create or replace function public.target_author(t text, tid text) returns text
language plpgsql stable security definer set search_path = public as $$
declare r text;
begin
  if tid is null then return null; end if;
  if t = 'activity' then select owner_email into r from activities where id::text = tid;
  elsif t = 'job' then select org_email into r from jobs where id::text = tid;
  elsif t = 'advert' then select advertiser_email into r from ad_campaigns where id::text = tid;
  elsif t = 'community_post' then select author_email into r from community_posts where id::text = tid;
  elsif t = 'repost' then select reposter_email into r from reposts where id::text = tid;
  end if;
  return r;
end $$;

create or replace function public.target_link(t text, tid text) returns text
language plpgsql stable security definer set search_path = public as $$
declare oid uuid; ot text; sl text;
begin
  if t = 'activity' then return '/activity/' || tid; end if;
  if t = 'job' then return '/job/' || tid; end if;
  if t = 'community' then select slug into sl from communities where id::text = tid; return '/communities/' || coalesce(sl, tid); end if;
  if t = 'community_post' then
    select c.slug into sl from community_posts p join communities c on c.id = p.community_id where p.id::text = tid;
    return '/communities/' || coalesce(sl, '') || '?post=' || tid;
  end if;
  if t = 'repost' then
    select original_type, original_id into ot, oid from reposts where id::text = tid;
    if ot is not null then return public.target_link(ot, oid::text); end if;
  end if;
  return '/home';
end $$;

-- ------------------------------------------------------- notification events
insert into public.notification_event_types (event_type, category, mandatory, self_allowed, group_window, template) values
  ('community_invite',        'community', false, false, null, '{actor} invited you to join "{title}".'),
  ('community_join_request',  'community', false, false, interval '12 hours', '{actor} requested to join "{title}".'),
  ('community_join_approved', 'community', false, false, null, 'Your request to join "{title}" was approved.'),
  ('community_join_rejected', 'community', false, false, null, 'Your request to join "{title}" was not approved.'),
  ('community_announcement',  'community', false, false, null, '{actor} posted an announcement in "{title}": {detail}'),
  ('community_role_changed',  'community', false, false, null, 'You are now {detail} in "{title}".'),
  ('community_moderation',    'community', true,  false, null, 'A moderator {detail} you in "{title}".'),
  ('community_appeal',        'community', false, false, interval '12 hours', '{actor} appealed a moderation action in "{title}".'),
  ('community_appeal_decided','community', false, false, null, 'Your appeal in "{title}" was {detail}.'),
  ('community_report',        'community', false, false, interval '12 hours', '{actor} reported content in "{title}".'),
  ('community_suspended',     'community', true,  false, null, 'The community "{title}" was suspended by PROFILE moderators.')
on conflict (event_type) do update set category = excluded.category, mandatory = excluded.mandatory, self_allowed = excluded.self_allowed,
  group_window = excluded.group_window, template = excluded.template;

-- Group chats are one conversation per `group` community; DM-only block rules.
create or replace function public.conversation_has_block(conv text)
returns boolean language sql stable security definer set search_path = public as $$
  select conv like '%::%' and exists (
    select 1 from public.conversation_participants cp
    where cp.conversation_id = conv
      and cp.participant_email <> public.current_account_email()
      and public.is_blocked_pair(public.current_account_email(), cp.participant_email)
  )
$$;

-- ----------------------------------------------------- audit + notify helpers
create or replace function public.community_audit(cid uuid, act text, tgt text, det text) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.community_audit_log (community_id, actor, action, target, detail)
  values (cid, coalesce(public.current_account_email(), 'platform-staff'), act, tgt, left(det, 500));
end $$;

create or replace function public.community_notify_mods(cid uuid, ev text, link text) returns void
language plpgsql security definer set search_path = public as $$
declare m record;
begin
  begin
    for m in select member_email from public.community_members where community_id = cid and status = 'active' and role in ('owner', 'admin', 'moderator') loop
      perform public.emit_notification(m.member_email, ev, link, 'community', cid::text);
    end loop;
  exception when others then null;
  end;
end $$;

-- ------------------------------------------------------------- lifecycle RPCs
create or replace function public.create_community(p_name text, p_kind text, p_type text, p_description text, p_rules text, p_privacy text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me text := public.current_account_email();
  cid uuid := gen_random_uuid();
  base text; candidate text;
begin
  if me is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if (select count(*) from public.communities where owner_email = me) >= 10 then
    raise exception 'You can own up to 10 communities.';
  end if;
  if length(trim(p_name)) < 3 then raise exception 'Give your community a name (3+ characters).'; end if;
  base := trim(both '-' from regexp_replace(lower(trim(p_name)), '[^a-z0-9]+', '-', 'g'));
  if base = '' then base := 'community'; end if;
  candidate := base;
  while exists (select 1 from public.communities where slug = candidate) loop
    candidate := base || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4);
  end loop;
  insert into public.communities (id, slug, name, kind, type, description, rules, privacy, owner_email)
  values (cid, candidate, trim(p_name), p_kind, p_type, coalesce(p_description, ''), coalesce(p_rules, ''), p_privacy, me);
  if p_kind = 'group' then
    insert into public.conversations (id) values ('community:' || cid) on conflict do nothing;
  end if;
  insert into public.community_members (community_id, member_email, role) values (cid, me, 'owner');
  perform public.community_audit(cid, 'created', me, trim(p_name));
  return cid;
end $$;

create or replace function public.join_community(cid uuid) returns text
language plpgsql security definer set search_path = public as $$
declare me text := public.current_account_email(); c public.communities%rowtype; existing record; inv uuid;
begin
  if me is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  select * into c from public.communities where id = cid and status = 'active';
  if not found then raise exception 'Community not found.'; end if;
  select * into existing from public.community_members where community_id = cid and member_email = me;
  if found then
    if existing.status = 'banned' then raise exception 'You are not able to join this community.' using errcode = '42501'; end if;
    return 'already_member';
  end if;
  if c.privacy = 'public' then
    insert into public.community_members (community_id, member_email) values (cid, me);
    return 'joined';
  elsif c.privacy = 'private' then
    insert into public.community_join_requests (community_id, requester_email) values (cid, me) on conflict do nothing;
    perform public.community_notify_mods(cid, 'community_join_request', '/communities/' || c.slug || '?tab=manage');
    return 'requested';
  else
    select id into inv from public.community_invites where community_id = cid and invitee_email = me and status = 'pending';
    if inv is null then raise exception 'This community is invite-only.' using errcode = '42501'; end if;
    update public.community_invites set status = 'accepted' where id = inv;
    insert into public.community_members (community_id, member_email) values (cid, me);
    return 'joined';
  end if;
end $$;

create or replace function public.decide_join_request(rid uuid, approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.current_account_email(); r public.community_join_requests%rowtype; c public.communities%rowtype;
begin
  select * into r from public.community_join_requests where id = rid and status = 'pending';
  if not found then raise exception 'Request not found.'; end if;
  if not public.is_community_mod(r.community_id) then raise exception 'Moderator access required.' using errcode = '42501'; end if;
  select * into c from public.communities where id = r.community_id;
  update public.community_join_requests set status = case when approve then 'approved' else 'rejected' end, decided_by = me, decided_at = now() where id = rid;
  if approve then
    insert into public.community_members (community_id, member_email) values (r.community_id, r.requester_email) on conflict do nothing;
  end if;
  perform public.community_audit(r.community_id, case when approve then 'approved_request' else 'rejected_request' end, r.requester_email, null);
  begin
    perform public.emit_notification(r.requester_email, case when approve then 'community_join_approved' else 'community_join_rejected' end,
      '/communities/' || c.slug, 'community', c.id::text);
  exception when others then null;
  end;
end $$;

create or replace function public.invite_to_community(cid uuid, invitee text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.current_account_email(); target text := lower(invitee); c public.communities%rowtype;
begin
  if not public.is_community_mod(cid) then raise exception 'Moderator access required.' using errcode = '42501'; end if;
  select * into c from public.communities where id = cid and status = 'active';
  if not found then raise exception 'Community not found.'; end if;
  if not exists (select 1 from public.accounts where email = target) then raise exception 'No PROFILE account with that email.'; end if;
  if public.is_blocked_pair(me, target) then raise exception 'You cannot invite that person.' using errcode = '42501'; end if;
  if exists (select 1 from public.community_members where community_id = cid and member_email = target) then raise exception 'Already a member (or restricted).'; end if;
  insert into public.community_invites (community_id, invitee_email, invited_by) values (cid, target, me) on conflict do nothing;
  perform public.community_audit(cid, 'invited', target, null);
  begin
    perform public.emit_notification(target, 'community_invite', '/communities/' || c.slug, 'community', cid::text);
  exception when others then null;
  end;
end $$;

create or replace function public.respond_community_invite(iid uuid, accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.current_account_email(); i public.community_invites%rowtype;
begin
  select * into i from public.community_invites where id = iid and invitee_email = me and status = 'pending';
  if not found then raise exception 'Invitation not found.'; end if;
  update public.community_invites set status = case when accept then 'accepted' else 'declined' end where id = iid;
  if accept then
    if exists (select 1 from public.community_members where community_id = i.community_id and member_email = me and status = 'banned') then
      raise exception 'You are not able to join this community.' using errcode = '42501';
    end if;
    insert into public.community_members (community_id, member_email) values (i.community_id, me) on conflict do nothing;
  end if;
end $$;

create or replace function public.leave_community(cid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.current_account_email(); r text;
begin
  select role into r from public.community_members where community_id = cid and member_email = me and status = 'active';
  if r is null then return; end if;
  if r = 'owner' then raise exception 'Transfer ownership before leaving, or delete the community.'; end if;
  delete from public.community_members where community_id = cid and member_email = me;
end $$;

create or replace function public.delete_community(cid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.community_role(cid) is distinct from 'owner' then raise exception 'Only the owner can delete a community.' using errcode = '42501'; end if;
  delete from public.conversations where id = 'community:' || cid;
  delete from public.communities where id = cid;
end $$;

create or replace function public.set_member_role(cid uuid, target text, new_role text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.current_account_email(); my_role text := public.community_role(cid); t record; c public.communities%rowtype;
begin
  if my_role not in ('owner', 'admin') then raise exception 'Admin access required.' using errcode = '42501'; end if;
  if new_role not in ('admin', 'moderator', 'member') then raise exception 'Invalid role.'; end if;
  select * into t from public.community_members where community_id = cid and member_email = lower(target) and status = 'active';
  if not found then raise exception 'Member not found.'; end if;
  if t.role = 'owner' then raise exception 'The owner role can only be transferred.'; end if;
  -- admins can manage moderators/members only; only the owner can create or change admins
  if my_role = 'admin' and (public.role_rank(t.role) >= 3 or new_role = 'admin') then raise exception 'Only the owner can manage admins.' using errcode = '42501'; end if;
  update public.community_members set role = new_role where community_id = cid and member_email = lower(target);
  perform public.community_audit(cid, 'role_changed', lower(target), t.role || ' -> ' || new_role);
  select * into c from public.communities where id = cid;
  begin
    perform public.emit_notification(lower(target), 'community_role_changed', '/communities/' || c.slug, 'community', cid::text, jsonb_build_object('detail', new_role));
  exception when others then null;
  end;
end $$;

create or replace function public.transfer_community_ownership(cid uuid, target text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.current_account_email();
begin
  if public.community_role(cid) is distinct from 'owner' then raise exception 'Only the owner can transfer ownership.' using errcode = '42501'; end if;
  if not exists (select 1 from public.community_members where community_id = cid and member_email = lower(target) and status = 'active') then raise exception 'Target must be an active member.'; end if;
  perform set_config('app.community_internal', 'on', true);
  update public.community_members set role = 'admin' where community_id = cid and member_email = me;
  update public.community_members set role = 'owner' where community_id = cid and member_email = lower(target);
  update public.communities set owner_email = lower(target) where id = cid;
  perform public.community_audit(cid, 'ownership_transferred', lower(target), null);
end $$;

-- ---------------------------------------------------------------- moderation
create or replace function public.moderate_member(cid uuid, target text, act text, hours integer default null, reason text default '')
returns void language plpgsql security definer set search_path = public as $$
declare me text := public.current_account_email(); my_role text := public.community_role(cid); t record; c public.communities%rowtype; verb text;
begin
  if my_role not in ('owner', 'admin', 'moderator') then raise exception 'Moderator access required.' using errcode = '42501'; end if;
  select * into t from public.community_members where community_id = cid and member_email = lower(target);
  if not found then raise exception 'Member not found.'; end if;
  if lower(target) = me then raise exception 'You cannot moderate yourself.'; end if;
  if public.role_rank(t.role) >= public.role_rank(my_role) then raise exception 'You cannot moderate someone of equal or higher role.' using errcode = '42501'; end if;
  select * into c from public.communities where id = cid;
  if act = 'warn' then verb := 'warned';
  elsif act = 'mute' then
    update public.community_members set muted_until = now() + make_interval(hours => greatest(coalesce(hours, 24), 1)) where community_id = cid and member_email = lower(target);
    verb := 'muted';
  elsif act = 'unmute' then
    update public.community_members set muted_until = null where community_id = cid and member_email = lower(target); verb := null;
  elsif act = 'remove' then
    delete from public.community_members where community_id = cid and member_email = lower(target); verb := 'removed';
  elsif act = 'ban' then
    update public.community_members set status = 'banned', role = 'member' where community_id = cid and member_email = lower(target); verb := 'banned';
  elsif act = 'unban' then
    delete from public.community_members where community_id = cid and member_email = lower(target); verb := null;
  else raise exception 'Unknown action.';
  end if;
  perform public.community_audit(cid, act, lower(target), reason);
  if verb is not null then
    begin
      perform public.emit_notification(lower(target), 'community_moderation', '/communities/' || c.slug, 'community', cid::text, jsonb_build_object('detail', verb));
    exception when others then null;
    end;
  end if;
end $$;

create or replace function public.delete_community_post(pid uuid, reason text default '') returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.current_account_email(); p public.community_posts%rowtype;
begin
  select * into p from public.community_posts where id = pid and deleted_at is null;
  if not found then return; end if;
  if p.author_email <> me and not public.is_community_mod(p.community_id) then raise exception 'Not allowed.' using errcode = '42501'; end if;
  update public.community_posts set deleted_at = now(), deleted_by = me where id = pid;
  if p.author_email <> me then perform public.community_audit(p.community_id, 'removed_post', p.author_email, reason); end if;
end $$;

create or replace function public.set_post_pinned(pid uuid, pin boolean) returns void
language plpgsql security definer set search_path = public as $$
declare p public.community_posts%rowtype;
begin
  select * into p from public.community_posts where id = pid;
  if not found or not public.is_community_mod(p.community_id) then raise exception 'Moderator access required.' using errcode = '42501'; end if;
  update public.community_posts set pinned = pin where id = pid;
  perform public.community_audit(p.community_id, case when pin then 'pinned_post' else 'unpinned_post' end, p.author_email, null);
end $$;

create or replace function public.report_community_content(cid uuid, ttype text, tid text, why text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.current_account_email();
begin
  if me is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if not public.can_read_community(cid) then raise exception 'Not allowed.' using errcode = '42501'; end if;
  insert into public.content_reports (reporter_email, target_type, target_id, reason, community_id) values (me, ttype, tid, why, cid);
  perform public.community_notify_mods(cid, 'community_report', '/communities/' || (select slug from public.communities where id = cid) || '?tab=manage');
end $$;

create or replace function public.appeal_community_action(cid uuid, why text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.current_account_email();
begin
  if not exists (select 1 from public.community_members where community_id = cid and member_email = me and (status = 'banned' or muted_until > now())) then
    raise exception 'There is nothing to appeal.';
  end if;
  insert into public.community_appeals (community_id, member_email, message) values (cid, me, why) on conflict do nothing;
  perform public.community_audit(cid, 'appeal_filed', me, why);
  begin
    perform public.community_notify_mods(cid, 'community_appeal', '/communities/' || (select slug from public.communities where id = cid) || '?tab=manage');
  exception when others then null;
  end;
end $$;

create or replace function public.decide_community_appeal(aid uuid, approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare a public.community_appeals%rowtype; c public.communities%rowtype;
begin
  select * into a from public.community_appeals where id = aid and status = 'pending';
  if not found then raise exception 'Appeal not found.'; end if;
  if public.community_role(a.community_id) not in ('owner', 'admin') then raise exception 'Admin access required.' using errcode = '42501'; end if;
  update public.community_appeals set status = case when approve then 'approved' else 'rejected' end, decided_by = public.current_account_email() where id = aid;
  if approve then
    update public.community_members set muted_until = null where community_id = a.community_id and member_email = a.member_email and status = 'active';
    delete from public.community_members where community_id = a.community_id and member_email = a.member_email and status = 'banned';
  end if;
  perform public.community_audit(a.community_id, 'appeal_decided', a.member_email, case when approve then 'approved' else 'rejected' end);
  select * into c from public.communities where id = a.community_id;
  begin
    perform public.emit_notification(a.member_email, 'community_appeal_decided', '/communities/' || c.slug, 'community', c.id::text, jsonb_build_object('detail', case when approve then 'approved' else 'declined' end));
  exception when others then null;
  end;
end $$;

-- ------------------------------------------------- platform staff oversight
create or replace function public.staff_set_community_status(cid uuid, new_status text, why text default '') returns void
language plpgsql security definer set search_path = public as $$
declare c public.communities%rowtype;
begin
  if not public.is_platform_staff() then raise exception 'Platform staff only.' using errcode = '42501'; end if;
  if new_status not in ('active', 'suspended') then raise exception 'Invalid status.'; end if;
  perform set_config('app.community_internal', 'on', true);
  update public.communities set status = new_status where id = cid returning * into c;
  perform public.community_audit(cid, 'staff_' || new_status, null, why);
end $$;

create or replace function public.staff_remove_community_post(pid uuid, why text default '') returns void
language plpgsql security definer set search_path = public as $$
declare p public.community_posts%rowtype;
begin
  if not public.is_platform_staff() then raise exception 'Platform staff only.' using errcode = '42501'; end if;
  select * into p from public.community_posts where id = pid;
  update public.community_posts set deleted_at = now(), deleted_by = 'platform-staff' where id = pid;
  if found then perform public.community_audit(p.community_id, 'staff_removed_post', p.author_email, why); end if;
end $$;

-- ------------------------------------------------------------------- stats
create or replace function public.community_counts()
returns table (community_id uuid, members integer, posts integer)
language sql stable security definer set search_path = public as $$
  select c.id,
    (select count(*)::int from public.community_members m where m.community_id = c.id and m.status = 'active'),
    (select count(*)::int from public.community_posts p where p.community_id = c.id and p.deleted_at is null)
  from public.communities c
  where public.is_platform_staff() or c.owner_email = public.current_account_email()
     or (c.status = 'active' and (c.privacy in ('public', 'private') or public.community_role(c.id) is not null))
$$;
grant execute on function public.community_counts() to authenticated;

-- --------------------------------------------- group chat membership sync
create or replace function public.trg_sync_group_conversation() returns trigger language plpgsql security definer set search_path = public as $$
declare cid uuid; mail text; keep boolean;
begin
  if tg_op = 'DELETE' then cid := old.community_id; mail := old.member_email; keep := false;
  else cid := new.community_id; mail := new.member_email; keep := (new.status = 'active'); end if;
  if exists (select 1 from public.communities where id = cid and kind = 'group') then
    if keep then
      insert into public.conversation_participants (conversation_id, participant_email) values ('community:' || cid, mail) on conflict do nothing;
    else
      delete from public.conversation_participants where conversation_id = 'community:' || cid and participant_email = mail;
    end if;
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists trg_sync_group_conversation on public.community_members;
create trigger trg_sync_group_conversation after insert or update or delete on public.community_members for each row execute function public.trg_sync_group_conversation();

-- Group-chat messages link back to the community, not "?with=<sender>".
create or replace function public.trg_notify_message() returns trigger language plpgsql security definer set search_path = public as $$
declare p record; link text; grp uuid;
begin
  begin
    if new.deleted_at is null then
      if new.conversation_id like 'community:%' then
        grp := substring(new.conversation_id from 11)::uuid;
        link := public.target_link('community', grp::text) || '?tab=chat';
      else
        link := '/messages?with=' || new.sender_email;
      end if;
      for p in select participant_email from conversation_participants where conversation_id = new.conversation_id and participant_email <> new.sender_email loop
        perform public.emit_notification(p.participant_email, 'message_new', link, 'conversation', new.conversation_id);
      end loop;
    end if;
  exception when others then null;
  end;
  return new;
end $$;

-- Announcements notify every active member.
create or replace function public.trg_notify_community_post() returns trigger language plpgsql security definer set search_path = public as $$
declare m record;
begin
  begin
    if new.kind = 'announcement' then
      for m in select member_email from community_members where community_id = new.community_id and status = 'active' and member_email <> new.author_email loop
        perform public.emit_notification(m.member_email, 'community_announcement', public.target_link('community_post', new.id::text), 'community', new.community_id::text,
          jsonb_build_object('detail', left(new.body, 80)));
      end loop;
    end if;
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists trg_notify_community_post on public.community_posts;
create trigger trg_notify_community_post after insert on public.community_posts for each row execute function public.trg_notify_community_post();

-- Staff suspension tells the owner.
create or replace function public.trg_notify_community_suspension() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'suspended' and old.status <> 'suspended' then
    insert into public.notifications (recipient_email, category, text, deep_link, event_type, actor_email, target_type, target_id, actors, group_count)
    values (new.owner_email, 'community', 'The community "' || new.name || '" was suspended by PROFILE moderators.', '/communities/' || new.slug,
            'community_suspended', null, 'community', new.id::text, '{}', 1);
  end if;
  return new;
end $$;
drop trigger if exists trg_notify_community_suspension on public.communities;
create trigger trg_notify_community_suspension after update on public.communities for each row execute function public.trg_notify_community_suspension();

-- ------------------------------------------------- media (avatar / cover)
create or replace function public.storage_community_id(object_name text) returns uuid
language sql immutable as $$
  select case when (storage.foldername(object_name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then ((storage.foldername(object_name))[1])::uuid end
$$;
insert into storage.buckets (id, name, public, file_size_limit)
values ('community-media', 'community-media', false, 5242880) on conflict (id) do nothing;
drop policy if exists community_media_insert on storage.objects;
create policy community_media_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'community-media' and public.community_role(public.storage_community_id(name)) in ('owner', 'admin')
);
drop policy if exists community_media_delete on storage.objects;
create policy community_media_delete on storage.objects for delete to authenticated using (
  bucket_id = 'community-media' and public.community_role(public.storage_community_id(name)) in ('owner', 'admin')
);
drop policy if exists community_media_select on storage.objects;
create policy community_media_select on storage.objects for select to authenticated using (
  bucket_id = 'community-media' and exists (select 1 from public.communities c where c.id = public.storage_community_id(name))
);

-- ------------------------------------------------- execute grants + realtime
do $$
declare f text;
begin
  foreach f in array array[
    'create_community(text,text,text,text,text,text)', 'join_community(uuid)', 'decide_join_request(uuid,boolean)',
    'invite_to_community(uuid,text)', 'respond_community_invite(uuid,boolean)', 'leave_community(uuid)', 'delete_community(uuid)',
    'set_member_role(uuid,text,text)', 'transfer_community_ownership(uuid,text)', 'moderate_member(uuid,text,text,integer,text)',
    'delete_community_post(uuid,text)', 'set_post_pinned(uuid,boolean)', 'report_community_content(uuid,text,text,text)',
    'appeal_community_action(uuid,text)', 'decide_community_appeal(uuid,boolean)',
    'staff_set_community_status(uuid,text,text)', 'staff_remove_community_post(uuid,text)'
  ] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

do $$
declare t text;
begin
  foreach t in array array['communities', 'community_members', 'community_posts', 'community_join_requests', 'community_invites', 'community_appeals', 'community_audit_log']
  loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;


-- ==================================================================
-- 0012_recommendation_feedback.sql
-- ==================================================================
-- Phase 5 — recommendation feedback loop. The engine itself is deterministic
-- client-side code over data the viewer is already allowed to read; this table
-- only records what the viewer did with each suggestion (dismissed / acted) so
-- the ranker can stop repeating dismissed items and weight kinds they act on.
create table if not exists public.recommendation_feedback (
  user_email text not null references public.accounts(email) on delete cascade,
  rec_key text not null check (char_length(rec_key) <= 200),
  kind text not null,
  action text not null check (action in ('dismissed', 'acted')),
  created_at timestamptz not null default now(),
  primary key (user_email, rec_key, action)
);
alter table public.recommendation_feedback enable row level security;
drop policy if exists recommendation_feedback_own on public.recommendation_feedback;
create policy recommendation_feedback_own on public.recommendation_feedback for all
  using (user_email = public.current_account_email()) with check (user_email = public.current_account_email());


-- ==================================================================
-- 0013_kyc.sql
-- ==================================================================
-- Phase 6 — KYC capture. A real, server-side submission (the old verification
-- request store was browser-local, so staff could never see it) with the
-- document images held in the existing private media bucket under the
-- 'credential' target. Human review only: liveness / face-match needs a
-- third-party vendor this project doesn't have, so liveness_status is always
-- 'pending_vendor' and is never faked.

create table if not exists public.kyc_submissions (
  id uuid primary key default gen_random_uuid(),
  user_email text not null references public.accounts(email) on delete cascade,
  document_type text not null check (document_type in ('national_id', 'passport', 'drivers_licence', 'residence_permit', 'other')),
  -- What on-device OCR read and the user then confirmed/edited (never trusted by itself).
  extracted jsonb not null default '{}'::jsonb,
  front_asset uuid references public.media_assets(id) on delete set null,
  back_asset uuid references public.media_assets(id) on delete set null,
  selfie_asset uuid references public.media_assets(id) on delete set null,
  liveness_status text not null default 'pending_vendor' check (liveness_status in ('pending_vendor', 'passed', 'failed')),
  status text not null default 'submitted' check (status in ('submitted', 'in_review', 'approved', 'rejected')),
  reviewer_note text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists kyc_one_open_per_user on public.kyc_submissions (user_email) where status in ('submitted', 'in_review');
create index if not exists kyc_status_idx on public.kyc_submissions (status, created_at);
alter table public.kyc_submissions enable row level security;

drop policy if exists kyc_select on public.kyc_submissions;
create policy kyc_select on public.kyc_submissions for select using (user_email = public.current_account_email() or public.is_platform_staff());

-- A user may only file a fresh, unreviewed submission that references their own images.
drop policy if exists kyc_insert_own on public.kyc_submissions;
create policy kyc_insert_own on public.kyc_submissions for insert with check (
  user_email = public.current_account_email()
  and status = 'submitted' and liveness_status = 'pending_vendor' and reviewed_by is null and reviewer_note is null
  and (front_asset is null or exists (select 1 from public.media_assets m where m.id = front_asset and m.owner_email = public.current_account_email()))
  and (back_asset is null or exists (select 1 from public.media_assets m where m.id = back_asset and m.owner_email = public.current_account_email()))
  and (selfie_asset is null or exists (select 1 from public.media_assets m where m.id = selfie_asset and m.owner_email = public.current_account_email()))
);
-- No update/delete policy: decisions only happen through staff_review_kyc().

-- Staff reviewers can view the images attached to a submission (the activity-media
-- storage policy inherits this through its EXISTS on media_assets).
drop policy if exists media_assets_select_via_target on public.media_assets;
create policy media_assets_select_via_target on public.media_assets for select using (
  (target_type = 'activity' and exists (
    select 1 from public.activities a
    where a.id::text = media_assets.target_id
      and (
        a.visibility = 'public'
        or a.owner_email = current_account_email()
        or (a.visibility = 'connections_only' and exists (
          select 1 from public.connections c
          where c.status = 'accepted'
            and ((c.requester_email = a.owner_email and c.recipient_email = current_account_email())
              or (c.recipient_email = a.owner_email and c.requester_email = current_account_email()))
        ))
      )
  ))
  or (target_type = 'credential' and owner_email = current_account_email())
  or (target_type = 'credential' and public.is_platform_staff() and exists (
    select 1 from public.kyc_submissions k where k.id::text = media_assets.target_id
  ))
);

create or replace function public.staff_review_kyc(kid uuid, decision text, note text default '')
returns void language plpgsql security definer set search_path = public as $$
declare role_name text;
begin
  select pa.role into role_name from public.platform_admins pa where pa.id = auth.uid() and pa.status = 'active';
  if role_name is null or role_name not in ('super_administrator', 'admin', 'verification_officer', 'compliance_officer') then
    raise exception 'Verification review access required.' using errcode = '42501';
  end if;
  if decision not in ('in_review', 'approved', 'rejected') then raise exception 'Invalid decision.'; end if;
  if decision = 'rejected' and length(trim(coalesce(note, ''))) < 3 then raise exception 'Give the applicant a reason.'; end if;
  update public.kyc_submissions
     set status = decision, reviewer_note = nullif(trim(note), ''), reviewed_by = auth.uid(), reviewed_at = now()
   where id = kid and status in ('submitted', 'in_review');
  if not found then raise exception 'Submission not found or already decided.'; end if;
end $$;
revoke all on function public.staff_review_kyc(uuid, text, text) from public;
grant execute on function public.staff_review_kyc(uuid, text, text) to authenticated;

-- Tell the applicant when a decision is made (system-originated, so it bypasses
-- the actor-based engine; text is fixed server-side).
create or replace function public.trg_notify_kyc() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('approved', 'rejected') and old.status <> new.status then
    insert into public.notifications (recipient_email, category, text, deep_link, event_type, actor_email, target_type, target_id, actors, group_count)
    values (new.user_email, 'verification',
            case when new.status = 'approved' then 'Your identity verification was approved.'
                 else 'Your identity verification was not approved' || coalesce(': ' || new.reviewer_note, '.') end,
            '/trust-passport', 'kyc_decision', null, 'kyc', new.id::text, '{}', 1);
  end if;
  return new;
end $$;
drop trigger if exists trg_notify_kyc on public.kyc_submissions;
create trigger trg_notify_kyc after update on public.kyc_submissions for each row execute function public.trg_notify_kyc();

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'kyc_submissions') then
    alter publication supabase_realtime add table public.kyc_submissions;
  end if;
end $$;


-- ==================================================================
-- 0014_account_images.sql
-- ==================================================================
-- Canonical avatar + cover: one server-side source of truth on the account row,
-- readable by every user/device (replaces the per-browser localStorage store).
alter table public.accounts add column if not exists avatar_url text;
alter table public.accounts add column if not exists cover_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('account-images', 'account-images', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- Path convention: `{auth.uid}/{avatar|cover}-{timestamp}.{ext}`; only the owner may write under their own folder.
do $$
begin
  create policy account_images_insert_own on storage.objects for insert to authenticated
    with check (bucket_id = 'account-images' and (storage.foldername(name))[1] = auth.uid()::text);
exception when duplicate_object then null; end $$;
do $$
begin
  create policy account_images_delete_own on storage.objects for delete to authenticated
    using (bucket_id = 'account-images' and (storage.foldername(name))[1] = auth.uid()::text);
exception when duplicate_object then null; end $$;
do $$
begin
  create policy account_images_select_all on storage.objects for select
    using (bucket_id = 'account-images');
exception when duplicate_object then null; end $$;


-- ==================================================================
-- 0015_data_requests.sql
-- ==================================================================
-- Data-rights requests: correction, consent withdrawal, appeals and account deletion are recorded as
-- auditable requests the user can track and platform admins can action. Users can create and read their own
-- requests; only a super admin can change one (status transitions are an admin action, never client-side).
create table if not exists public.data_requests (
  id uuid primary key default gen_random_uuid(),
  user_email text not null references public.accounts(email) on delete cascade,
  kind text not null check (kind in ('correction', 'withdraw_consent', 'appeal', 'delete')),
  details text,
  status text not null default 'submitted' check (status in ('submitted', 'in_review', 'completed', 'declined')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists data_requests_user_idx on public.data_requests (user_email, created_at desc);

alter table public.data_requests enable row level security;

drop policy if exists data_requests_select on public.data_requests;
create policy data_requests_select on public.data_requests
  for select using (user_email = public.current_account_email() or public.is_super_admin());

drop policy if exists data_requests_insert_own on public.data_requests;
create policy data_requests_insert_own on public.data_requests
  for insert with check (user_email = public.current_account_email() and status = 'submitted' and resolved_at is null);

drop policy if exists data_requests_update_admin on public.data_requests;
create policy data_requests_update_admin on public.data_requests
  for update using (public.is_super_admin());


-- ==================================================================
-- 0016_data_request_review.sql
-- ==================================================================
-- Staff review of data-rights requests. Decisions only happen through staff_resolve_data_request()
-- (role-checked, audited with the reviewer and time); there is no direct update policy.
alter table public.data_requests add column if not exists reviewer_note text;
alter table public.data_requests add column if not exists reviewed_by uuid;

create or replace function public.can_review_data_requests()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.platform_admins pa
    where pa.id = auth.uid() and pa.status = 'active'
      and pa.role in ('super_administrator', 'admin', 'compliance_officer')
  );
$$;

drop policy if exists data_requests_select on public.data_requests;
create policy data_requests_select on public.data_requests
  for select using (user_email = public.current_account_email() or public.can_review_data_requests());

drop policy if exists data_requests_update_admin on public.data_requests;

create or replace function public.staff_resolve_data_request(rid uuid, decision text, note text default '')
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_review_data_requests() then
    raise exception 'Data-request review access required.' using errcode = '42501';
  end if;
  if decision not in ('in_review', 'completed', 'declined') then raise exception 'Invalid decision.'; end if;
  if decision = 'declined' and length(trim(coalesce(note, ''))) < 3 then raise exception 'Give the requester a reason.'; end if;
  update public.data_requests
     set status = decision,
         reviewer_note = nullif(trim(note), ''),
         reviewed_by = auth.uid(),
         resolved_at = case when decision in ('completed', 'declined') then now() else null end
   where id = rid and status in ('submitted', 'in_review');
  if not found then raise exception 'Request not found or already decided.'; end if;
end $$;
revoke all on function public.staff_resolve_data_request(uuid, text, text) from public;
grant execute on function public.staff_resolve_data_request(uuid, text, text) to authenticated;

-- Tell the requester when a decision is made (system-originated, fixed text).
create or replace function public.trg_notify_data_request() returns trigger language plpgsql security definer set search_path = public as $$
declare label text;
begin
  if new.status in ('completed', 'declined') and old.status <> new.status then
    label := case new.kind
      when 'correction' then 'correction request'
      when 'withdraw_consent' then 'consent withdrawal'
      when 'appeal' then 'appeal'
      else 'account deletion request' end;
    insert into public.notifications (recipient_email, category, text, deep_link, event_type, actor_email, target_type, target_id, actors, group_count)
    values (new.user_email, 'system',
            case when new.status = 'completed' then 'Your ' || label || ' was completed.'
                 else 'Your ' || label || ' was declined' || coalesce(': ' || new.reviewer_note, '.') end,
            '/settings?tab=data-rights', 'data_request_decision', null, 'data_request', new.id::text, '{}', 1);
  end if;
  return new;
end $$;
drop trigger if exists trg_notify_data_request on public.data_requests;
create trigger trg_notify_data_request after update on public.data_requests for each row execute function public.trg_notify_data_request();


-- ==================================================================
-- 0017_verification_requests.sql
-- ==================================================================
-- Verification requests: a person asks a named institution/authority to confirm a record. Server-side,
-- cross-user: the owner files it, the named institution (a registered organisation account) sees it in
-- its inbox and decides, every transition is audited, and the owner is told. Decisions only happen through
-- institution_set_verification_status() / staff_decide_verification_request(); there is no update policy.

create table if not exists public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  owner_email text not null references public.accounts(email) on delete cascade,
  module_key text not null check (module_key in ('identity', 'academic', 'employment', 'professional_licence', 'trade_competence', 'certification', 'custom')),
  module_name text not null,
  identifier_value text not null,
  issuer_name text not null,
  -- The registered organisation account this was addressed to; null when the named issuer isn't on PROFILE
  -- (those requests go to PROFILE staff instead).
  issuer_email text references public.accounts(email) on delete set null,
  document_media_asset_id uuid references public.media_assets(id) on delete set null,
  document_copyright_id text,
  status text not null default 'submitted' check (status in ('submitted', 'received', 'institution_notified', 'under_review', 'approved', 'verified', 'rejected')),
  decision_note text,
  decided_by text,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists verification_requests_owner_idx on public.verification_requests (owner_email, created_at desc);
create index if not exists verification_requests_issuer_idx on public.verification_requests (issuer_email, status);

create table if not exists public.verification_request_events (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.verification_requests(id) on delete cascade,
  actor_email text,
  from_status text,
  to_status text not null,
  note text,
  at timestamptz not null default now()
);
create index if not exists verification_request_events_idx on public.verification_request_events (request_id, at);

alter table public.verification_requests enable row level security;
alter table public.verification_request_events enable row level security;

drop policy if exists vr_select on public.verification_requests;
create policy vr_select on public.verification_requests for select using (
  owner_email = public.current_account_email()
  or issuer_email = public.current_account_email()
  or public.is_platform_staff()
);

drop policy if exists vr_insert_own on public.verification_requests;
create policy vr_insert_own on public.verification_requests for insert with check (
  owner_email = public.current_account_email()
  and status = 'submitted' and decision_note is null and decided_by is null and decided_at is null
  and (issuer_email is null or (
    issuer_email <> owner_email
    and exists (select 1 from public.accounts a where a.email = issuer_email and a.account_type = 'organisation')
  ))
  and (document_media_asset_id is null or exists (
    select 1 from public.media_assets m where m.id = document_media_asset_id and m.owner_email = public.current_account_email()
  ))
);

drop policy if exists vre_select on public.verification_request_events;
create policy vre_select on public.verification_request_events for select using (
  exists (
    select 1 from public.verification_requests r
    where r.id = request_id
      and (r.owner_email = public.current_account_email() or r.issuer_email = public.current_account_email() or public.is_platform_staff())
  )
);

-- The addressed institution can open the supporting document the requester attached (and only that one).
drop policy if exists media_assets_select_via_target on public.media_assets;
create policy media_assets_select_via_target on public.media_assets for select using (
  (target_type = 'activity' and exists (
    select 1 from public.activities a
    where a.id::text = media_assets.target_id
      and (
        a.visibility = 'public'
        or a.owner_email = current_account_email()
        or (a.visibility = 'connections_only' and exists (
          select 1 from public.connections c
          where c.status = 'accepted'
            and ((c.requester_email = a.owner_email and c.recipient_email = current_account_email())
              or (c.recipient_email = a.owner_email and c.requester_email = current_account_email()))
        ))
      )
  ))
  or (target_type = 'credential' and owner_email = current_account_email())
  or (target_type = 'credential' and public.is_platform_staff() and exists (
    select 1 from public.kyc_submissions k where k.id::text = media_assets.target_id
  ))
  or (target_type = 'credential' and exists (
    select 1 from public.verification_requests v
    where v.document_media_asset_id = media_assets.id
      and (v.issuer_email = current_account_email() or public.is_platform_staff())
  ))
);

-- Shared transition rules. Open states move forward; 'rejected' needs a reason; verified/rejected are final.
create or replace function public.apply_verification_decision(rid uuid, new_status text, note text, actor text, actor_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare cur text;
begin
  if new_status not in ('received', 'institution_notified', 'under_review', 'approved', 'verified', 'rejected') then
    raise exception 'Invalid status.';
  end if;
  select status into cur from public.verification_requests where id = rid for update;
  if cur is null then raise exception 'Request not found.'; end if;
  if cur in ('verified', 'rejected') then raise exception 'This request has already been decided.'; end if;
  if new_status = 'rejected' and length(trim(coalesce(note, ''))) < 3 then raise exception 'Give the person a reason.'; end if;
  update public.verification_requests
     set status = new_status,
         decision_note = case when new_status in ('verified', 'rejected', 'approved') then nullif(trim(note), '') else decision_note end,
         decided_by = case when new_status in ('verified', 'rejected') then actor else decided_by end,
         decided_at = case when new_status in ('verified', 'rejected') then now() else decided_at end,
         updated_at = now()
   where id = rid;
  insert into public.verification_request_events (request_id, actor_email, from_status, to_status, note)
  values (rid, actor, cur, new_status, nullif(trim(note), ''));
end $$;
revoke all on function public.apply_verification_decision(uuid, text, text, text, uuid) from public;

-- The addressed institution decides. Confirming (approved/verified) is limited to organisations PROFILE has
-- itself vetted; an unvetted organisation can acknowledge and review but not confirm.
create or replace function public.institution_set_verification_status(rid uuid, new_status text, note text default '')
returns void language plpgsql security definer set search_path = public as $$
declare me text := public.current_account_email(); acct public.accounts%rowtype;
begin
  select * into acct from public.accounts where email = me;
  if acct.id is null or acct.account_type <> 'organisation' then raise exception 'Organisation access required.' using errcode = '42501'; end if;
  if acct.org_role is not null and acct.org_role not in ('super_admin', 'admin', 'verification_officer', 'credential_manager', 'compliance_officer') then
    raise exception 'Your organisation role cannot decide verification requests.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.verification_requests where id = rid and issuer_email = me) then
    raise exception 'This request was not addressed to your organisation.' using errcode = '42501';
  end if;
  if new_status in ('approved', 'verified') and coalesce(acct.registry_level, 'user_submitted') not in ('verified', 'recognized') then
    raise exception 'Your organisation must be verified by PROFILE before it can confirm records.' using errcode = '42501';
  end if;
  perform public.apply_verification_decision(rid, new_status, note, me, acct.id);
end $$;
revoke all on function public.institution_set_verification_status(uuid, text, text) from public;
grant execute on function public.institution_set_verification_status(uuid, text, text) to authenticated;

-- PROFILE staff decide requests whose issuer isn't a registered organisation.
create or replace function public.staff_decide_verification_request(rid uuid, new_status text, note text default '')
returns void language plpgsql security definer set search_path = public as $$
declare role_name text;
begin
  select pa.role into role_name from public.platform_admins pa where pa.id = auth.uid() and pa.status = 'active';
  if role_name is null or role_name not in ('super_administrator', 'admin', 'verification_officer', 'compliance_officer') then
    raise exception 'Verification review access required.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.verification_requests where id = rid and issuer_email is null) then
    raise exception 'Only requests with no registered institution can be decided by staff.' using errcode = '42501';
  end if;
  perform public.apply_verification_decision(rid, new_status, note, (select email from public.platform_admins where id = auth.uid()), auth.uid());
end $$;
revoke all on function public.staff_decide_verification_request(uuid, text, text) from public;
grant execute on function public.staff_decide_verification_request(uuid, text, text) to authenticated;

-- Notifications (system-originated, fixed text): the institution is told of a new request, the owner of each decision.
create or replace function public.trg_notify_verification() returns trigger language plpgsql security definer set search_path = public as $$
declare link text; who text;
begin
  if tg_op = 'INSERT' then
    if new.issuer_email is not null then
      select coalesce(a.preferred_display_name, a.legal_name) into who from public.accounts a where a.email = new.owner_email;
      select case
               when a.org_type in ('University', 'Polytechnic', 'College', 'School', 'Research Institute', 'Certification Authority') then '/institution/me'
               when a.org_type in ('Government Ministry', 'Government Agency', 'Regulatory Authority', 'Licensing Board', 'Professional Council') then '/government/me'
               else '/verification-inbox' end
        into link from public.accounts a where a.email = new.issuer_email;
      insert into public.notifications (recipient_email, category, text, deep_link, event_type, actor_email, target_type, target_id, actors, group_count)
      values (new.issuer_email, 'verification', coalesce(who, 'Someone') || ' asked you to confirm: ' || new.module_name, coalesce(link, '/verification-inbox'),
              'verification_requested', null, 'verification_request', new.id::text, '{}', 1);
    end if;
  elsif new.status <> old.status then
    insert into public.notifications (recipient_email, category, text, deep_link, event_type, actor_email, target_type, target_id, actors, group_count)
    values (new.owner_email, 'verification',
            case new.status
              when 'verified' then 'Your ' || new.module_name || ' was confirmed by ' || new.issuer_name || '.'
              when 'rejected' then 'Your ' || new.module_name || ' request was not confirmed' || coalesce(': ' || new.decision_note, '.')
              when 'under_review' then new.issuer_name || ' is reviewing your ' || new.module_name || '.'
              when 'approved' then new.issuer_name || ' approved your ' || new.module_name || ' — final confirmation is next.'
              else new.issuer_name || ' received your ' || new.module_name || ' request.' end,
            '/trust-passport', 'verification_update', null, 'verification_request', new.id::text, '{}', 1);
  end if;
  return new;
end $$;
drop trigger if exists trg_notify_verification_ins on public.verification_requests;
create trigger trg_notify_verification_ins after insert on public.verification_requests for each row execute function public.trg_notify_verification();
drop trigger if exists trg_notify_verification_upd on public.verification_requests;
create trigger trg_notify_verification_upd after update on public.verification_requests for each row execute function public.trg_notify_verification();

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'verification_requests') then
    alter publication supabase_realtime add table public.verification_requests;
  end if;
end $$;


-- ==================================================================
-- 0018_disputes.sql
-- ==================================================================
-- Disputes & appeals: a person disputes a decision (a rejected verification, a trust-score change, a moderation
-- action...). Server-side so a reviewer actually sees it. Users file and read their own; only reviewers
-- (super administrator, admin, compliance officer) decide, through staff_resolve_dispute(), which records who and when.
create table if not exists public.disputes (
  id uuid primary key default gen_random_uuid(),
  owner_email text not null references public.accounts(email) on delete cascade,
  dispute_type text not null check (dispute_type in ('verification_decision', 'trust_score_change', 'recruiter_filter_exclusion', 'moderation_action', 'institutional_rejection')),
  target_id text not null default 'unspecified',
  reason text not null check (length(trim(reason)) >= 3),
  evidence_asset_ids uuid[] not null default '{}',
  status text not null default 'submitted' check (status in ('submitted', 'under_review', 'upheld', 'corrected', 'removed', 'escalated', 'independent_review')),
  reviewer_note text,
  reviewed_by uuid,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists disputes_owner_idx on public.disputes (owner_email, created_at desc);
create index if not exists disputes_status_idx on public.disputes (status, created_at);

alter table public.disputes enable row level security;

drop policy if exists disputes_select on public.disputes;
create policy disputes_select on public.disputes for select using (owner_email = public.current_account_email() or public.can_review_data_requests());

drop policy if exists disputes_insert_own on public.disputes;
create policy disputes_insert_own on public.disputes for insert with check (
  owner_email = public.current_account_email()
  and status = 'submitted' and reviewer_note is null and reviewed_by is null and resolved_at is null
  and not exists (
    select 1 from unnest(evidence_asset_ids) a
    where not exists (select 1 from public.media_assets m where m.id = a and m.owner_email = public.current_account_email())
  )
);

-- Reviewers can open the evidence attached to a dispute.
drop policy if exists media_assets_select_via_target on public.media_assets;
create policy media_assets_select_via_target on public.media_assets for select using (
  (target_type = 'activity' and exists (
    select 1 from public.activities a
    where a.id::text = media_assets.target_id
      and (
        a.visibility = 'public'
        or a.owner_email = current_account_email()
        or (a.visibility = 'connections_only' and exists (
          select 1 from public.connections c
          where c.status = 'accepted'
            and ((c.requester_email = a.owner_email and c.recipient_email = current_account_email())
              or (c.recipient_email = a.owner_email and c.requester_email = current_account_email()))
        ))
      )
  ))
  or (target_type = 'credential' and owner_email = current_account_email())
  or (target_type = 'credential' and public.is_platform_staff() and exists (
    select 1 from public.kyc_submissions k where k.id::text = media_assets.target_id
  ))
  or (target_type = 'credential' and exists (
    select 1 from public.verification_requests v
    where v.document_media_asset_id = media_assets.id
      and (v.issuer_email = current_account_email() or public.is_platform_staff())
  ))
  or (target_type = 'credential' and public.can_review_data_requests() and exists (
    select 1 from public.disputes d where media_assets.id = any (d.evidence_asset_ids)
  ))
);

create or replace function public.staff_resolve_dispute(did uuid, decision text, note text default '')
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_review_data_requests() then
    raise exception 'Dispute review access required.' using errcode = '42501';
  end if;
  if decision not in ('under_review', 'upheld', 'corrected', 'removed', 'escalated', 'independent_review') then
    raise exception 'Invalid decision.';
  end if;
  if decision in ('upheld', 'corrected', 'removed') and length(trim(coalesce(note, ''))) < 3 then
    raise exception 'Give the person a written outcome.';
  end if;
  update public.disputes
     set status = decision,
         reviewer_note = coalesce(nullif(trim(note), ''), reviewer_note),
         reviewed_by = auth.uid(),
         resolved_at = case when decision in ('upheld', 'corrected', 'removed') then now() else null end
   where id = did and status not in ('upheld', 'corrected', 'removed');
  if not found then raise exception 'Dispute not found or already decided.'; end if;
end $$;
revoke all on function public.staff_resolve_dispute(uuid, text, text) from public;
grant execute on function public.staff_resolve_dispute(uuid, text, text) to authenticated;

create or replace function public.trg_notify_dispute() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status <> old.status then
    insert into public.notifications (recipient_email, category, text, deep_link, event_type, actor_email, target_type, target_id, actors, group_count)
    values (new.owner_email, 'system',
            case new.status
              when 'under_review' then 'A reviewer is now looking at your dispute.'
              when 'upheld' then 'Your dispute outcome: the original decision was upheld' || coalesce(' — ' || new.reviewer_note, '.')
              when 'corrected' then 'Your dispute outcome: the decision was corrected' || coalesce(' — ' || new.reviewer_note, '.')
              when 'removed' then 'Your dispute outcome: the decision was removed' || coalesce(' — ' || new.reviewer_note, '.')
              when 'escalated' then 'Your dispute was escalated for further review.'
              else 'Your dispute was passed to an independent reviewer.' end,
            '/disputes/new', 'dispute_update', null, 'dispute', new.id::text, '{}', 1);
  end if;
  return new;
end $$;
drop trigger if exists trg_notify_dispute on public.disputes;
create trigger trg_notify_dispute after update on public.disputes for each row execute function public.trg_notify_dispute();

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'disputes') then
    alter publication supabase_realtime add table public.disputes;
  end if;
end $$;


-- ==================================================================
-- 0019_profile_visibility.sql
-- ==================================================================
-- Profile visibility, enforced by the database.
--   private       only the owner, people they are connected with, people they have a conversation with, and PROFILE staff
--   discoverable  additionally every organisation PROFILE has verified (recruiters, institutions)
--   public        everyone, including signed-out visitors
-- The account row (and therefore search, the people directory and the profile page) and the person's public
-- activity are filtered by this, so no client can see more than the setting allows.
-- Existing accounts keep today's behaviour (public); the sign-up flow chooses 'private' for new individuals.

alter table public.accounts add column if not exists profile_visibility text not null default 'public'
  check (profile_visibility in ('private', 'discoverable', 'public'));

create or replace function public.can_see_account(target text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.accounts a
    where a.email = lower(target)
      and (
        a.profile_visibility = 'public'
        or a.email = public.current_account_email()
        or public.is_platform_staff()
        or (
          a.profile_visibility = 'discoverable'
          and exists (
            select 1 from public.accounts v
            where v.email = public.current_account_email()
              and v.account_type = 'organisation'
              and v.registry_level in ('verified', 'recognized')
          )
        )
        or public.are_connected(a.email, public.current_account_email())
        or exists (
          select 1
          from public.conversation_participants p1
          join public.conversation_participants p2 on p1.conversation_id = p2.conversation_id
          where p1.participant_email = a.email and p2.participant_email = public.current_account_email()
        )
      )
  )
$$;

drop policy if exists accounts_select_all on public.accounts;
drop policy if exists accounts_select on public.accounts;
create policy accounts_select on public.accounts for select using (public.can_see_account(email));

-- A person's activity is only as visible as the person is.
drop policy if exists activities_select on public.activities;
create policy activities_select on public.activities for select using (
  owner_email = public.current_account_email()
  or (
    public.can_see_account(owner_email)
    and (visibility = 'public' or (visibility = 'connections_only' and public.are_connected(owner_email, public.current_account_email())))
  )
);

-- An account may edit its own details but must not promote itself: only PROFILE staff change an organisation's registry level.
create or replace function public.guard_account_privileged_columns() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.registry_level is distinct from old.registry_level and not public.is_platform_staff() and auth.uid() is not null and auth.role() <> 'service_role' then
    raise exception 'Only PROFILE staff can change an organisation''s verification level.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_account_privileged on public.accounts;
create trigger trg_guard_account_privileged before update on public.accounts for each row execute function public.guard_account_privileged_columns();


-- ==================================================================
-- 0020_admin_telemetry.sql
-- ==================================================================
-- Admin telemetry: a real AI decision log (every AI output that touched a user, reviewable by staff) and a single
-- staff-only function that summarises the platform for Mission Control. Both are limited to reviewers
-- (super administrator, admin, compliance officer) by public.can_review_data_requests().

create table if not exists public.ai_decision_log (
  id uuid primary key default gen_random_uuid(),
  surface text not null check (surface in ('advisor', 'copilot', 'cover_letter', 'opportunity_match')),
  output text not null check (length(output) <= 4000),
  data_accessed text[] not null default '{}',
  user_email text not null references public.accounts(email) on delete cascade,
  review_status text not null default 'unreviewed' check (review_status in ('unreviewed', 'reviewed', 'flagged')),
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists ai_decision_log_created_idx on public.ai_decision_log (created_at desc);
create index if not exists ai_decision_log_status_idx on public.ai_decision_log (review_status);

alter table public.ai_decision_log enable row level security;

drop policy if exists ai_log_select on public.ai_decision_log;
create policy ai_log_select on public.ai_decision_log for select using (user_email = public.current_account_email() or public.can_review_data_requests());

drop policy if exists ai_log_insert_own on public.ai_decision_log;
create policy ai_log_insert_own on public.ai_decision_log for insert with check (
  user_email = public.current_account_email() and review_status = 'unreviewed' and reviewed_by is null and reviewed_at is null
);

create or replace function public.staff_review_ai_decision(entry uuid, status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_review_data_requests() then
    raise exception 'AI log review access required.' using errcode = '42501';
  end if;
  if status not in ('reviewed', 'flagged', 'unreviewed') then raise exception 'Invalid status.'; end if;
  update public.ai_decision_log
     set review_status = status,
         reviewed_by = case when status = 'unreviewed' then null else auth.uid() end,
         reviewed_at = case when status = 'unreviewed' then null else now() end
   where id = entry;
  if not found then raise exception 'Entry not found.'; end if;
end $$;
revoke all on function public.staff_review_ai_decision(uuid, text) from public;
grant execute on function public.staff_review_ai_decision(uuid, text) to authenticated;

-- One round trip for Mission Control: counts only, nothing about any individual.
create or replace function public.platform_stats()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare result jsonb;
begin
  if not public.can_review_data_requests() then
    raise exception 'Mission Control access required.' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'generated_at', now(),
    'accounts', jsonb_build_object(
      'total', (select count(*) from accounts),
      'individuals', (select count(*) from accounts where account_type = 'individual'),
      'organisations', (select count(*) from accounts where account_type = 'organisation'),
      'organisations_verified', (select count(*) from accounts where account_type = 'organisation' and registry_level in ('verified', 'recognized')),
      'organisation_claims_pending', (select count(*) from accounts where account_type = 'organisation' and registry_level = 'user_submitted'),
      'private', (select count(*) from accounts where profile_visibility = 'private'),
      'discoverable', (select count(*) from accounts where profile_visibility = 'discoverable'),
      'public', (select count(*) from accounts where profile_visibility = 'public')
    ),
    'activity', jsonb_build_object(
      'records_total', (select count(*) from activities),
      'records_7d', (select count(*) from activities where created_at > now() - interval '7 days'),
      'jobs_open', (select count(*) from jobs where status = 'open'),
      'communities', (select count(*) from communities)
    ),
    'identity', jsonb_build_object(
      'kyc_waiting', (select count(*) from kyc_submissions where status in ('submitted', 'in_review')),
      'kyc_approved', (select count(*) from kyc_submissions where status = 'approved'),
      'kyc_rejected', (select count(*) from kyc_submissions where status = 'rejected')
    ),
    'verification', jsonb_build_object(
      'requests_open', (select count(*) from verification_requests where status not in ('verified', 'rejected')),
      'requests_unrouted_open', (select count(*) from verification_requests where issuer_email is null and status not in ('verified', 'rejected')),
      'requests_verified', (select count(*) from verification_requests where status = 'verified'),
      'requests_rejected', (select count(*) from verification_requests where status = 'rejected')
    ),
    'cases', jsonb_build_object(
      'disputes_open', (select count(*) from disputes where status in ('submitted', 'under_review', 'escalated', 'independent_review')),
      'disputes_total', (select count(*) from disputes),
      'data_requests_open', (select count(*) from data_requests where status in ('submitted', 'in_review')),
      'data_requests_total', (select count(*) from data_requests)
    ),
    'ai', jsonb_build_object(
      'outputs_7d', (select count(*) from ai_decision_log where created_at > now() - interval '7 days'),
      'flagged', (select count(*) from ai_decision_log where review_status = 'flagged'),
      'reviewed', (select count(*) from ai_decision_log where review_status = 'reviewed'),
      'unreviewed', (select count(*) from ai_decision_log where review_status = 'unreviewed')
    ),
    'security', jsonb_build_object(
      'tables_total', (select count(*) from pg_tables where schemaname = 'public'),
      'tables_without_rls', (select count(*) from pg_tables t where t.schemaname = 'public' and not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = t.tablename and c.relrowsecurity))
    )
  ) into result;
  return result;
end $$;
revoke all on function public.platform_stats() from public;
grant execute on function public.platform_stats() to authenticated;


-- ==================================================================
-- 0021_cv_details_learning.sql
-- ==================================================================
-- CV details and learning progress, stored on the server instead of in one browser.
-- cv_details: the hand-entered parts of a CV (summary, education, certifications, languages, references, extra sections).
--   The owner reads and writes it; anyone allowed to see the account (see can_see_account) can read it, so a CV shown on a
--   profile is the same CV everywhere. Nobody else can write it.
-- learning_enrollments: private to its owner.

create table if not exists public.cv_details (
  owner_email text primary key references public.accounts(email) on delete cascade,
  details jsonb not null check (pg_column_size(details) < 262144),
  updated_at timestamptz not null default now()
);
alter table public.cv_details enable row level security;

drop policy if exists cv_details_select on public.cv_details;
create policy cv_details_select on public.cv_details for select using (owner_email = public.current_account_email() or public.can_see_account(owner_email));

drop policy if exists cv_details_insert_own on public.cv_details;
create policy cv_details_insert_own on public.cv_details for insert with check (owner_email = public.current_account_email());

drop policy if exists cv_details_update_own on public.cv_details;
create policy cv_details_update_own on public.cv_details for update using (owner_email = public.current_account_email()) with check (owner_email = public.current_account_email());

create table if not exists public.learning_enrollments (
  owner_email text not null references public.accounts(email) on delete cascade,
  topic text not null check (length(topic) between 1 and 200),
  status text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  primary key (owner_email, topic)
);
alter table public.learning_enrollments enable row level security;

drop policy if exists learning_select_own on public.learning_enrollments;
create policy learning_select_own on public.learning_enrollments for select using (owner_email = public.current_account_email());

drop policy if exists learning_insert_own on public.learning_enrollments;
create policy learning_insert_own on public.learning_enrollments for insert with check (owner_email = public.current_account_email() and status = 'in_progress' and completed_at is null);

drop policy if exists learning_update_own on public.learning_enrollments;
create policy learning_update_own on public.learning_enrollments for update using (owner_email = public.current_account_email()) with check (owner_email = public.current_account_email());

do $$
declare t text;
begin
  foreach t in array array['cv_details', 'learning_enrollments'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;


-- ==================================================================
-- 0022_platform_settings_telegram.sql
-- ==================================================================
-- Platform settings managed from the Admin Centre:
--  * support contact details (shown publicly in the Help Centre), editable by super administrators and admins;
--  * Telegram alerts for staff: a bot token (kept encrypted in Supabase Vault, never readable from the browser),
--    a chat id, and which events trigger a message. Messages are fixed text with no personal data.

create extension if not exists pg_net;

create table if not exists public.platform_settings (
  id integer primary key default 1 check (id = 1),
  support_email text,
  support_phone text,
  customer_care_number text,
  whatsapp_number text,
  support_hours text,
  support_address text,
  status_page_url text,
  app_url text not null default 'https://profile-app-sand.vercel.app',
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into public.platform_settings (id) values (1) on conflict (id) do nothing;
alter table public.platform_settings enable row level security;

create or replace function public.can_manage_platform_settings() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.platform_admins pa where pa.id = auth.uid() and pa.status = 'active' and pa.role in ('super_administrator', 'admin'))
$$;

drop policy if exists platform_settings_select on public.platform_settings;
create policy platform_settings_select on public.platform_settings for select using (true);
drop policy if exists platform_settings_update on public.platform_settings;
create policy platform_settings_update on public.platform_settings for update using (public.can_manage_platform_settings()) with check (public.can_manage_platform_settings());

create or replace function public.touch_platform_settings() returns trigger language plpgsql as $$
begin new.updated_at := now(); new.updated_by := auth.uid(); return new; end $$;
drop trigger if exists trg_touch_platform_settings on public.platform_settings;
create trigger trg_touch_platform_settings before update on public.platform_settings for each row execute function public.touch_platform_settings();

-- Telegram configuration: no policies at all, so the API can never read or write it directly.
create table if not exists public.admin_notification_settings (
  id integer primary key default 1 check (id = 1),
  telegram_enabled boolean not null default false,
  telegram_chat_id text,
  events text[] not null default array['kyc', 'verification_unrouted', 'dispute', 'data_request', 'org_claim', 'feedback'],
  token_secret_id uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into public.admin_notification_settings (id) values (1) on conflict (id) do nothing;
alter table public.admin_notification_settings enable row level security;

create or replace function public.admin_get_notification_settings() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s public.admin_notification_settings%rowtype;
begin
  if not public.can_manage_platform_settings() then raise exception 'Settings access required.' using errcode = '42501'; end if;
  select * into s from public.admin_notification_settings where id = 1;
  return jsonb_build_object('telegram_enabled', s.telegram_enabled, 'telegram_chat_id', s.telegram_chat_id, 'events', to_jsonb(s.events), 'token_set', s.token_secret_id is not null);
end $$;

create or replace function public.admin_set_telegram(p_token text, p_chat_id text, p_enabled boolean, p_events text[]) returns void
language plpgsql security definer set search_path = public, vault as $$
declare s public.admin_notification_settings%rowtype; sid uuid;
begin
  if not exists (select 1 from public.platform_admins pa where pa.id = auth.uid() and pa.status = 'active' and pa.role = 'super_administrator') then
    raise exception 'Only a super administrator can change notification delivery.' using errcode = '42501';
  end if;
  select * into s from public.admin_notification_settings where id = 1;
  sid := s.token_secret_id;
  if p_token is not null and length(trim(p_token)) > 0 then
    if sid is null then
      sid := vault.create_secret(trim(p_token), 'telegram_bot_token', 'Telegram bot token for staff alerts');
    else
      perform vault.update_secret(sid, trim(p_token), 'telegram_bot_token', 'Telegram bot token for staff alerts');
    end if;
  end if;
  if p_enabled and (sid is null or coalesce(trim(p_chat_id), '') = '') then
    raise exception 'Add a bot token and a chat id before turning Telegram alerts on.';
  end if;
  update public.admin_notification_settings
     set telegram_enabled = p_enabled, telegram_chat_id = nullif(trim(p_chat_id), ''), events = coalesce(p_events, events), token_secret_id = sid, updated_at = now(), updated_by = auth.uid()
   where id = 1;
end $$;

-- Internal sender. Never exposed to the API; callers are the triggers below and the test function.
create or replace function public.telegram_send(p_text text, p_force boolean default false) returns bigint
language plpgsql security definer set search_path = public, vault, net as $$
declare s public.admin_notification_settings%rowtype; tok text; base text; req bigint;
begin
  select * into s from public.admin_notification_settings where id = 1;
  if s.token_secret_id is null or coalesce(s.telegram_chat_id, '') = '' then return null; end if;
  if not s.telegram_enabled and not p_force then return null; end if;
  select decrypted_secret into tok from vault.decrypted_secrets where id = s.token_secret_id;
  if tok is null then return null; end if;
  select app_url into base from public.platform_settings where id = 1;
  req := net.http_post(
    url := 'https://api.telegram.org/bot' || tok || '/sendMessage',
    body := jsonb_build_object('chat_id', s.telegram_chat_id, 'text', p_text, 'disable_web_page_preview', true),
    headers := '{"Content-Type": "application/json"}'::jsonb
  );
  return req;
end $$;
revoke all on function public.telegram_send(text, boolean) from public, anon, authenticated;

create or replace function public.notify_admins(p_event text, p_text text) returns void
language plpgsql security definer set search_path = public as $$
declare s public.admin_notification_settings%rowtype;
begin
  select * into s from public.admin_notification_settings where id = 1;
  if s.telegram_enabled and p_event = any (s.events) then perform public.telegram_send(p_text); end if;
exception when others then
  null; -- an alert failing must never block the action that caused it
end $$;
revoke all on function public.notify_admins(text, text) from public, anon, authenticated;

create or replace function public.admin_test_telegram() returns bigint
language plpgsql security definer set search_path = public as $$
declare req bigint;
begin
  if not exists (select 1 from public.platform_admins pa where pa.id = auth.uid() and pa.status = 'active' and pa.role = 'super_administrator') then
    raise exception 'Only a super administrator can send a test message.' using errcode = '42501';
  end if;
  req := public.telegram_send('PROFILE: test alert. Telegram notifications are working.', true);
  if req is null then raise exception 'Save a bot token and chat id first.'; end if;
  return req;
end $$;

create or replace function public.admin_telegram_result(p_request bigint) returns jsonb
language plpgsql stable security definer set search_path = public, net as $$
declare r record;
begin
  if not public.can_manage_platform_settings() then raise exception 'Settings access required.' using errcode = '42501'; end if;
  select status_code, error_msg, left(content::text, 300) as content into r from net._http_response where id = p_request;
  if not found then return jsonb_build_object('done', false); end if;
  return jsonb_build_object('done', true, 'status', r.status_code, 'error', r.error_msg, 'detail', r.content);
end $$;

revoke all on function public.admin_get_notification_settings() from public;
revoke all on function public.admin_set_telegram(text, text, boolean, text[]) from public;
revoke all on function public.admin_test_telegram() from public;
revoke all on function public.admin_telegram_result(bigint) from public;
grant execute on function public.admin_get_notification_settings() to authenticated;
grant execute on function public.admin_set_telegram(text, text, boolean, text[]) to authenticated;
grant execute on function public.admin_test_telegram() to authenticated;
grant execute on function public.admin_telegram_result(bigint) to authenticated;

-- Event triggers: fixed text, no personal data.
create or replace function public.trg_alert_admins() returns trigger language plpgsql security definer set search_path = public as $$
declare base text; label text;
begin
  select app_url into base from public.platform_settings where id = 1;
  if tg_table_name = 'data_requests' then
    perform public.notify_admins('data_request', 'PROFILE: new data request (' || replace(new.kind, '_', ' ') || '). ' || base || '/admin/data-requests');
  elsif tg_table_name = 'disputes' then
    perform public.notify_admins('dispute', 'PROFILE: new dispute filed. ' || base || '/admin/disputes');
  elsif tg_table_name = 'kyc_submissions' then
    perform public.notify_admins('kyc', 'PROFILE: new identity check waiting for review. ' || base || '/admin/kyc');
  elsif tg_table_name = 'verification_requests' then
    if new.issuer_email is null then
      perform public.notify_admins('verification_unrouted', 'PROFILE: a verification request needs staff (no institution on PROFILE). ' || base || '/admin/verification-requests');
    end if;
  elsif tg_table_name = 'accounts' then
    if new.account_type = 'organisation' and new.registry_level = 'user_submitted' then
      perform public.notify_admins('org_claim', 'PROFILE: an organisation is waiting for verification. ' || base || '/admin/verification');
    end if;
  end if;
  return new;
exception when others then
  return new;
end $$;

drop trigger if exists trg_alert_data_requests on public.data_requests;
create trigger trg_alert_data_requests after insert on public.data_requests for each row execute function public.trg_alert_admins();
drop trigger if exists trg_alert_disputes on public.disputes;
create trigger trg_alert_disputes after insert on public.disputes for each row execute function public.trg_alert_admins();
drop trigger if exists trg_alert_kyc on public.kyc_submissions;
create trigger trg_alert_kyc after insert on public.kyc_submissions for each row execute function public.trg_alert_admins();
drop trigger if exists trg_alert_vr on public.verification_requests;
create trigger trg_alert_vr after insert on public.verification_requests for each row execute function public.trg_alert_admins();
drop trigger if exists trg_alert_accounts on public.accounts;
create trigger trg_alert_accounts after insert on public.accounts for each row execute function public.trg_alert_admins();


-- ==================================================================
-- 0023_org_staff.sql
-- ==================================================================
-- Organisation staff, invitations and audit trail, enforced by the database.
--  * An organisation (its own login, which holds the super_admin / admin role) invites people by email and role.
--  * The invitation is delivered in-app: the person gets a notification and sees it under "Workspaces", and accepts or
--    declines. (No email provider is configured on this deployment, so there is no email.)
--  * An accepted staff member acts for the organisation through their own login; what they may do is decided here, per role.
--  * Every roster change and verification decision is written to the organisation's audit trail.

create table if not exists public.org_staff (
  id uuid primary key default gen_random_uuid(),
  org_email text not null references public.accounts(email) on delete cascade,
  staff_email text not null check (staff_email = lower(staff_email)),
  role text not null check (role in ('admin', 'verification_officer', 'hr_manager', 'credential_manager', 'moderator', 'compliance_officer')),
  status text not null default 'invited' check (status in ('invited', 'active', 'declined', 'revoked')),
  invited_by text not null,
  invited_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (org_email, staff_email)
);
create index if not exists org_staff_staff_idx on public.org_staff (staff_email, status);
alter table public.org_staff enable row level security;

create table if not exists public.org_audit_log (
  id uuid primary key default gen_random_uuid(),
  org_email text not null references public.accounts(email) on delete cascade,
  actor_email text,
  text text not null check (length(text) <= 500),
  at timestamptz not null default now()
);
create index if not exists org_audit_log_org_idx on public.org_audit_log (org_email, at desc);
alter table public.org_audit_log enable row level security;

-- The role a person holds for an organisation: the organisation's own login uses its account role, staff use their staff role.
create or replace function public.org_role_for(p_org text, p_actor text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select coalesce(a.org_role, 'super_admin') from public.accounts a where a.email = lower(p_org) and a.email = lower(p_actor) and a.account_type = 'organisation'),
    (select s.role from public.org_staff s where s.org_email = lower(p_org) and s.staff_email = lower(p_actor) and s.status = 'active')
  )
$$;

create or replace function public.can_act_for_org(p_org text, p_roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select p_org is not null and public.current_account_email() is not null
     and coalesce(public.org_role_for(p_org, public.current_account_email()) = any (p_roles), false)
$$;

drop policy if exists org_staff_select on public.org_staff;
create policy org_staff_select on public.org_staff for select using (
  org_email = public.current_account_email()
  or staff_email = public.current_account_email()
  or public.can_act_for_org(org_email, array['super_admin', 'admin'])
  or public.can_review_data_requests()
);

drop policy if exists org_audit_select on public.org_audit_log;
create policy org_audit_select on public.org_audit_log for select using (
  public.can_act_for_org(org_email, array['super_admin', 'admin', 'compliance_officer'])
  or public.can_review_data_requests()
);

create or replace function public.org_audit(p_org text, p_text text) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.org_audit_log (org_email, actor_email, text) values (lower(p_org), public.current_account_email(), left(p_text, 500));
end $$;
revoke all on function public.org_audit(text, text) from public, anon, authenticated;

-- Appending to the trail from the app: allowed for the organisation and its active staff.
create or replace function public.org_log_action(p_org text, p_text text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.org_role_for(p_org, public.current_account_email()) is null then raise exception 'Not a member of this organisation.' using errcode = '42501'; end if;
  perform public.org_audit(p_org, p_text);
end $$;
revoke all on function public.org_log_action(text, text) from public;
grant execute on function public.org_log_action(text, text) to authenticated;

create or replace function public.org_invite_staff(p_emails text[], p_role text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me text := public.current_account_email();
  org public.accounts%rowtype;
  e text; cleaned text; existing public.org_staff%rowtype;
  invited text[] := '{}'; skipped text[] := '{}'; invalid text[] := '{}';
  room integer;
begin
  select * into org from public.accounts where email = me and account_type = 'organisation';
  if org.id is null or coalesce(org.org_role, 'super_admin') not in ('super_admin', 'admin') then
    raise exception 'Only an organisation administrator can invite staff.' using errcode = '42501';
  end if;
  if p_role not in ('admin', 'verification_officer', 'hr_manager', 'credential_manager', 'moderator', 'compliance_officer') then raise exception 'Invalid role.'; end if;
  select 20 - count(*) into room from public.org_staff where org_email = me and status in ('invited', 'active');
  foreach e in array p_emails loop
    cleaned := lower(trim(e));
    if cleaned !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then invalid := invalid || e; continue; end if;
    if cleaned = me then skipped := skipped || cleaned; continue; end if;
    select * into existing from public.org_staff where org_email = me and staff_email = cleaned;
    if existing.id is not null and existing.status in ('invited', 'active') then skipped := skipped || cleaned; continue; end if;
    if room <= 0 then skipped := skipped || cleaned; continue; end if;
    if existing.id is null then
      insert into public.org_staff (org_email, staff_email, role, invited_by) values (me, cleaned, p_role, me);
    else
      update public.org_staff set role = p_role, status = 'invited', invited_by = me, invited_at = now(), responded_at = null where id = existing.id;
    end if;
    room := room - 1;
    invited := invited || cleaned;
    if exists (select 1 from public.accounts where email = cleaned) then
      insert into public.notifications (recipient_email, category, text, deep_link, event_type, actor_email, target_type, target_id, actors, group_count)
      values (cleaned, 'professional', org.legal_name || ' invited you to join their workspace as ' || replace(p_role, '_', ' ') || '.', '/workspaces', 'org_staff_invite', me, 'org_staff', me, '{}', 1);
    end if;
  end loop;
  if array_length(invited, 1) > 0 then
    perform public.org_audit(me, 'Invited ' || array_to_string(invited, ', ') || ' as ' || replace(p_role, '_', ' ') || '.');
  end if;
  return jsonb_build_object('invited', to_jsonb(invited), 'skipped', to_jsonb(skipped), 'invalid', to_jsonb(invalid));
end $$;
revoke all on function public.org_invite_staff(text[], text) from public;
grant execute on function public.org_invite_staff(text[], text) to authenticated;

create or replace function public.org_respond_invite(p_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.current_account_email(); s public.org_staff%rowtype;
begin
  select * into s from public.org_staff where id = p_id and staff_email = me and status = 'invited';
  if s.id is null then raise exception 'Invitation not found.' using errcode = '42501'; end if;
  update public.org_staff set status = case when p_accept then 'active' else 'declined' end, responded_at = now() where id = p_id;
  insert into public.org_audit_log (org_email, actor_email, text) values (s.org_email, me, me || case when p_accept then ' accepted the invitation as ' else ' declined the invitation as ' end || replace(s.role, '_', ' ') || '.');
end $$;
revoke all on function public.org_respond_invite(uuid, boolean) from public;
grant execute on function public.org_respond_invite(uuid, boolean) to authenticated;

create or replace function public.org_end_membership(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.current_account_email(); s public.org_staff%rowtype; by_org boolean;
begin
  select * into s from public.org_staff where id = p_id;
  if s.id is null then raise exception 'Not found.'; end if;
  by_org := public.can_act_for_org(s.org_email, array['super_admin', 'admin']);
  if not by_org and s.staff_email <> me then raise exception 'You cannot change this membership.' using errcode = '42501'; end if;
  update public.org_staff set status = 'revoked', responded_at = now() where id = p_id;
  insert into public.org_audit_log (org_email, actor_email, text) values (s.org_email, me, case when by_org then 'Removed ' else s.staff_email || ' left: removed ' end || s.staff_email || ' (' || replace(s.role, '_', ' ') || ').');
end $$;
revoke all on function public.org_end_membership(uuid) from public;
grant execute on function public.org_end_membership(uuid) to authenticated;

-- Role enforcement for verification: the addressed organisation OR its active staff with a verifying role.
drop policy if exists vr_select on public.verification_requests;
create policy vr_select on public.verification_requests for select using (
  owner_email = public.current_account_email()
  or issuer_email = public.current_account_email()
  or public.can_act_for_org(issuer_email, array['super_admin', 'admin', 'verification_officer', 'credential_manager', 'compliance_officer', 'hr_manager'])
  or public.is_platform_staff()
);

drop policy if exists vre_select on public.verification_request_events;
create policy vre_select on public.verification_request_events for select using (
  exists (
    select 1 from public.verification_requests r
    where r.id = request_id
      and (r.owner_email = public.current_account_email()
        or public.can_act_for_org(r.issuer_email, array['super_admin', 'admin', 'verification_officer', 'credential_manager', 'compliance_officer', 'hr_manager'])
        or public.is_platform_staff())
  )
);

create or replace function public.institution_set_verification_status(rid uuid, new_status text, note text default '')
returns void language plpgsql security definer set search_path = public as $$
declare me text := public.current_account_email(); req public.verification_requests%rowtype; org public.accounts%rowtype;
begin
  select * into req from public.verification_requests where id = rid;
  if req.id is null or req.issuer_email is null then raise exception 'This request was not addressed to an organisation.' using errcode = '42501'; end if;
  if not public.can_act_for_org(req.issuer_email, array['super_admin', 'admin', 'verification_officer', 'credential_manager', 'compliance_officer']) then
    raise exception 'Your role cannot decide verification requests for this organisation.' using errcode = '42501';
  end if;
  select * into org from public.accounts where email = req.issuer_email;
  if new_status in ('approved', 'verified') and coalesce(org.registry_level, 'user_submitted') not in ('verified', 'recognized') then
    raise exception 'Your organisation must be verified by PROFILE before it can confirm records.' using errcode = '42501';
  end if;
  perform public.apply_verification_decision(rid, new_status, note, me, auth.uid());
  perform public.org_audit(req.issuer_email, 'Set ' || req.module_name || ' to ' || replace(new_status, '_', ' ') || '.');
end $$;
revoke all on function public.institution_set_verification_status(uuid, text, text) from public;
grant execute on function public.institution_set_verification_status(uuid, text, text) to authenticated;

-- Staff acting for an organisation can open the document attached to a request addressed to it.
drop policy if exists media_assets_select_via_target on public.media_assets;
create policy media_assets_select_via_target on public.media_assets for select using (
  (target_type = 'activity' and exists (
    select 1 from public.activities a
    where a.id::text = media_assets.target_id
      and (
        a.visibility = 'public'
        or a.owner_email = current_account_email()
        or (a.visibility = 'connections_only' and exists (
          select 1 from public.connections c
          where c.status = 'accepted'
            and ((c.requester_email = a.owner_email and c.recipient_email = current_account_email())
              or (c.recipient_email = a.owner_email and c.requester_email = current_account_email()))
        ))
      )
  ))
  or (target_type = 'credential' and owner_email = current_account_email())
  or (target_type = 'credential' and public.is_platform_staff() and exists (
    select 1 from public.kyc_submissions k where k.id::text = media_assets.target_id
  ))
  or (target_type = 'credential' and exists (
    select 1 from public.verification_requests v
    where v.document_media_asset_id = media_assets.id
      and (public.can_act_for_org(v.issuer_email, array['super_admin', 'admin', 'verification_officer', 'credential_manager', 'compliance_officer']) or public.is_platform_staff())
  ))
  or (target_type = 'credential' and public.can_review_data_requests() and exists (
    select 1 from public.disputes d where media_assets.id = any (d.evidence_asset_ids)
  ))
);

do $$
declare t text;
begin
  foreach t in array array['org_staff', 'org_audit_log'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;


-- ==================================================================
-- 0024_server_side_stores.sql
-- ==================================================================
-- The last browser-only stores, moved to the server with row-level security.
-- Person-to-person records (CV requests, mentorship, tag requests, credits, passport shares) now reach the other person;
-- content and commerce (blog/news, marketplace items, creator templates, schemas) are shared; feedback reaches staff.
-- Every change a second person must agree to (a request response, a dispute, a removal) goes through a SECURITY DEFINER
-- function so neither side can edit the other's record.

create or replace function public.can_manage_content() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.platform_admins pa where pa.id = auth.uid() and pa.status = 'active'
                 and pa.role in ('super_administrator', 'admin', 'moderator', 'customer_support'))
$$;

-- ---------------------------------------------------------------- display-name privacy (on the account itself)
alter table public.accounts add column if not exists legal_name_visibility text not null default 'public'
  check (legal_name_visibility in ('public', 'private'));

-- ---------------------------------------------------------------- CV requests
create table if not exists public.cv_requests (
  id uuid primary key default gen_random_uuid(),
  requester_email text not null references public.accounts(email) on delete cascade,
  requester_name text not null,
  target_email text not null references public.accounts(email) on delete cascade,
  target_username text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'denied')),
  requested_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (requester_email, target_email)
);
alter table public.cv_requests enable row level security;
drop policy if exists cv_requests_select on public.cv_requests;
create policy cv_requests_select on public.cv_requests for select using (requester_email = public.current_account_email() or target_email = public.current_account_email() or public.can_review_data_requests());
drop policy if exists cv_requests_insert on public.cv_requests;
create policy cv_requests_insert on public.cv_requests for insert with check (
  requester_email = public.current_account_email() and requester_email <> target_email and status = 'pending' and responded_at is null and public.can_see_account(target_email)
);
create or replace function public.respond_cv_request(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_status not in ('approved', 'denied') then raise exception 'Invalid response.'; end if;
  update public.cv_requests set status = p_status, responded_at = now() where id = p_id and target_email = public.current_account_email() and status = 'pending';
  if not found then raise exception 'Request not found.' using errcode = '42501'; end if;
end $$;
revoke all on function public.respond_cv_request(uuid, text) from public;
grant execute on function public.respond_cv_request(uuid, text) to authenticated;

-- ---------------------------------------------------------------- mentorship
create table if not exists public.mentorship_prefs (
  owner_email text primary key references public.accounts(email) on delete cascade,
  open_to_mentoring boolean not null default false,
  mentee_capacity integer not null default 0 check (mentee_capacity between 0 and 200)
);
alter table public.mentorship_prefs enable row level security;
drop policy if exists mentorship_prefs_select on public.mentorship_prefs;
create policy mentorship_prefs_select on public.mentorship_prefs for select using (owner_email = public.current_account_email() or public.can_see_account(owner_email));
drop policy if exists mentorship_prefs_insert on public.mentorship_prefs;
create policy mentorship_prefs_insert on public.mentorship_prefs for insert with check (owner_email = public.current_account_email());
drop policy if exists mentorship_prefs_update on public.mentorship_prefs;
create policy mentorship_prefs_update on public.mentorship_prefs for update using (owner_email = public.current_account_email()) with check (owner_email = public.current_account_email());

create table if not exists public.mentee_requests (
  id uuid primary key default gen_random_uuid(),
  mentee_email text not null references public.accounts(email) on delete cascade,
  mentor_email text not null references public.accounts(email) on delete cascade,
  message text not null default '' check (length(message) <= 1000),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  requested_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (mentee_email, mentor_email)
);
alter table public.mentee_requests enable row level security;
drop policy if exists mentee_requests_select on public.mentee_requests;
create policy mentee_requests_select on public.mentee_requests for select using (mentee_email = public.current_account_email() or mentor_email = public.current_account_email());
drop policy if exists mentee_requests_insert on public.mentee_requests;
create policy mentee_requests_insert on public.mentee_requests for insert with check (
  mentee_email = public.current_account_email() and mentee_email <> mentor_email and status = 'pending' and responded_at is null and public.can_see_account(mentor_email)
);
create or replace function public.respond_mentee_request(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_status not in ('accepted', 'declined') then raise exception 'Invalid response.'; end if;
  update public.mentee_requests set status = p_status, responded_at = now() where id = p_id and mentor_email = public.current_account_email() and status = 'pending';
  if not found then raise exception 'Request not found.' using errcode = '42501'; end if;
end $$;
revoke all on function public.respond_mentee_request(uuid, text) from public;
grant execute on function public.respond_mentee_request(uuid, text) to authenticated;

-- ---------------------------------------------------------------- tag requests ("I was part of this")
create table if not exists public.self_tags (
  id uuid primary key default gen_random_uuid(),
  requester_email text not null references public.accounts(email) on delete cascade,
  requester_name text not null,
  activity_id uuid not null references public.activities(id) on delete cascade,
  activity_owner_email text not null references public.accounts(email) on delete cascade,
  activity_title text not null default '',
  role text not null default '',
  status text not null default 'requested' check (status in ('requested', 'approved', 'rejected')),
  requested_at timestamptz not null default now(),
  unique (requester_email, activity_id)
);
alter table public.self_tags enable row level security;
drop policy if exists self_tags_select on public.self_tags;
create policy self_tags_select on public.self_tags for select using (
  requester_email = public.current_account_email() or activity_owner_email = public.current_account_email()
  or (status = 'approved' and public.can_see_account(requester_email))
);
drop policy if exists self_tags_insert on public.self_tags;
create policy self_tags_insert on public.self_tags for insert with check (
  requester_email = public.current_account_email() and status = 'requested' and requester_email <> activity_owner_email
  and exists (select 1 from public.activities a where a.id = activity_id and a.owner_email = activity_owner_email)
);
create or replace function public.respond_self_tag(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_status not in ('approved', 'rejected') then raise exception 'Invalid response.'; end if;
  update public.self_tags set status = p_status where id = p_id and activity_owner_email = public.current_account_email() and status = 'requested';
  if not found then raise exception 'Request not found.' using errcode = '42501'; end if;
end $$;
revoke all on function public.respond_self_tag(uuid, text) from public;
grant execute on function public.respond_self_tag(uuid, text) to authenticated;

-- ---------------------------------------------------------------- credits (collaborators, organisations, tools)
create table if not exists public.attributions (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities(id) on delete cascade,
  activity_owner_email text not null references public.accounts(email) on delete cascade,
  subject_type text not null check (subject_type in ('person', 'organisation', 'provider', 'tool', 'project')),
  subject_email text,
  subject_name text not null,
  role text not null default '',
  tagged_by text not null,
  status text not null default 'active' check (status in ('active', 'disputed', 'removed')),
  created_at timestamptz not null default now()
);
create index if not exists attributions_activity_idx on public.attributions (activity_id);
alter table public.attributions enable row level security;
drop policy if exists attributions_select on public.attributions;
create policy attributions_select on public.attributions for select using (
  activity_owner_email = public.current_account_email() or subject_email = public.current_account_email()
  or exists (select 1 from public.activities a where a.id = activity_id)
);
drop policy if exists attributions_insert on public.attributions;
create policy attributions_insert on public.attributions for insert with check (
  tagged_by = public.current_account_email() and activity_owner_email = public.current_account_email() and status = 'active'
  and exists (select 1 from public.activities a where a.id = activity_id and a.owner_email = public.current_account_email())
);
create or replace function public.dispute_attribution(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.attributions set status = 'disputed' where id = p_id and subject_email = public.current_account_email() and status = 'active';
  if not found then raise exception 'Credit not found.' using errcode = '42501'; end if;
end $$;
create or replace function public.remove_attribution(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.attributions set status = 'removed'
   where id = p_id and status <> 'removed' and (tagged_by = public.current_account_email() or subject_email = public.current_account_email());
  if not found then raise exception 'Credit not found.' using errcode = '42501'; end if;
end $$;
revoke all on function public.dispute_attribution(uuid) from public;
revoke all on function public.remove_attribution(uuid) from public;
grant execute on function public.dispute_attribution(uuid) to authenticated;
grant execute on function public.remove_attribution(uuid) to authenticated;

-- ---------------------------------------------------------------- Trust Passport shares
create table if not exists public.trust_passport_shares (
  id uuid primary key default gen_random_uuid(),
  owner_email text not null references public.accounts(email) on delete cascade,
  shared_with text not null check (length(trim(shared_with)) between 1 and 200),
  access_expiry text not null check (access_expiry in ('30_days', '90_days', 'until_revoked')),
  shared_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked boolean not null default false
);
alter table public.trust_passport_shares enable row level security;
drop policy if exists passport_shares_all_own on public.trust_passport_shares;
create policy passport_shares_all_own on public.trust_passport_shares for all using (owner_email = public.current_account_email()) with check (owner_email = public.current_account_email());

create table if not exists public.passport_access_log (
  id uuid primary key default gen_random_uuid(),
  share_id uuid not null references public.trust_passport_shares(id) on delete cascade,
  opened_at timestamptz not null default now()
);
alter table public.passport_access_log enable row level security;
drop policy if exists passport_log_select on public.passport_access_log;
create policy passport_log_select on public.passport_access_log for select using (
  exists (select 1 from public.trust_passport_shares s where s.id = share_id and s.owner_email = public.current_account_email())
);

-- The recipient opens a passport with the link (the share id is the secret). Only confirmed facts are returned.
create or replace function public.get_shared_passport(p_share uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.trust_passport_shares%rowtype; a public.accounts%rowtype; result jsonb;
begin
  select * into s from public.trust_passport_shares where id = p_share;
  if s.id is null or s.revoked or (s.expires_at is not null and s.expires_at < now()) then
    raise exception 'This passport link is no longer valid.' using errcode = 'P0002';
  end if;
  select * into a from public.accounts where email = s.owner_email;
  insert into public.passport_access_log (share_id) values (s.id);
  select jsonb_build_object(
    'name', coalesce(case when a.legal_name_visibility = 'private' then a.preferred_display_name end, a.legal_name),
    'headline', a.headline,
    'country', a.country,
    'shared_with', s.shared_with,
    'shared_at', s.shared_at,
    'expires_at', s.expires_at,
    'identity_verified', exists (select 1 from public.kyc_submissions k where k.user_email = s.owner_email and k.status = 'approved'),
    'confirmed_records', coalesce((select jsonb_agg(jsonb_build_object('record', v.module_name, 'confirmed_by', v.issuer_name, 'confirmed_at', v.decided_at) order by v.decided_at desc)
                                     from public.verification_requests v where v.owner_email = s.owner_email and v.status = 'verified'), '[]'::jsonb),
    'recorded_activities', (select count(*) from public.activities x where x.owner_email = s.owner_email and x.visibility = 'public')
  ) into result;
  return result;
end $$;
revoke all on function public.get_shared_passport(uuid) from public;
grant execute on function public.get_shared_passport(uuid) to anon, authenticated;

-- ---------------------------------------------------------------- feedback to staff
create table if not exists public.feedback_items (
  id uuid primary key default gen_random_uuid(),
  user_email text not null references public.accounts(email) on delete cascade,
  category text not null check (category in ('bug', 'idea', 'praise', 'other')),
  message text not null check (length(trim(message)) between 3 and 4000),
  status text not null default 'new' check (status in ('new', 'seen', 'resolved')),
  created_at timestamptz not null default now()
);
alter table public.feedback_items enable row level security;
drop policy if exists feedback_select on public.feedback_items;
create policy feedback_select on public.feedback_items for select using (user_email = public.current_account_email() or public.can_review_data_requests());
drop policy if exists feedback_insert on public.feedback_items;
create policy feedback_insert on public.feedback_items for insert with check (user_email = public.current_account_email() and status = 'new');
create or replace function public.staff_set_feedback_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_review_data_requests() then raise exception 'Feedback review access required.' using errcode = '42501'; end if;
  if p_status not in ('new', 'seen', 'resolved') then raise exception 'Invalid status.'; end if;
  update public.feedback_items set status = p_status where id = p_id;
end $$;
revoke all on function public.staff_set_feedback_status(uuid, text) from public;
grant execute on function public.staff_set_feedback_status(uuid, text) to authenticated;

create or replace function public.trg_alert_feedback() returns trigger language plpgsql security definer set search_path = public as $$
declare base text;
begin
  select app_url into base from public.platform_settings where id = 1;
  perform public.notify_admins('feedback', 'PROFILE: new feedback (' || new.category || '). ' || base || '/admin/feedback');
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists trg_alert_feedback on public.feedback_items;
create trigger trg_alert_feedback after insert on public.feedback_items for each row execute function public.trg_alert_feedback();

-- ---------------------------------------------------------------- blog / news / announcements
create table if not exists public.content_posts (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('news', 'blog', 'announcement')),
  title text not null check (length(trim(title)) > 0),
  body text not null default '',
  cover_image text not null default '',
  tags text[] not null default '{}',
  audience text not null default 'public' check (audience in ('public', 'individual', 'organisation', 'all_signed_in')),
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'published')),
  scheduled_for timestamptz,
  published_at timestamptz,
  author_id text not null default '',
  author_label text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.content_posts enable row level security;
drop policy if exists content_select on public.content_posts;
create policy content_select on public.content_posts for select using (
  public.can_manage_content()
  or (
    (status = 'published' or (status = 'scheduled' and scheduled_for <= now()))
    and (
      audience = 'public'
      or (audience = 'all_signed_in' and auth.uid() is not null)
      or (audience = 'individual' and exists (select 1 from public.accounts a where a.id = auth.uid() and a.account_type = 'individual'))
      or (audience = 'organisation' and exists (select 1 from public.accounts a where a.id = auth.uid() and a.account_type = 'organisation'))
    )
  )
);
drop policy if exists content_write on public.content_posts;
create policy content_write on public.content_posts for all using (public.can_manage_content()) with check (public.can_manage_content());

-- ---------------------------------------------------------------- marketplace items and creator templates
create table if not exists public.store_items (
  id uuid primary key default gen_random_uuid(),
  owner_email text not null references public.accounts(email) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  short_description text not null default '',
  full_description text not null default '',
  category text not null default '',
  type text not null check (type in ('digital_product', 'service')),
  price_label text not null default '',
  cover_image_data_url text,
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now()
);
alter table public.store_items enable row level security;
drop policy if exists store_items_select on public.store_items;
create policy store_items_select on public.store_items for select using (owner_email = public.current_account_email() or (status = 'published' and public.can_see_account(owner_email)));
drop policy if exists store_items_write on public.store_items;
create policy store_items_write on public.store_items for all using (owner_email = public.current_account_email()) with check (owner_email = public.current_account_email());

create table if not exists public.creator_templates (
  id uuid primary key default gen_random_uuid(),
  creator_email text not null references public.accounts(email) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  type text not null check (type in ('cv', 'portfolio')),
  status text not null default 'draft' check (status in ('draft', 'published')),
  price numeric not null default 0 check (price >= 0),
  rating numeric,
  uses integer not null default 0,
  published_at timestamptz,
  earnings numeric not null default 0
);
alter table public.creator_templates enable row level security;
drop policy if exists creator_templates_select on public.creator_templates;
create policy creator_templates_select on public.creator_templates for select using (creator_email = public.current_account_email() or (status = 'published' and public.can_see_account(creator_email)));
drop policy if exists creator_templates_insert on public.creator_templates;
create policy creator_templates_insert on public.creator_templates for insert with check (
  creator_email = public.current_account_email() and status = 'draft' and price = 0 and rating is null and uses = 0 and earnings = 0 and published_at is null
);
-- Earnings, uses and ratings are never client-writable; publishing goes through a function.
create or replace function public.publish_creator_template(p_id uuid, p_price numeric) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_price < 0 then raise exception 'Price cannot be negative.'; end if;
  update public.creator_templates set status = 'published', price = p_price, published_at = now() where id = p_id and creator_email = public.current_account_email();
  if not found then raise exception 'Template not found.' using errcode = '42501'; end if;
end $$;
revoke all on function public.publish_creator_template(uuid, numeric) from public;
grant execute on function public.publish_creator_template(uuid, numeric) to authenticated;

create table if not exists public.commerce_settings (
  owner_email text primary key references public.accounts(email) on delete cascade,
  store_activated boolean not null default false,
  selling_activated boolean not null default false
);
alter table public.commerce_settings enable row level security;
drop policy if exists commerce_settings_own on public.commerce_settings;
create policy commerce_settings_own on public.commerce_settings for all using (owner_email = public.current_account_email()) with check (owner_email = public.current_account_email());

-- ---------------------------------------------------------------- tool references, organisation portfolio, verification schemas
create table if not exists public.provider_references (
  id uuid primary key default gen_random_uuid(),
  tool_id text not null,
  activity_id uuid not null references public.activities(id) on delete cascade,
  user_email text not null references public.accounts(email) on delete cascade,
  created_at timestamptz not null default now(),
  unique (tool_id, activity_id, user_email)
);
alter table public.provider_references enable row level security;
drop policy if exists provider_refs_select on public.provider_references;
create policy provider_refs_select on public.provider_references for select using (user_email = public.current_account_email() or public.can_see_account(user_email));
drop policy if exists provider_refs_insert on public.provider_references;
create policy provider_refs_insert on public.provider_references for insert with check (
  user_email = public.current_account_email() and exists (select 1 from public.activities a where a.id = activity_id and a.owner_email = public.current_account_email())
);

create table if not exists public.org_portfolio_config (
  owner_email text primary key references public.accounts(email) on delete cascade,
  enabled_sections jsonb not null default '{}'::jsonb
);
alter table public.org_portfolio_config enable row level security;
drop policy if exists org_portfolio_select on public.org_portfolio_config;
create policy org_portfolio_select on public.org_portfolio_config for select using (owner_email = public.current_account_email() or public.can_see_account(owner_email));
drop policy if exists org_portfolio_write on public.org_portfolio_config;
create policy org_portfolio_write on public.org_portfolio_config for all using (public.can_act_for_org(owner_email, array['super_admin', 'admin'])) with check (public.can_act_for_org(owner_email, array['super_admin', 'admin']));

create table if not exists public.verification_schemas (
  id uuid primary key default gen_random_uuid(),
  institution_email text not null references public.accounts(email) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  version text not null default '1.0',
  verification_type text not null,
  fields jsonb not null default '[]'::jsonb,
  evidence_required text[] not null default '{}',
  status text not null default 'draft' check (status in ('draft', 'published', 'retired')),
  created_at timestamptz not null default now()
);
alter table public.verification_schemas enable row level security;
drop policy if exists vschemas_select on public.verification_schemas;
create policy vschemas_select on public.verification_schemas for select using (
  status = 'published' or public.can_act_for_org(institution_email, array['super_admin', 'admin', 'credential_manager', 'compliance_officer', 'verification_officer'])
);
drop policy if exists vschemas_write on public.verification_schemas;
create policy vschemas_write on public.verification_schemas for all using (public.can_act_for_org(institution_email, array['super_admin', 'admin', 'credential_manager']))
  with check (public.can_act_for_org(institution_email, array['super_admin', 'admin', 'credential_manager']));

do $$
declare t text;
begin
  foreach t in array array['cv_requests', 'mentorship_prefs', 'mentee_requests', 'self_tags', 'attributions', 'trust_passport_shares', 'feedback_items', 'content_posts', 'store_items', 'creator_templates', 'commerce_settings', 'provider_references', 'org_portfolio_config', 'verification_schemas'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;


-- ==================================================================
-- 0025_legal_name_always_shown.sql
-- ==================================================================
-- PROFILE is built on authenticity: a person's verified legal name is always the name shown. There is no setting to hide it
-- and no alias to show in its place, so both columns are removed and the functions that read them use the legal name.

do $$
declare def text;
begin
  select pg_get_functiondef('public.get_shared_passport(uuid)'::regprocedure) into def;
  def := replace(def, 'coalesce(case when a.legal_name_visibility = ''private'' then a.preferred_display_name end, a.legal_name)', 'a.legal_name');
  execute def;

  select pg_get_functiondef('public.trg_notify_verification()'::regprocedure) into def;
  def := replace(def, 'coalesce(a.preferred_display_name, a.legal_name)', 'a.legal_name');
  execute def;
end $$;

alter table public.accounts drop column if exists legal_name_visibility;
alter table public.accounts drop column if exists preferred_display_name;


-- ==================================================================
-- 0026_email_delivery.sql
-- ==================================================================
-- Email delivery, configured from the Admin Centre. The provider is Resend (https://resend.com): the API key is kept encrypted in
-- Supabase Vault and is never readable from the browser; the from-address must belong to a domain verified with the provider.
-- Emails are fixed text. Today they carry organisation staff invitations.

create table if not exists public.email_settings (
  id integer primary key default 1 check (id = 1),
  enabled boolean not null default false,
  from_address text,
  from_name text not null default 'PROFILE',
  reply_to text,
  key_secret_id uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into public.email_settings (id) values (1) on conflict (id) do nothing;
alter table public.email_settings enable row level security;   -- no policies: only the functions below touch it

-- One row per email handed to the provider, so staff can see whether it was accepted.
create table if not exists public.email_log (
  id uuid primary key default gen_random_uuid(),
  to_email text not null,
  kind text not null,
  subject text not null,
  request_id bigint,
  created_at timestamptz not null default now()
);
alter table public.email_log enable row level security;

create or replace function public.admin_get_email_settings() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s public.email_settings%rowtype;
begin
  if not public.can_manage_platform_settings() then raise exception 'Settings access required.' using errcode = '42501'; end if;
  select * into s from public.email_settings where id = 1;
  return jsonb_build_object('enabled', s.enabled, 'from_address', s.from_address, 'from_name', s.from_name, 'reply_to', s.reply_to, 'key_set', s.key_secret_id is not null);
end $$;

create or replace function public.admin_set_email(p_key text, p_from_address text, p_from_name text, p_reply_to text, p_enabled boolean) returns void
language plpgsql security definer set search_path = public, vault as $$
declare s public.email_settings%rowtype; sid uuid;
begin
  if not exists (select 1 from public.platform_admins pa where pa.id = auth.uid() and pa.status = 'active' and pa.role = 'super_administrator') then
    raise exception 'Only a super administrator can change email delivery.' using errcode = '42501';
  end if;
  if coalesce(trim(p_from_address), '') <> '' and trim(p_from_address) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'That from-address is not a valid email.'; end if;
  if coalesce(trim(p_reply_to), '') <> '' and trim(p_reply_to) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'That reply-to address is not a valid email.'; end if;
  select * into s from public.email_settings where id = 1;
  sid := s.key_secret_id;
  if p_key is not null and length(trim(p_key)) > 0 then
    if sid is null then sid := vault.create_secret(trim(p_key), 'email_provider_key', 'Email provider API key');
    else perform vault.update_secret(sid, trim(p_key), 'email_provider_key', 'Email provider API key'); end if;
  end if;
  if p_enabled and (sid is null or coalesce(trim(p_from_address), '') = '') then
    raise exception 'Add an API key and a from-address before turning email delivery on.';
  end if;
  update public.email_settings
     set enabled = p_enabled, from_address = nullif(trim(p_from_address), ''), from_name = coalesce(nullif(trim(p_from_name), ''), 'PROFILE'),
         reply_to = nullif(trim(p_reply_to), ''), key_secret_id = sid, updated_at = now(), updated_by = auth.uid()
   where id = 1;
end $$;

-- Internal sender. Returns the provider request id, or null when delivery is off.
create or replace function public.email_send(p_to text, p_subject text, p_text text, p_kind text, p_force boolean default false) returns bigint
language plpgsql security definer set search_path = public, vault, net as $$
declare s public.email_settings%rowtype; k text; req bigint; body jsonb;
begin
  select * into s from public.email_settings where id = 1;
  if s.key_secret_id is null or coalesce(s.from_address, '') = '' then return null; end if;
  if not s.enabled and not p_force then return null; end if;
  select decrypted_secret into k from vault.decrypted_secrets where id = s.key_secret_id;
  if k is null then return null; end if;
  body := jsonb_build_object('from', s.from_name || ' <' || s.from_address || '>', 'to', jsonb_build_array(p_to), 'subject', p_subject, 'text', p_text);
  if s.reply_to is not null then body := body || jsonb_build_object('reply_to', s.reply_to); end if;
  req := net.http_post(url := 'https://api.resend.com/emails', body := body,
                       headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || k));
  insert into public.email_log (to_email, kind, subject, request_id) values (lower(p_to), p_kind, p_subject, req);
  return req;
exception when others then
  return null;  -- an email failing must never block the action that caused it
end $$;
revoke all on function public.email_send(text, text, text, text, boolean) from public, anon, authenticated;

-- Is email delivery switched on? (Any signed-in account may ask, so screens can say honestly whether an invitation was emailed.)
create or replace function public.email_delivery_on() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select enabled and key_secret_id is not null and from_address is not null from public.email_settings where id = 1), false)
$$;
revoke all on function public.email_delivery_on() from public;
grant execute on function public.email_delivery_on() to authenticated;

create or replace function public.admin_test_email(p_to text) returns bigint
language plpgsql security definer set search_path = public as $$
declare req bigint;
begin
  if not exists (select 1 from public.platform_admins pa where pa.id = auth.uid() and pa.status = 'active' and pa.role = 'super_administrator') then
    raise exception 'Only a super administrator can send a test email.' using errcode = '42501';
  end if;
  if coalesce(trim(p_to), '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter a valid email address to send the test to.'; end if;
  req := public.email_send(trim(p_to), 'PROFILE test email', 'This is a test email from the PROFILE Admin Centre. Email delivery is working.', 'test', true);
  if req is null then raise exception 'Save an API key and a from-address first.'; end if;
  return req;
end $$;

create or replace function public.admin_email_result(p_request bigint) returns jsonb
language plpgsql stable security definer set search_path = public, net as $$
declare r record;
begin
  if not public.can_manage_platform_settings() then raise exception 'Settings access required.' using errcode = '42501'; end if;
  select status_code, error_msg, left(content::text, 300) as content into r from net._http_response where id = p_request;
  if not found then return jsonb_build_object('done', false); end if;
  return jsonb_build_object('done', true, 'status', r.status_code, 'error', r.error_msg, 'detail', r.content);
end $$;

-- Recent emails and whether the provider accepted them.
create or replace function public.admin_email_log() returns jsonb
language plpgsql stable security definer set search_path = public, net as $$
begin
  if not public.can_manage_platform_settings() then raise exception 'Settings access required.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('to', l.to_email, 'kind', l.kind, 'subject', l.subject, 'at', l.created_at,
                     'status', (select r.status_code from net._http_response r where r.id = l.request_id)) order by l.created_at desc)
                   from (select * from public.email_log order by created_at desc limit 25) l), '[]'::jsonb);
end $$;

revoke all on function public.admin_get_email_settings() from public;
revoke all on function public.admin_set_email(text, text, text, text, boolean) from public;
revoke all on function public.admin_test_email(text) from public;
revoke all on function public.admin_email_result(bigint) from public;
revoke all on function public.admin_email_log() from public;
grant execute on function public.admin_get_email_settings() to authenticated;
grant execute on function public.admin_set_email(text, text, text, text, boolean) to authenticated;
grant execute on function public.admin_test_email(text) to authenticated;
grant execute on function public.admin_email_result(bigint) to authenticated;
grant execute on function public.admin_email_log() to authenticated;

-- Staff invitations also go out by email (people without an account yet get a sign-up link).
do $$
declare def text;
begin
  select pg_get_functiondef('public.org_invite_staff(text[], text)'::regprocedure) into def;
  def := replace(def, '    invited := invited || cleaned;',
$r$    invited := invited || cleaned;
    perform public.email_send(cleaned, org.legal_name || ' invited you to join their PROFILE workspace',
      org.legal_name || ' has invited you to join their workspace on PROFILE as ' || replace(p_role, '_', ' ') || '.' || E'\n\n' ||
      case when exists (select 1 from public.accounts where email = cleaned)
           then 'Sign in and open Workspaces to accept or decline: ' || (select app_url from public.platform_settings where id = 1) || '/workspaces'
           else 'Create a PROFILE account with this email address, then open Workspaces to accept: ' || (select app_url from public.platform_settings where id = 1) || '/workspaces' end ||
      E'\n\nIf you were not expecting this, you can ignore the email and nothing will happen.', 'org_staff_invite');$r$);
  execute def;
end $$;


-- ==================================================================
-- 0027_org_mention_notification.sql
-- ==================================================================
-- §11.4 Organisation Mention System + §5.2 "Activity (org mentioned) → Org
-- Notification" — closes the last missing Feature-Linkage row. When a recorded
-- activity names a registered organisation, that organisation's account is
-- notified in-app (and by email, per its 'profile' preference) exactly as the
-- Master Prompt specifies: "[User Name] referenced [Organisation] in a
-- professional activity. Review and verify."
--
-- Registered the same way as every other event — one row in the central
-- notification_event_types table — so it flows through the identical
-- emit_notification engine (eligibility, block/self/mute checks, preference
-- gating, text templating, grouping) with no bespoke client logic. Idempotent
-- via the existing on-conflict upsert, matching migration 0009's own pattern.
insert into public.notification_event_types (event_type, category, mandatory, self_allowed, group_window, template) values
  ('org_mention', 'profile', false, false, null, '{actor} referenced you in a professional activity: "{title}".')
on conflict (event_type) do update set
  category = excluded.category, mandatory = excluded.mandatory, self_allowed = excluded.self_allowed,
  group_window = excluded.group_window, template = excluded.template;


-- ==================================================================
-- 0028_references.sql
-- ==================================================================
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


-- ==================================================================
-- 0029_journey_setup.sql
-- ==================================================================
-- 0029_journey_setup.sql
-- §8.8.1 Journey Setup: where someone is in their academic or independent-craft journey.
-- Collected during sign-up and editable later in Settings. All three columns are optional and additive:
-- existing rows and existing code keep working with them empty.
--
-- No policy changes are needed. `accounts` already restricts each row to its owner, and column additions
-- inherit that. Nothing here is used for ranking or discovery (§17.1); it only chooses which
-- checklist and guidance a person is shown first (§50.9.5a, §50.9.11).

alter table public.accounts
  add column if not exists journey_stage   text,
  add column if not exists field_of_study  text,
  add column if not exists craft_area      text;

comment on column public.accounts.journey_stage  is 'Sub-stage within an academic or independent-craft career stage, e.g. "Year 1" or "Just starting out" (§50.9.5a).';
comment on column public.accounts.field_of_study is 'Academic journey only. Free text, e.g. "Civil Engineering".';
comment on column public.accounts.craft_area     is 'Independent journey only. Free text, e.g. "Furniture making".';


-- ==================================================================
-- 0030_direct_connect.sql
-- ==================================================================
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


-- ==================================================================
-- 0031_polls_interview_rooms.sql
-- ==================================================================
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


-- ==================================================================
-- 0032_account_integrity.sql
-- ==================================================================
-- 0032: Account integrity (Master Prompt v9 sections 37.17 and 37.25)
-- Before this, the only rule on creating an account was that its id matched the signed-in user. A modified client
-- could create an organisation already marked 'verified' (which can then approve other people's credentials), or
-- take someone else's email address, which every other rule uses to identify a person.
-- PROFILE staff and the service role are unaffected. All statements are re-runnable.

create or replace function public.guard_account_integrity() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or auth.role() = 'service_role' or public.is_platform_staff() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if lower(new.email) is distinct from (select lower(u.email) from auth.users u where u.id = auth.uid()) then
      raise exception 'The account email must match the email you signed up with.' using errcode = '42501';
    end if;
    -- Verification is granted by PROFILE staff, never claimed at sign-up.
    new.registry_level := case when new.account_type = 'organisation' then 'user_submitted' else null end;
    return new;
  end if;
  if new.email is distinct from old.email then
    raise exception 'The account email cannot be changed here.' using errcode = '42501';
  end if;
  if new.account_type is distinct from old.account_type then
    raise exception 'The account type cannot be changed.' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_account_integrity on public.accounts;
create trigger trg_guard_account_integrity before insert or update on public.accounts
  for each row execute function public.guard_account_integrity();

-- ==================================================================
-- 0033_consent_and_age.sql
-- ==================================================================
-- 0033: Consent records (§8.6, §27.4) and a server-side minimum age (§8.5).
-- The app sends both with sign-up as user metadata. APPLY ONLY AFTER that app version is live,
-- otherwise new sign-ups are refused. Accounts created earlier are not affected. Re-runnable.

create table if not exists public.consent_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_group text not null check (document_group in ('identity_and_conduct', 'privacy_and_data')),
  version text not null check (char_length(version) between 1 and 40),
  accepted_at timestamptz not null default now(),
  unique (user_id, document_group, version)
);

-- Date of birth is private: it is kept apart from accounts, which other people can read.
create table if not exists public.account_private (
  user_id uuid primary key references auth.users(id) on delete cascade,
  date_of_birth date not null,
  declared_at timestamptz not null default now()
);

alter table public.consent_records enable row level security;
alter table public.account_private enable row level security;

-- Owners may read their own rows. There are deliberately no insert, update or delete policies.
drop policy if exists consent_records_select_own on public.consent_records;
create policy consent_records_select_own on public.consent_records for select using (user_id = auth.uid());
drop policy if exists account_private_select_own on public.account_private;
create policy account_private_select_own on public.account_private for select using (user_id = auth.uid());

create or replace function public.record_signup_declaration() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb;
  dob date;
  grp text;
begin
  if auth.uid() is null or auth.role() = 'service_role' or public.is_platform_staff() then
    return new;
  end if;
  select coalesce(u.raw_user_meta_data, '{}'::jsonb) into meta from auth.users u where u.id = new.id;

  foreach grp in array array['identity_and_conduct', 'privacy_and_data'] loop
    if coalesce(meta -> 'consents' ->> grp, '') = '' then
      raise exception 'Please accept both agreements to create an account.' using errcode = '42501';
    end if;
    insert into public.consent_records (user_id, document_group, version)
      values (new.id, grp, meta -> 'consents' ->> grp) on conflict do nothing;
  end loop;

  if new.account_type = 'individual' then
    begin
      dob := (meta ->> 'date_of_birth')::date;
    exception when others then
      dob := null;
    end;
    if dob is null or dob > current_date - interval '16 years' then
      raise exception 'You need to be at least 16 to create a PROFILE account.' using errcode = '42501';
    end if;
    insert into public.account_private (user_id, date_of_birth) values (new.id, dob)
      on conflict (user_id) do nothing;
  end if;

  -- User metadata travels inside the sign-in token, so do not leave the date of birth there.
  update auth.users set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) - 'date_of_birth' - 'consents'
    where id = new.id;
  return new;
end $$;

-- AFTER insert: it runs once 0032's checks have passed, and a refusal here still cancels the account row.
drop trigger if exists trg_record_signup_declaration on public.accounts;
create trigger trg_record_signup_declaration after insert on public.accounts
  for each row execute function public.record_signup_declaration();

-- ==================================================================
-- 0034_account_deletion_window.sql
-- ==================================================================
-- 0034: account deletion with a 30-day recovery window (§37.26.6). The database sets the date, hides the profile
-- while the request is open and restores it on cancel. Nothing is deleted automatically. Re-runnable.
alter table public.data_requests add column if not exists purge_after timestamptz;
alter table public.data_requests add column if not exists previous_visibility text;
alter table public.data_requests drop constraint if exists data_requests_status_check;
alter table public.data_requests add constraint data_requests_status_check
  check (status in ('submitted', 'in_review', 'completed', 'declined', 'cancelled'));

create or replace function public.guard_deletion_request() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.purge_after := null;
    new.previous_visibility := null;
    if new.kind = 'delete' then
      if exists (select 1 from data_requests d where d.user_email = new.user_email and d.kind = 'delete' and d.status in ('submitted', 'in_review')) then
        raise exception 'A deletion request is already open.' using errcode = '23505';
      end if;
      new.purge_after := now() + interval '30 days';
      select a.profile_visibility into new.previous_visibility from accounts a where a.email = new.user_email;
      update accounts set profile_visibility = 'private' where email = new.user_email;
    end if;
    return new;
  end if;
  if old.kind = 'delete' and new.status is distinct from old.status then
    if new.status = 'completed' and old.purge_after > now() then
      raise exception 'This account is still inside its recovery window.' using errcode = '42501';
    end if;
    if new.status in ('declined', 'cancelled') and old.previous_visibility is not null then
      -- Only undo our own change: if the person has since chosen another setting, keep theirs.
      update accounts set profile_visibility = old.previous_visibility
        where email = old.user_email and profile_visibility = 'private';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_deletion_request on public.data_requests;
create trigger trg_guard_deletion_request before insert or update on public.data_requests
  for each row execute function public.guard_deletion_request();

create or replace function public.cancel_account_deletion() returns void
language plpgsql security definer set search_path = public as $$
begin
  update data_requests set status = 'cancelled', resolved_at = now()
    where user_email = current_account_email() and kind = 'delete' and status in ('submitted', 'in_review');
  if not found then raise exception 'There is no open deletion request.'; end if;
end $$;
revoke all on function public.cancel_account_deletion() from public, anon;
grant execute on function public.cancel_account_deletion() to authenticated;

-- Fix from 0019: an email stored with capital letters matched nothing, so nobody, not even its owner, could read
-- the account. Only the first comparison changes.
create or replace function public.can_see_account(target text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.accounts a
    where lower(a.email) = lower(target)
      and (
        a.profile_visibility = 'public'
        or a.email = public.current_account_email()
        or public.is_platform_staff()
        or (
          a.profile_visibility = 'discoverable'
          and exists (
            select 1 from public.accounts v
            where v.email = public.current_account_email()
              and v.account_type = 'organisation'
              and v.registry_level in ('verified', 'recognized')
          )
        )
        or public.are_connected(a.email, public.current_account_email())
        or exists (
          select 1
          from public.conversation_participants p1
          join public.conversation_participants p2 on p1.conversation_id = p2.conversation_id
          where p1.participant_email = a.email and p2.participant_email = public.current_account_email()
        )
      )
  )
$$;
