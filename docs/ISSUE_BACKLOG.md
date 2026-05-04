# Stack-T Issue Backlog

Last updated: 2026-05-04

This backlog turns `docs/ROADMAP.md` into Codex/Symphony-ready work. Keep tickets small, evidence-based, and tied to acceptance criteria.

## Milestone 0: Truth And Local Readiness

Goal: keep Stack-T honest before adding more integrations.

### STK-001: Apply and validate pending Supabase migrations locally

Status: blocked by Docker not running.

Scope:
- Run local Supabase validation.
- Confirm lifecycle, request, and billing migrations apply locally.
- Confirm database lint has no errors.

Acceptance:
- `./scripts/supabase-local-validate.sh` passes.
- `npm run verify:all` passes after local migration apply.
- `npm run verify:supabase-static` passes before Docker-dependent migration apply/lint.
- Any migration issue is fixed before remote approval.

Validation:
```sh
./scripts/supabase-local-validate.sh
```

### STK-002: Validate Google lifecycle against a safe test Workspace

Status: ready after Supabase migrations are available in the target environment.

Scope:
- Connect a test Google Workspace admin account.
- List users.
- Run onboarding create-user against a safe test user.
- Run offboarding suspend against a safe test user.
- Confirm per-tool lifecycle result and audit event persistence.

Acceptance:
- No simulated success is used.
- Missing scopes or API failures show blocked/failed status per tool.
- The run remains visible after refresh.
- The Google catalog and workflow actions match what was actually validated.

Validation:
```sh
npm run verify:all
npm run verify:lifecycle
```

### STK-003: Validate Microsoft lifecycle against a safe test tenant

Status: ready after Supabase migrations are available in the target environment.

Scope:
- Connect a test Microsoft 365 admin account.
- List users.
- Run onboarding create-user against a safe test user.
- Run offboarding block-sign-in against a safe test user.
- Confirm per-tool lifecycle result and audit event persistence.

Acceptance:
- No simulated success is used.
- Missing scopes or API failures show blocked/failed status per tool.
- The run remains visible after refresh.
- The Microsoft catalog and workflow actions match what was actually validated.

Validation:
```sh
npm run verify:all
npm run verify:lifecycle
```

### STK-004: Decide Slack implementation versus planned-only MVP

Status: done locally.

Scope:
- Implement `slack-oauth` and `list-slack-users`; keep `manage-slack-user` out of executable scope until Enterprise Grid Admin API support is validated.
- If implementing, define required scopes and safe deactivate semantics.
- Update catalog, workflow actions, env docs, and verifiers together.

Acceptance:
- Slack UI does not imply live lifecycle support unless Edge Functions exist.
- `npm run verify:integrations` catches missing function/action mismatch.
- No Slack client secret or token is stored in frontend env or repo files.

Validation:
```sh
npm run verify:all
npm run lint
npm run build
```

Evidence:
- `20260504131125_move_oauth_tokens_to_integration_credentials.sql` migrates Slack, HubSpot, and Notion legacy profile tokens into `integration_credentials` and nulls profile columns.
- `npm run verify:supabase-static` requires the OAuth credential migration and the profile-column cleanup.
- `npm run verify:supabase-roadmap` requires the OAuth credential migration plus server-side token lookup contracts.
- `npm run verify:edge-security` requires safe OAuth return-url/state handling and forbids raw token-exchange payload logging.
- `docs/integrations/SLACK_AUDIT.md` records read/list support and Admin API caveats.
- `slack-oauth` and `list-slack-users` exist locally.
- Slack catalog exposes only `listUsers` as live; invite/remove stay non-live and workflow actions remain filtered out.

## Milestone 1: Sellable Lifecycle MVP

Goal: make onboarding/offboarding dependable enough for a first design partner.

### STK-004A: Move OnOff API-key storage server-side

Status: done locally; needs real Supabase-backed validation after migrations are applied.

Scope:
- Stop storing the OnOff API key in browser local storage or readable profile fields.
- Add server-side credential storage that only Edge Functions access after caller/role verification.
- Keep existing OnOff list/numbers/delete behavior working through Edge Functions.

