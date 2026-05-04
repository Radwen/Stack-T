# Environment And Secrets

Stack-T uses two separate env surfaces.

## Frontend `.env.local`

These values are compiled into the Vite browser app, so they must be public or non-secret:

```sh
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
VITE_GOOGLE_CLIENT_ID=
VITE_MICROSOFT_CLIENT_ID=
VITE_NOTION_CLIENT_ID=
VITE_DEV_AUTH_BYPASS=false
VITE_DEV_ADMIN_EMAIL=admin@stack-t.local
```

Do not put service-role keys, OAuth client secrets, API keys, provider tokens, or customer exports in Vite variables.

## Integration Credentials

Provider tokens and API keys must not be stored in browser storage or client-readable profile fields for steady-state use.

Use `public.integration_credentials` for connector secrets:

- OAuth tokens: `credential_type = 'oauth_token'`
- API keys: `credential_type = 'api_key'`
- `integration_id` should match the catalog id, for example `slack`, `hubspot`, `notion`, or `onoff`

The table intentionally has RLS enabled without client-readable policies. Edge Functions read or write it with the service-role key only after verifying the caller from the Supabase bearer token.

Current local MVP caveat: Slack, HubSpot, and Notion OAuth callbacks still return the provider token to the browser once so the authenticated app can store it through `manage-integration-credential`. Callback redirects must stay limited to the configured `FRONTEND_URL` origin or localhost, and the token must be removed from the URL immediately after storage.

## Supabase Edge Function Secrets

These belong server-side in Supabase secrets:

```sh
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
FRONTEND_URL=
HUBSPOT_CLIENT_ID=
HUBSPOT_CLIENT_SECRET=
SLACK_CLIENT_ID=
SLACK_CLIENT_SECRET=
NOTION_CLIENT_ID=
NOTION_CLIENT_SECRET=
OPENAI_API_KEY=
MISTRAL_API_KEY=
```

Local example:

```sh
cp supabase/functions/.env.example supabase/functions/.env
supabase secrets set --env-file supabase/functions/.env
```

Remote example, only after explicit approval:

```sh
supabase secrets set SUPABASE_URL="https://your-project-ref.supabase.co"
supabase secrets set SUPABASE_SERVICE_ROLE_KEY="..."
```

## Checks

Run:

```sh
npm run verify:env
npm run verify:edge-security
npm run verify:secrets
```

These checks compare env examples against the variables referenced by the frontend and Edge Functions, catch duplicate keys, guard against hardcoded Slack client IDs returning to the UI, verify critical Edge Functions authenticate callers before using provider tokens/API keys, and scan repo files for common secret-token patterns.

They also guard the credential boundary: OAuth/API credentials belong in `integration_credentials`, OAuth callback redirects must sanitize `return_url`/`state`, and Edge Functions must avoid logging raw token exchange payloads.
