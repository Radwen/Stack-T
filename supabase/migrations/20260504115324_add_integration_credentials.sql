CREATE TABLE IF NOT EXISTS public.integration_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  integration_id text NOT NULL,
  credential_type text NOT NULL DEFAULT 'api_key',
  secret_value text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, integration_id, credential_type)
);

ALTER TABLE public.integration_credentials ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.integration_credentials IS
  'Server-side integration credential storage. No client SELECT policy is defined; Edge Functions access this table with service-role after verifying the caller.';

CREATE INDEX IF NOT EXISTS idx_integration_credentials_user_integration
  ON public.integration_credentials (user_id, integration_id);

CREATE OR REPLACE FUNCTION public.update_integration_credentials_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS update_integration_credentials_updated_at
  ON public.integration_credentials;

CREATE TRIGGER update_integration_credentials_updated_at
  BEFORE UPDATE ON public.integration_credentials
  FOR EACH ROW
  EXECUTE FUNCTION public.update_integration_credentials_updated_at();

UPDATE public.profiles
SET onoff_api_key = NULL
WHERE onoff_api_key IS NOT NULL;
