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
