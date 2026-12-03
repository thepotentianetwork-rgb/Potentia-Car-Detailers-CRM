-- Undo 03_hide_tenants.sql exactly (restores previous statuses, policies, view, functions).
begin;
update public.tenants set status = 'active' where slug in ('apex-detailing', 'route-six-auto');

create or replace view public.public_availability as
  select booking_date, start_time, duration_min, type, status, tenant_id
  from public.bookings
  where status <> all (array['declined'::text, 'cancelled'::text]);

drop policy if exists "inventory is publicly readable" on public.inventory_vehicles;
create policy "inventory is publicly readable" on public.inventory_vehicles for select to public using (true);

drop policy if exists "active addons are publicly readable" on public.service_addons;
create policy "active addons are publicly readable" on public.service_addons for select to public
  using (active or (is_tenant_staff() and tenant_id = current_tenant_id()) or is_potentia_admin());

drop policy if exists "active services are publicly readable" on public.services;
create policy "active services are publicly readable" on public.services for select to public
  using (active or (is_tenant_staff() and tenant_id = current_tenant_id()) or is_potentia_admin());

create or replace function public.get_public_tenant(p_slug text)
returns table (id uuid, name text, slug text, industry text, tagline text, business_hours jsonb,
  booking_granularity_min integer, mobile_travel_buffer_min integer, timezone text)
language sql stable security definer set search_path = public as $$
  select t.id, t.name, t.slug, t.industry, t.tagline, t.business_hours,
         t.booking_granularity_min, t.mobile_travel_buffer_min, t.timezone
  from public.tenants t where t.slug = p_slug limit 1
$$;
create or replace function public.get_public_tenant_by_id(p_id uuid)
returns table (id uuid, name text, slug text, industry text, tagline text, business_hours jsonb,
  booking_granularity_min integer, mobile_travel_buffer_min integer, timezone text)
language sql stable security definer set search_path = public as $$
  select t.id, t.name, t.slug, t.industry, t.tagline, t.business_hours,
         t.booking_granularity_min, t.mobile_travel_buffer_min, t.timezone
  from public.tenants t where t.id = p_id limit 1
$$;

drop function if exists public.is_public_tenant(uuid);
commit;
