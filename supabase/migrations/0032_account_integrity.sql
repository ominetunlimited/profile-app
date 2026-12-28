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
