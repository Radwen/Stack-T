INSERT INTO public.integration_credentials (
  user_id,
  integration_id,
  credential_type,
  secret_value
)
SELECT
  user_id,
  'slack',
  'oauth_token',
  slack_token
FROM public.profiles
WHERE slack_token IS NOT NULL
ON CONFLICT (user_id, integration_id, credential_type)
DO UPDATE SET
  secret_value = EXCLUDED.secret_value,
  updated_at = now();

INSERT INTO public.integration_credentials (
  user_id,
  integration_id,
  credential_type,
  secret_value
)
SELECT
  user_id,
  'hubspot',
  'oauth_token',
  hubspot_token
FROM public.profiles
WHERE hubspot_token IS NOT NULL
ON CONFLICT (user_id, integration_id, credential_type)
DO UPDATE SET
  secret_value = EXCLUDED.secret_value,
  updated_at = now();

INSERT INTO public.integration_credentials (
  user_id,
  integration_id,
  credential_type,
  secret_value
)
SELECT
  user_id,
  'notion',
  'oauth_token',
  notion_token
FROM public.profiles
WHERE notion_token IS NOT NULL
ON CONFLICT (user_id, integration_id, credential_type)
DO UPDATE SET
  secret_value = EXCLUDED.secret_value,
  updated_at = now();

UPDATE public.profiles
SET
  slack_token = NULL,
  hubspot_token = NULL,
  notion_token = NULL
WHERE slack_token IS NOT NULL
  OR hubspot_token IS NOT NULL
  OR notion_token IS NOT NULL;
