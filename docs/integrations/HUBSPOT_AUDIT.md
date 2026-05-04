# HubSpot Integration Audit

Last checked: 2026-05-04.

## Current Repo Status

HubSpot is visibility-only in Stack-T today.

| Capability | Stack-T status | Evidence |
| --- | --- | --- |
| OAuth connect | live | `hubspot-oauth` Edge Function exists and requests `oauth settings.users.read`. |
| List users | live | `list-hubspot-users` verifies a Supabase caller, calls HubSpot user provisioning users, and paginates results. |
| Create user | partial | HubSpot API supports it, but Stack-T has no tested write Edge Function or UI execution path. |
| Update user / roles / teams | partial | HubSpot API supports it, but Stack-T has no tested write Edge Function or workflow action. |
| Archive/deprovision user | partial | HubSpot API supports it, but Stack-T has no tested write Edge Function, confirmation flow, or live test evidence. |
| Seat usage | planned | User list can support assigned-seat estimates, but purchased/free seats are not automated. |
| Billing and renewals | planned | Use Stack-T contracts/manual subscription data until a reliable billing source is implemented. |

## HubSpot API Evidence

Official HubSpot docs say the user provisioning endpoints can provision and deprovision account users. The current API exposes:

- `GET /settings/users/2026-03` to retrieve users.
- `POST /settings/users/2026-03` to create users.
- `PUT /settings/users/2026-03/{userId}` to modify users.
- `DELETE /settings/users/2026-03/{userId}` to archive users.

Scopes from the official scope table:

- `settings.users.read`: view account users and permissions.
- `settings.users.write`: create users, assign permissions/roles, and delete users.
- `settings.billing.write`: may be required when changing permission sets that have paid seats attached.

## Stack-T Decision

Keep HubSpot as a live read/list connector and a partial lifecycle connector.

Do not add HubSpot to executable lifecycle actions until Stack-T has:

1. a `manage-hubspot-user` Edge Function,
2. body validation for create/update/archive,
3. destructive action confirmation,
4. audit log writes,
5. OAuth scopes upgraded to include `settings.users.write`,
6. live dev-portal validation with non-production users.

## Recommended Next Build

Implement offboarding first:

1. Add optional write OAuth scope behind a reconnect flow.
2. Implement `manage-hubspot-user` with an `archive` action only.
3. Accept either HubSpot user id or email with `idProperty=EMAIL`.
4. Mark `deleteUser` live only after successful dev-portal validation.