Acceptance:
- OnOff connection submits the key once for validation and persistence.
- Later OnOff calls do not require the browser to resend the key.
- Client code does not read or write `profiles.onoff_api_key` or `localStorage.onoff_api_key`.

Validation:
```sh
npm run verify:all
npm run lint
npm run build
```

### STK-004B: Move OAuth connector tokens server-side

Status: done locally; needs real Supabase-backed validation after migrations are applied.

Scope:
- Stop storing Slack, HubSpot, and Notion OAuth tokens in client-readable profile columns for steady-state use.
- Store those tokens in `integration_credentials` through an authenticated Edge Function.
- Let list-user Edge Functions retrieve stored tokens server-side after verifying the caller.
- Migrate legacy profile-token values into `integration_credentials` and null the profile columns.

Acceptance:
- Slack, HubSpot, and Notion hooks do not select or update `profiles.*_token`.
- List-user Edge Functions accept stored credentials without the browser resending provider tokens.
- No credential-management Edge Function returns raw secret values.
- Workflow execution does not read Slack/HubSpot/Notion tokens from profiles.
- OAuth callback redirects only return to the configured frontend origin or localhost.
- OAuth callback functions do not log raw token-exchange payloads.

Validation:
```sh
npm run verify:all
npm run verify:edge-security
npm run lint
npm run build
```

### STK-005: Add lifecycle retry and comment trail

Status: done locally; needs real Supabase-backed validation after migrations are applied.

Scope:
- Allow failed or blocked lifecycle tool steps to be retried when the action remains executable.
- Allow a short operator note when marking manual steps done or skipped.
- Store retry and note events in `lifecycle_events`.

Acceptance:
- Retrying one tool does not rerun successful tools.
- Manual notes persist and render in the run timeline.
- Audit events include actor, target tool, status, and timestamp.
- Browser smoke covers manual notes and single-tool retry through local lifecycle persistence.

Validation:
```sh
npm run verify:all
npm run verify:lifecycle
```

### STK-006: Improve offboarding review confidence

Status: done locally; needs real Supabase-backed validation after migrations are applied.

Scope:
- Make the selected provider user ID, email, and tool account match explicit on the review screen.
- Show destructive/suspend semantics per selected tool.
- Block execution when a selected tool lacks a matched provider account.

Acceptance:
- The user can verify exactly which account will be suspended/deleted/blocked.
- Tools without a matched account are manual or blocked, not executed.
- Offboarding still requires explicit confirmation.

Validation:
```sh
npm run verify:all
npm run verify:lifecycle
```

Evidence:
- Review screen shows the matched provider user ID, email, name, and action semantics per selected offboarding tool.
- Preparing an executable offboarding run is blocked if a selected tool lacks an exact provider account match.
- OnOff members are available in the offboarding user picker when OnOff is connected; the run uses `delete_member` and labels it as destructive member deletion, not suspend.
- `npm run verify:lifecycle-execution` guards the request payload mapping for Google, Microsoft, OnOff, and unsupported tools.
- `npm run verify:lifecycle-review` guards the source-level review contract.
- `npm run verify:lifecycle` includes OnOff browser smoke for both the member picker/tool filtering flow and an executable run that stays blocked under dev auth while preserving the `deleteUser`/`delete_member` intent.

### STK-007: Add lifecycle run detail route

Status: done locally; needs real Supabase-backed refresh validation after migrations are applied.

Scope:
- Add a stable detail view for one lifecycle request.
- Show target user, selected tools, statuses, audit timeline, and manual follow-up actions.
- Link from Requests and Lifecycle history.

Acceptance:
- `/dashboard/lifecycle?run=<id>` or a dedicated route reliably opens the selected run.
- Refresh preserves the selected run when Supabase data is available.
- Local dev fallback still works for browser smoke tests.
- `/dashboard/lifecycle/:runId` is the canonical route used by Requests and Lifecycle history.

Validation:
```sh
npm run verify:all
npm run verify:lifecycle
```

## Milestone 2: Finance Control MVP

Goal: make Finance useful with manual-first data plus contracts, without pretending all vendors expose billing APIs.

### STK-008: Connect contract dates deeper into Finance

