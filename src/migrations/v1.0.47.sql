-- v1.0.47 - Hide private delivery links from anonymous product queries.
-- Preserve the column and type for existing clients; delivery remains in products.
CREATE OR REPLACE VIEW public.public_products AS
SELECT
  p.id, p.name, p.description, p.price, p.price_real, p.price_fake, p.sku,
  p.category, p.currency, p.image_url, p.active, NULL::text AS redirect_link,
  p.is_order_bump, p.is_upsell, p.visible_in_member_area, p.for_sale,
  p.member_area_action, p.member_area_checkout_id, p.saas_plan_slug,
  p.member_area_id, p.created_at
FROM public.products p
WHERE COALESCE(p.active, true) = true;

NOTIFY pgrst, 'reload schema';

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'schema_migrations'
  ) THEN
    INSERT INTO public.schema_migrations(version, description, success, execution_time_ms)
    VALUES ('1.0.47', 'Hide private delivery links from public product projection', true, 0)
    ON CONFLICT (version) DO UPDATE SET
      description = EXCLUDED.description,
      success = EXCLUDED.success,
      execution_time_ms = EXCLUDED.execution_time_ms,
      executed_at = timezone('utc'::text, now()),
      error_log = NULL;
  END IF;
END $$;

DO $$
DECLARE
  target_id UUID;
  applied_at TIMESTAMP WITH TIME ZONE := timezone('utc'::text, now());
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'system_info'
  ) THEN
    RETURN;
  END IF;

  SELECT id INTO target_id FROM public.system_info LIMIT 1;

  IF target_id IS NULL THEN
    INSERT INTO public.system_info(
      db_version,
      updated_at,
      last_update_at,
      last_applied_migration_version,
      last_applied_migration_at,
      deployment_provider,
      deployment_status
    )
    VALUES (
      '1.0.47',
      applied_at,
      applied_at,
      '1.0.47',
      applied_at,
      'vercel',
      'legacy'
    );
    RETURN;
  END IF;

  UPDATE public.system_info
  SET db_version = '1.0.47',
      updated_at = applied_at,
      last_update_at = applied_at,
      last_applied_migration_version = '1.0.47',
      last_applied_migration_at = applied_at
  WHERE id = target_id;
END $$;
