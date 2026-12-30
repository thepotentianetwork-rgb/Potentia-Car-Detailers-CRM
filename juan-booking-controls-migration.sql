-- Juan's Auto Detailing: cancellation records, payment dates and blocked days.
-- Target: Supabase project tzopofqahgenotfxkyzf ("Auto Detailing Portal").
-- Additive only: new nullable columns, one new table, new functions and new
-- triggers. No existing booking, customer or function is changed or deleted.
-- Every trigger and write policy is limited to the juans-auto-detailing tenant.

begin;
set local lock_timeout = '5s';

alter table public.bookings
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancellation_reason text,
  add column if not exists paid_date date;

create table if not exists public.blocked_days (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references public.tenants(id),
  blocked_date date,
  weekday      smallint check (weekday between 0 and 6), -- 0 = Sunday
  note         text check (note is null or char_length(note) <= 200),
  created_at   timestamptz not null default now(),
  constraint blocked_days_one_kind check (
    (blocked_date is not null and weekday is null)
    or (blocked_date is null and weekday is not null)
  )
);
create unique index if not exists blocked_days_tenant_date_key
  on public.blocked_days (tenant_id, blocked_date) where blocked_date is not null;
create unique index if not exists blocked_days_tenant_weekday_key
  on public.blocked_days (tenant_id, weekday) where weekday is not null;

alter table public.blocked_days enable row level security;
revoke all on public.blocked_days from public, anon, authenticated;
grant select, insert, delete on public.blocked_days to authenticated;
grant all on public.blocked_days to service_role;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'blocked_days'
                 and policyname = 'juan staff manage blocked days') then
    create policy "juan staff manage blocked days" on public.blocked_days
      for all to authenticated
      using (
        exists (select 1 from public.get_public_tenant_by_id(blocked_days.tenant_id) t where t.slug = 'juans-auto-detailing')
        and (public.is_potentia_admin()
             or (public.is_tenant_staff() and blocked_days.tenant_id = public.current_tenant_id()))
      )
      with check (
        exists (select 1 from public.get_public_tenant_by_id(blocked_days.tenant_id) t where t.slug = 'juans-auto-detailing')
        and (public.is_potentia_admin()
             or (public.is_tenant_staff() and blocked_days.tenant_id = public.current_tenant_id()))
      );
  end if;
end $$;

-- Public booking page: which days are unavailable. Never returns private notes.
create or replace function public.get_public_blocked_days(p_tenant_id uuid)
returns table (blocked_date date, weekday smallint)
language sql stable security definer set search_path = ''
as $$
  select d.blocked_date, d.weekday
    from public.blocked_days d
    join public.tenants t on t.id = d.tenant_id
   where d.tenant_id = p_tenant_id
     and t.slug = 'juans-auto-detailing'
     and t.status <> 'suspended'
     and (d.weekday is not null or d.blocked_date >= (now() at time zone t.timezone)::date - 1)
$$;

-- Serialize blocking with public booking inserts for the same business.
create or replace function public.lock_blocked_days_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_tenant uuid;
begin
  if tg_op = 'DELETE' then v_tenant := old.tenant_id; else v_tenant := new.tenant_id; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_tenant::text || '|blocked-days', 0));
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

-- Public / customer requests are inserted as 'pending'. Staff can still add a
-- booking themselves (created as 'approved'), e.g. the Facebook booking.
create or replace function public.enforce_blocked_days()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'pending'
     and exists (select 1 from public.tenants t where t.id = new.tenant_id and t.slug = 'juans-auto-detailing') then
    perform pg_advisory_xact_lock_shared(hashtextextended(new.tenant_id::text || '|blocked-days', 0));
    if exists (
      select 1 from public.blocked_days d
       where d.tenant_id = new.tenant_id
         and (d.blocked_date = new.booking_date or d.weekday = extract(dow from new.booking_date)::int)
    ) then
      raise exception 'This day is unavailable. Please pick another day.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

-- Record cancellation and payment dates, whichever dashboard screen made the
-- change. A cancelled booking stays cancelled (a stale screen can't revive it).
create or replace function public.record_booking_control_changes()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_today date;
begin
  select (now() at time zone t.timezone)::date into v_today
    from public.tenants t
   where t.id = new.tenant_id and t.slug = 'juans-auto-detailing';
  if not found then return new; end if;

  if old.status = 'cancelled' and new.status is distinct from 'cancelled' then
    raise exception 'This booking was cancelled and cannot be reopened.' using errcode = 'P0001';
  end if;

  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    if old.status <> 'approved' then
      raise exception 'Only approved bookings can be cancelled.' using errcode = 'P0001';
    end if;
    new.cancelled_at := now();
    new.cancellation_reason := nullif(btrim(coalesce(new.cancellation_reason, '')), '');
    if char_length(new.cancellation_reason) > 500 then
      raise exception 'Cancellation reason must be 500 characters or fewer.' using errcode = 'P0001';
    end if;
  end if;

  if new.paid is distinct from old.paid then
    if old.status = 'cancelled' or new.status = 'cancelled' then
      if not (new.status = 'cancelled' and old.status is distinct from 'cancelled') then
        raise exception 'A cancelled booking''s payment cannot be changed.' using errcode = 'P0001';
      end if;
    end if;
    if new.paid then
      if new.status not in ('approved', 'completed') then
        raise exception 'Only approved or completed bookings can be marked paid.' using errcode = 'P0001';
      end if;
      new.paid_date := coalesce(new.paid_date, v_today);
      if new.paid_date > v_today then
        raise exception 'The paid date cannot be in the future.' using errcode = 'P0001';
      end if;
    else
      new.paid_date := null;
      new.payment_method := null;
    end if;
  end if;

  return new;
end;
$$;

do $$
begin
  if not exists (select 1 from pg_trigger where tgrelid = 'public.blocked_days'::regclass and tgname = 'blocked_days_lock') then
    create trigger blocked_days_lock before insert or delete on public.blocked_days
      for each row execute function public.lock_blocked_days_change();
  end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.bookings'::regclass and tgname = 'bookings_enforce_blocked_days') then
    create trigger bookings_enforce_blocked_days before insert on public.bookings
      for each row execute function public.enforce_blocked_days();
  end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.bookings'::regclass and tgname = 'bookings_record_control_changes') then
    create trigger bookings_record_control_changes before update on public.bookings
      for each row execute function public.record_booking_control_changes();
  end if;
end $$;

revoke all on function public.get_public_blocked_days(uuid) from public, anon, authenticated;
grant execute on function public.get_public_blocked_days(uuid) to anon, authenticated, service_role;
revoke all on function public.lock_blocked_days_change() from public, anon, authenticated;
revoke all on function public.enforce_blocked_days() from public, anon, authenticated;
revoke all on function public.record_booking_control_changes() from public, anon, authenticated;

notify pgrst, 'reload schema';
commit;
