# Notion Integration Audit

Last checked: 2026-05-04.

## Current Repo Status

Notion is visibility-only in Stack-T today.

| Capability | Stack-T status | Evidence |
| --- | --- | --- |
| OAuth connect | live | `notion-oauth` Edge Function exists and exchanges OAuth codes for provider tokens. |
| List users | live | `list-notion-users` verifies a Supabase caller, calls `GET /v1/users`, paginates results, and labels person/bot users. |
| Invite/create workspace member | planned | Not supported by the normal public Notion OAuth API used by this connector. |
| Remove/deprovision workspace member | planned | Not supported by the normal public Notion OAuth API used by this connector. |
| Seat usage | planned | Public user listing can support assigned-user estimates, but purchased/free seats are not automated. |
| Billing and renewals | planned | Use Stack-T contracts/manual subscription data until a reliable billing source is implemented. |

## Notion API Evidence

Official Notion docs say `GET /v1/users` returns a paginated list of workspace users, requires the Notion version header, and requires the connection to have user information capabilities. The response can include person users and bot users; guests are not included by the list endpoint.

Notion's user object docs point provisioning to SCIM, not the normal public API. Notion's SCIM help page says SCIM can create, remove, update, retrieve, and find members, but the feature is only available on Enterprise plans.

## Stack-T Decision

Keep Notion as a live read/list connector and do not show create/delete as partial lifecycle actions for the normal OAuth connector.

If a design partner needs Notion lifecycle automation, build it as a separate Enterprise SCIM connector:

1. Add a `notion_scim` capability profile or explicit SCIM mode.
2. Store a SCIM token server-side only.
3. Implement list/create/remove against Notion SCIM endpoints.
4. Keep the normal Notion OAuth connector visibility-only.
