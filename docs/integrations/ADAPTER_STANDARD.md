# Stack-T Integration Adapter Standard

This is the checklist every connector must satisfy before Stack-T claims it as live.

## Capability Status Rules

- `live`: UI, hook, Edge Function, auth/scopes, execution wiring, and safe error handling exist in this repo.
- `partial`: useful code exists, but the action is limited by plan/API caveats, missing execution wiring, or unverified credentials.
- `planned`: no reliable implementation path exists yet.

Never mark a capability `live` because a modal, hook, or third-party API endpoint exists by itself.

## Adapter Contract

Each integration should be represented in `src/config/integrationCatalog.ts` with:

- auth type: OAuth, API key, service account, or planned/manual
- capabilities: `listUsers`, `createUser`, `suspendUser`, `deleteUser`, `seatUsage`, `billing`, `renewals`
- Edge Function names for implemented capabilities
- required OAuth scopes or Supabase function secrets
- caveats for plan limits, destructive semantics, and missing billing APIs

Executable workflow actions also need a matching entry in `src/config/workflowActions.ts`. The Edge Function must exist before the action can be executable.

## Backend Requirements

For every Supabase Edge Function:

- verify the caller with the `Authorization` bearer token
- check ownership/admin role before lifecycle or finance actions
- keep service-role keys and third-party secrets server-side only
- store OAuth tokens and API keys in `integration_credentials`; do not persist them in profile columns or browser storage
- sanitize OAuth `return_url`/`state` before redirecting back to the browser
- validate request bodies explicitly
- never log OAuth tokens, API keys, authorization headers, generated passwords, contract text, or raw vendor error payloads that may contain secrets
- prefer suspend, deactivate, or block sign-in before hard delete

## Lifecycle Requirements

Lifecycle integrations must support:

- a preview/review step before execution
- per-tool result states: success, failed, blocked, skipped, manual required
- audit events with actor, target user, tool, action, status, and timestamp
- no simulated success for real actions

Offboarding must target an existing provider user id when the connector supports user listing.

## Billing Requirements

Billing capabilities are only live when Stack-T can derive data from a real source:

- vendor API
- contract record
- invoice ingestion
- manual subscription record

The UI must label the source clearly. Empty analytics arrays or static dashboard cards do not count as billing automation.

## New Integration Checklist

1. Add or update the catalog item in `src/config/integrationCatalog.ts`.
2. Add or update the hook/modal only for the supported connection method.
3. Add Edge Functions under `supabase/functions/*` for backend calls.
4. Add workflow actions only after the Edge Function exists.
5. Add Supabase function secret names to `.env.example` or setup docs.
6. Run:

```sh
npx tsc --noEmit
npm run lint
npm run build
```

7. If credentials exist, test with a safe dev account before marking actions live.

## Current Truth Notes

- Google Workspace and Microsoft 365 are the first lifecycle connectors to validate with real test tenants.
- Slack is list-users live. Invite/remove require Enterprise Grid Admin API support and must stay non-executable until `manage-slack-user` exists and is tested.
- HubSpot is list-users live. HubSpot create/update/archive are API-supported but remain partial until a tested `manage-hubspot-user` Edge Function exists with `settings.users.write`.
- Notion is list-users live. Normal Notion OAuth stays visibility-only; invite/remove requires Enterprise SCIM and should be modeled as a separate connector mode.
- Slack, HubSpot, Notion, and OnOff store steady-state credentials server-side in `integration_credentials`.
- OnOff stores the API key server-side and uses Edge Functions for list/manage calls. Keep it limited until safer suspend/deactivate semantics are confirmed.
