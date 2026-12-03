-- Step 1 (additive, safe): public-only tenant lookups. Nothing existing changes.
create or replace function public.get_public_tenant(p_slug text)
returns table (
  id uuid, name text, slug text, industry text, tagline text,
  business_hours jsonb, booking_granularity_min integer,
  mobile_travel_buffer_min integer, timezone text
)
language sql stable security definer set search_path = public as $$
  select t.id, t.name, t.slug, t.industry, t.tagline, t.business_hours,
         t.booking_granularity_min, t.mobile_travel_buffer_min, t.timezone
  from public.tenants t where t.slug = p_slug limit 1
$$;

create or replace function public.get_public_tenant_by_id(p_id uuid)
returns table (
  id uuid, name text, slug text, industry text, tagline text,
  business_hours jsonb, booking_granularity_min integer,
  mobile_travel_buffer_min integer, timezone text
)
language sql stable security definer set search_path = public as $$
  select t.id, t.name, t.slug, t.industry, t.tagline, t.business_hours,
         t.booking_granularity_min, t.mobile_travel_buffer_min, t.timezone
  from public.tenants t where t.id = p_id limit 1
$$;

revoke all on function public.get_public_tenant(text) from public;
revoke all on function public.get_public_tenant_by_id(uuid) from public;
grant execute on function public.get_public_tenant(text) to anon, authenticated, service_role;
grant execute on function public.get_public_tenant_by_id(uuid) to anon, authenticated, service_role;
