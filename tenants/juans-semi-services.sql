-- ============================================================================
-- Juan's Auto Detailing: add Semi truck services.
-- Target: Supabase project tzopofqahgenotfxkyzf ("Auto Detailing Portal").
--
-- Safe to re-run: each service is inserted only if Juan's tenant does not
-- already have a service with the same English name. Existing rows (prices,
-- Spanish, descriptions, sort order) are never updated or deleted.
-- Wrapped in one transaction. Does not touch other tenants.
--
-- Prices are starting prices ("from $250" / "from $200"); the final job
-- total may be higher depending on location. Slot lengths are estimates
-- Juan can change in the owner Services tab:
--   Semi — Full interior: 300 min (4 – 5 hrs)
--   Semi — Exterior:      180 min (2 – 3 hrs)
--
-- Display copy ("From", the location note, and the Semi trucks grouping)
-- lives in src/tenants/juans-auto-detailing.js, keyed by these names.
-- ============================================================================

begin;

insert into public.services (
  tenant_id, name, name_es, description, description_es,
  price_cents, duration_min, is_premium, active, sort_order
)
select
  t.id,
  v.name,
  v.name_es,
  v.description,
  v.description_es,
  v.price_cents,
  v.duration_min,
  false,
  true,
  coalesce((
    select max(s.sort_order) from public.services s where s.tenant_id = t.id
  ), 0) + v.pos
from public.tenants t
cross join (values
  ('Semi — Full interior',
   'Semi — Interior completo',
   'Full interior detail of the semi cab.',
   'Detallado completo del interior de la cabina del semi.',
   25000, 300, 1),
  ('Semi — Exterior',
   'Semi — Exterior',
   'Exterior wash and detail of the semi.',
   'Lavado y detallado del exterior del semi.',
   20000, 180, 2)
) as v(name, name_es, description, description_es, price_cents, duration_min, pos)
where t.slug = 'juans-auto-detailing'
  and not exists (
    select 1 from public.services s where s.tenant_id = t.id and s.name = v.name
  );

commit;

-- Read-only check after applying:
-- select s.name, s.name_es, s.price_cents / 100 as price, s.duration_min, s.sort_order, s.active
--   from public.services s
--   join public.tenants t on t.id = s.tenant_id
--  where t.slug = 'juans-auto-detailing'
--  order by s.sort_order;
