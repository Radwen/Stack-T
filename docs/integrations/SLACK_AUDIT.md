# Slack Integration Audit

Last checked: 2026-05-04.

## Current Repo Status

Slack is a live visibility connector in Stack-T.

| Capability | Stack-T status | Evidence |
| --- | --- | --- |
| OAuth connect | live | `slack-oauth` Edge Function starts Slack OAuth and exchanges the code for a user access token. |
| List users | live | `list-slack-users` verifies a Supabase caller, calls `users.list`, paginates with cursors, and maps active/admin/bot/deleted states. |
| Invite user | partial | Slack has `admin.users.invite`, but it is Enterprise Grid Admin API functionality and Stack-T has no tested write Edge Function. |
| Remove/deactivate user | partial | Slack has `admin.users.remove`, but it is Enterprise Grid Admin API functionality and Stack-T has no tested write Edge Function. |
| Seat usage | partial | Active listed users can estimate assigned seats, but purchased/free seats are not automated. |
| Billing and renewals | planned | Use Stack-T contracts/manual subscription data until a reliable billing source is implemented. |

## Slack API Evidence

Official Slack docs say `users.list` lists all users in a Slack team, uses cursor pagination, and requires `users:read`. Slack also requires `users:read.email` to receive email fields in user objects.

Slack Admin API user invite/remove is a separate Enterprise Grid/admin path. The workspace admin guide describes `admin.users:write` for inviting and removing users, and `admin.users.invite` is documented as Enterprise Grid team admin invite functionality.

## Stack-T Decision

Keep Slack live for OAuth + read/list. Keep invite/remove non-executable until Stack-T has:

1. an Enterprise Grid-compatible Admin API mode,
2. a server-side `manage-slack-user` Edge Function,
3. `admin.users:write` scope handling,
4. clear workspace/team id handling,
5. destructive action confirmation,
6. live validation against a safe Enterprise Grid test workspace.