Status: done locally; needs real Supabase-backed validation after migrations are applied.

Scope:
- When a billing tool links to a contract, surface renewal date, notice deadline, contract owner, and source confidence.
- Flag conflicts between manual tool renewal fields and linked contract terms.

Acceptance:
- Finance clearly labels contract-derived versus manual values.
- Renewal watchlist uses the best available date.
- Conflicting dates are visible instead of silently overwritten.
- Notice deadlines from linked contracts are visible in the Finance watchlist/table.

Validation:
```sh
npm run verify:all
npm run verify:billing
npm run build
```

### STK-009: Add seat waste recommendations

Status: done locally; needs real Supabase billing data validation after migrations are applied.

Scope:
- Use seats purchased, seats assigned, monthly cost, and allocation to generate simple reclaim/downgrade hints.
- Keep recommendations deterministic and explainable.

Acceptance:
- Tools with unused paid seats show estimated monthly waste.
- Tools missing seat or cost data show a missing-data state.
- No AI or vendor billing claim is required.
- Recommendations are deterministic and covered by `npm run verify:billing`.
- Finance summarizes missing cost, seat, renewal, and renewal-conflict data before users trust the charts.
- Invalid billing records are rejected before Supabase writes.

Validation:
```sh
npm run verify:all
npm run verify:billing
```

Evidence:
- `summarizeBillingDataQuality()` covers missing cost, seat, renewal, and contract conflict counts.
- `validateBillingToolInput()` is shared by the Finance UI and `useBillingOverview.saveBillingTool`.
- `20260504125559_harden_tools_billing_constraints.sql` adds database constraints for non-negative monthly cost, non-negative seats, and used seats not exceeding purchased seats.
- `npm run verify:billing` covers both data-quality counts and save-boundary validation.
- `npm run verify:finance-ui` covers the local Finance empty state and used-seats validation before a save attempt.
- `npm run verify:supabase-static` requires the database billing constraints to exist before local/remote migration approval.

### STK-010: Add team spend drilldown

Status: done locally; needs real Supabase-backed validation after migrations are applied.

Scope:
- Expand Finance spend by team into a drilldown list of tools and allocation percentages.
- Make unallocated spend visible.

Acceptance:
- A RevOps/Finance user can see which tools drive each team's spend.
- Allocations never exceed 100 percent.
- Missing team data is labelled clearly.
- Unallocated spend is grouped and highlighted separately.

Validation:
```sh
npm run verify:all
npm run verify:billing
npm run build
```

Evidence:
- Finance spend by team includes tool-level spend, seats, allocation percent, and data source.
- Unallocated spend is grouped as `Non alloue` and highlighted separately in the UI.
- `npm run verify:billing` covers team drilldown totals and unallocated spend.

## Milestone 3: Requests And Approvals

Goal: make access requests operationally useful and auditable.

### STK-011: Add request comments and decision notes

Status: done locally; needs real Supabase-backed validation after migrations are applied.

Scope:
- Add comments/notes for request approvals and rejections.
- Persist notes alongside status changes.
- Show the note in request history.

Acceptance:
- Approval/rejection notes survive refresh.
- Notes are not required for happy path approval but are available.
- Request status changes remain auditable.
- Decision notes are stored in `access_requests.decision_note`, separate from requester notes.

Validation:
```sh
npm run verify:all
npm run verify:requests-ui
npm run build
```

### STK-012: Add approval routing basics

Status: done locally; needs real Supabase-backed validation after migrations are applied.

Scope:
- Let each request identify a manager/admin owner.
- Filter or label requests by owner/team.
- Keep role checks consistent with Supabase policies and Edge Functions.

Acceptance:
- A manager can identify requests they own.
- Admins retain full visibility.
- The UI does not imply enforcement that RLS does not support.
- Pending requests can be assigned to the current operator through `access_requests.reviewer_id`.
- Requests can be filtered by all, assigned to me, and unassigned.
- Approve/reject decisions claim the current operator as reviewer when no owner was set.

Validation:
```sh
npm run verify:all
npm run verify:requests-ui
npm run build
```

