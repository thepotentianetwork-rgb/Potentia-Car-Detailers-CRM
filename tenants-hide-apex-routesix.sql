-- Hide Apex Auto Detailing and Route Six Auto (no deletions). "Hidden" = tenants.status 'suspended'
-- (an existing allowed value). Previous statuses: both 'active'; Juan's is 'trial' (untouched).
begin;

-- helper: true when the tenant exists and is not hidden (definer, so anon needn't read tenants)
create or replace function public.is_public_tenant(p_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.tenants where id = p_id and status <> 'suspended')
$$;
revoke all on function public.is_public_tenant(uuid) from public;
grant execute on function public.is_public_tenant(uuid) to anon, authenticated, service_role;

-- public tenant lookups skip hidden tenants
create or replace function public.get_public_tenant(p_slug text)
returns table (id uuid, name text, slug text, industry text, tagline text, business_hours jsonb,
  booking_granularity_min integer, mobile_travel_buffer_min integer, timezone text)
language sql stable security definer set search_path = public as $$
  select t.id, t.name, t.slug, t.industry, t.tagline, t.business_hours,
         t.booking_granularity_min, t.mobile_travel_buffer_min, t.timezone
  from public.tenants t where t.slug = p_slug and t.status <> 'suspended' limit 1
$$;
create or replace function public.get_public_tenant_by_id(p_id uuid)
returns table (id uuid, name text, slug text, industry text, tagline text, business_hours jsonb,
  booking_granularity_min integer, mobile_travel_buffer_min integer, timezone text)
language sql stable security definer set search_path = public as $$
  select t.id, t.name, t.slug, t.industry, t.tagline, t.business_hours,
         t.booking_granularity_min, t.mobile_travel_buffer_min, t.timezone
  from public.tenants t where t.id = p_id and t.status <> 'suspended' limit 1
$$;

-- public reads of services, add-ons, inventory and availability skip hidden tenants
drop policy if exists "active services are publicly readable" on public.services;
create policy "active services are publicly readable" on public.services for select to public
  using ((active and public.is_public_tenant(tenant_id))
         or (is_tenant_staff() and tenant_id = current_tenant_id()) or is_potentia_admin());

drop policy if exists "active addons are publicly readable" on public.service_addons;
create policy "active addons are publicly readable" on public.service_addons for select to public
  using ((active and public.is_public_tenant(tenant_id))
         or (is_tenant_staff() and tenant_id = current_tenant_id()) or is_potentia_admin());

drop policy if exists "inventory is publicly readable" on public.inventory_vehicles;
create policy "inventory is publicly readable" on public.inventory_vehicles for select to public
  using (public.is_public_tenant(tenant_id));
-- (staff/admin keep access through their existing "manages ... inventory" policies)

create or replace view public.public_availability as
  select booking_date, start_time, duration_min, type, status, tenant_id
  from public.bookings
  where status <> all (array['declined'::text, 'cancelled'::text])
    and public.is_public_tenant(tenant_id);

-- finally hide the two tenants
update public.tenants set status = 'suspended' where slug in ('apex-detailing', 'route-six-auto');
commit;
