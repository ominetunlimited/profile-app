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
