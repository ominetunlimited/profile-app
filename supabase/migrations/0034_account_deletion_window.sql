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
