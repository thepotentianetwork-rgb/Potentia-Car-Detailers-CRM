-- Step 2: apply ONLY after the new frontend (uses the RPCs) is live.
-- Anonymous visitors (and signed-in customers) can no longer read/enumerate the
-- tenants table or its internal settings. Owners/staff read their own tenant row;
-- Potentia admins keep full access via the existing "potentia_admin manages tenants" policy.
begin;
drop policy if exists "tenants are publicly readable" on public.tenants;
create policy "staff read own tenant" on public.tenants
  for select to authenticated
  using (is_tenant_staff() and id = current_tenant_id());
revoke all on public.tenants from anon;
commit;

-- ROLLBACK:
-- -- Restores the exact prior state of tenants access.
-- begin;
-- drop policy if exists "staff read own tenant" on public.tenants;
-- create policy "tenants are publicly readable" on public.tenants
--   for select to public using (true);
-- grant delete, insert, references, select, trigger, truncate, update on public.tenants to anon;
-- commit;