Evidence:
- `/dashboard/requests` has owner filters for all/mine/unassigned.
- Request rows label the current operator's assigned requests.
- `npm run verify:supabase-roadmap` checks the reviewer filter and ownership contract.
- `npm run verify:requests-ui` covers the local Requests page, real-data warning, owner filters, and empty states.

## Milestone 4: Connector Expansion

Goal: add the next connector only after the lifecycle contract stays stable.

### STK-013: Audit HubSpot provisioning support

Status: done locally.

Scope:
- Confirm HubSpot scopes and plan requirements for user provisioning/deactivation.
- Decide whether HubSpot stays visibility-only or gets write actions.
- Update catalog and workflow action allowlist accordingly.

Acceptance:
- HubSpot capability statuses are evidence-based.
- No write action is executable unless an Edge Function exists and is tested.
- Scope/env docs are updated if provisioning is implemented.

Validation:
```sh
npm run verify:all
npm run lint
npm run build
```

Evidence:
- `docs/integrations/HUBSPOT_AUDIT.md` records the API/scope decision.
- `list-hubspot-users` now uses `GET /settings/users/2026-03` with pagination.
- HubSpot OAuth requests `oauth settings.users.read`; write actions remain non-executable.

### STK-014: Audit Notion user lifecycle support

Status: done locally.

Scope:
- Confirm Notion API limits for inviting/removing workspace users.
- Decide whether Notion stays visibility-only or gets manual workflow templates.
- Update catalog caveats.

Acceptance:
- Notion does not claim lifecycle write support unless supported and implemented.
- Bots/users are labelled correctly in list output.

Validation:
```sh
npm run verify:all
npm run lint
npm run build
```

Evidence:
- `docs/integrations/NOTION_AUDIT.md` records the public API vs Enterprise SCIM decision.
- `list-notion-users` now uses `GET /v1/users` with pagination and the current Notion version header.
- Notion create/delete capabilities are planned, not partial, for the normal OAuth connector.

### STK-015: Pick first sales engagement or support connector from customer demand

Status: planned, catalog candidates added.

Scope:
- Choose one of Zendesk, Lemlist, Apollo, Lusha, Aircall, Outreach, or Salesloft based on design partner demand.
- Complete `docs/integrations/ADAPTER_STANDARD.md` checklist before coding.
- Keep non-chosen candidates visible as planned catalog entries only, with no live capabilities or executable workflow actions.
- Use the persisted `integration_requests` demand queue and notes from `/dashboard/integrations` to rank this choice.

Acceptance:
- The chosen connector has clear auth, list-users, lifecycle, seat, and billing capability statuses before UI work starts.
- The implementation starts with one narrow live capability, not a broad placeholder.
- Planned candidates fail verification if they accidentally expose live capabilities before backend implementation.
- The request queue remains roadmap intent only and stores no OAuth tokens, API keys, vendor secrets, invoices, or customer exports.

Validation:
```sh
npm run verify:all
npm run lint
npm run build
```

## Milestone 5: Automation And CI

Goal: make the repo ready for safe parallel agent work.

### STK-016: Add minimal CI

Status: done locally; needs GitHub run validation after pushing a branch.

Scope:
- Add a GitHub Actions workflow for install, `verify:all`, browser smoke checks, lint, and build.
- Keep it npm-based and avoid remote Supabase writes.

Acceptance:
- Pull requests get automated feedback on the current local gates.
- CI does not require secrets for normal checks.
- The workflow uses npm and does not apply migrations, deploy functions, or contact remote Supabase.
- Browser smoke checks install Chromium explicitly and run Dashboard, Lifecycle, Integrations, Requests, and Finance UI flows.

Validation:
```sh
npm run verify:all
npm run verify:browser
npm run verify:dashboard-ui
npm run lint
npm run build
```

### STK-017: Add focused unit tests after core flows settle

Status: planned.

Scope:
- Add a minimal test runner only when there are enough stable pure helpers/hooks to justify it.
- Start with capability filtering, lifecycle state transitions, billing calculations, and contract date helpers.

Acceptance:
- The test command is documented in `package.json` and roadmap docs.
- Tests do not depend on remote Supabase credentials.

Validation:
```sh
npm run verify:all
npm run lint
npm run build
```
