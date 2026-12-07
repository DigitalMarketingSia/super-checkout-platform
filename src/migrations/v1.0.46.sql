-- v1.0.46 - Add provider-neutral deployment metadata and private audit records.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'system_info'
  ) THEN
    ALTER TABLE public.system_info
      ADD COLUMN IF NOT EXISTS deployment_provider TEXT,
      ADD COLUMN IF NOT EXISTS deployment_status TEXT,
      ADD COLUMN IF NOT EXISTS deployment_account_id TEXT,
      ADD COLUMN IF NOT EXISTS deployment_team_id TEXT,
      ADD COLUMN IF NOT EXISTS deployment_project_id TEXT,
      ADD COLUMN IF NOT EXISTS deployment_site_id TEXT,
      ADD COLUMN IF NOT EXISTS deployment_canonical_domain TEXT,
      ADD COLUMN IF NOT EXISTS deployment_release_id TEXT,
      ADD COLUMN IF NOT EXISTS deployment_release_version TEXT,
      ADD COLUMN IF NOT EXISTS deployment_last_health_at TIMESTAMP WITH TIME ZONE;

    UPDATE public.system_info
    SET deployment_provider = 'vercel'
    WHERE deployment_provider IS NULL
       OR BTRIM(deployment_provider) = ''
       OR LOWER(BTRIM(deployment_provider)) NOT IN ('vercel', 'netlify');

    UPDATE public.system_info
    SET deployment_status = 'legacy'
    WHERE deployment_status IS NULL
       OR BTRIM(deployment_status) = ''
       OR LOWER(BTRIM(deployment_status)) NOT IN ('legacy', 'provisioning', 'ready', 'failed', 'revoked');

    ALTER TABLE public.system_info
      ALTER COLUMN deployment_provider SET DEFAULT 'vercel',
      ALTER COLUMN deployment_provider SET NOT NULL,
      ALTER COLUMN deployment_status SET DEFAULT 'legacy',
      ALTER COLUMN deployment_status SET NOT NULL;

    ALTER TABLE public.system_info
      DROP CONSTRAINT IF EXISTS system_info_deployment_provider_check,
      DROP CONSTRAINT IF EXISTS system_info_deployment_status_check;

    ALTER TABLE public.system_info
      ADD CONSTRAINT system_info_deployment_provider_check
        CHECK (deployment_provider IN ('vercel', 'netlify')),
      ADD CONSTRAINT system_info_deployment_status_check
        CHECK (deployment_status IN ('legacy', 'provisioning', 'ready', 'failed', 'revoked'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.deployment_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL CHECK (provider IN ('vercel', 'netlify')),
  action TEXT NOT NULL,
  status TEXT NOT NULL,
  actor_user_id UUID,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc'::text, now()),
  CHECK (char_length(BTRIM(action)) BETWEEN 1 AND 80),
  CHECK (char_length(BTRIM(status)) BETWEEN 1 AND 80),
  CHECK (
    NOT metadata ?| ARRAY[
      'access_token',
      'refresh_token',
      'token',
      'api_key',
      'client_secret',
      'private_key',
      'password'
    ]
  )
);

ALTER TABLE public.deployment_audit_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.deployment_audit_log FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.deployment_audit_log TO service_role;

COMMENT ON TABLE public.deployment_audit_log IS
  'Append-only server-side audit for provider provisioning, deployment and release events. OAuth tokens and secrets are forbidden.';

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
    VALUES ('1.0.46', 'Add provider-neutral deployment metadata and private audit records', true, 0)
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
      '1.0.46',
      applied_at,
      applied_at,
      '1.0.46',
      applied_at,
      'vercel',
      'legacy'
    );
    RETURN;
  END IF;

  UPDATE public.system_info
  SET db_version = '1.0.46',
      updated_at = applied_at,
      last_update_at = applied_at,
      last_applied_migration_version = '1.0.46',
      last_applied_migration_at = applied_at
  WHERE id = target_id;
END $$;
