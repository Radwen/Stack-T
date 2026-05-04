# Stack-T Product Roadmap

Last repo check: 2026-05-04

## Active Goal

Advance Stack-T toward a sellable RevOps/Finance MVP with real lifecycle/offboarding workflows, honest integration capability claims, and Supabase-ready persistence.

## Progress

- 2026-04-29: Started Phase 1. Added `/dashboard/lifecycle` with a sidebar entry and a guided onboard/offboard shell for employee details, tool selection, review, and non-executing result state.
- 2026-04-29: Added lifecycle persistence backbone. New migration creates `lifecycle_requests`, `lifecycle_request_tools`, and `lifecycle_events` with RLS, per-tool statuses, and an append-only audit event trail. The Lifecycle Center now saves prepared runs, with local dev fallback when the auth bypass is enabled.
- 2026-04-29: Added local-first Lifecycle Run History and explicit offboarding confirmation. This keeps the MVP usable without Supabase credentials while preserving the future Supabase-backed request model.
- 2026-04-29: Added real-only lifecycle execution plumbing. Google/Microsoft execution now routes toward existing Edge Functions only when a real Supabase session and provider token exist; missing auth or unmatched offboarding users are recorded as blocked/manual instead of simulated success.
- 2026-04-29: Added real offboarding account matching for Google/Microsoft and safer suspend/block actions in Edge Functions. Offboarding now targets a selected provider user ID and uses suspend/block sign-in instead of hard delete by default.
- 2026-04-29: Reshaped offboarding around existing users. Offboarding now starts by selecting a real user from connected integration directories, then the tools step only shows tools where that user has a detected account.
- 2026-05-04: Roadmap reset against the current repo state. Phase 1 is now the active product foundation; the next milestone is Phase 2 truth/hardening before adding more integrations.
- 2026-05-04: Added `docs/integrations/ADAPTER_STANDARD.md`, expanded catalog contracts with Edge Function/scopes/caveat metadata, documented Supabase function secrets, and made Slack honest as read/list only.
- 2026-05-04: Hardened OnOff Edge Functions to require a valid Supabase bearer token plus admin/manager role before calling OnOff, and removed raw vendor payload logging from error paths.
- 2026-05-04: Moved OnOff API-key persistence out of browser/profile storage into server-side `integration_credentials`; Edge Functions now retrieve the credential after caller/role verification.
- 2026-05-04: Wired OnOff into the Lifecycle offboarding picker and execution path. Stack-T now treats OnOff offboarding honestly as member deletion via `manage-onoff-member`, while keeping reversible suspend marked as planned.
- 2026-05-04: Started Phase 3 manual-first billing. `/dashboard/analytics` is now a Finance view backed by real Supabase `tools` cost/seat fields, with source labels, add/edit billing UX, owner/team/renewal fields, and honest empty states instead of static/mock chart arrays.
- 2026-05-04: Added Finance renewal-window calculations. Renewal counts and the watchlist now compute overdue and 30/60/90 day windows from `tools.renewal_date`.
- 2026-05-04: Added contract linking for Finance tools. Manual billing records can point to an active contract, mark source as `contract`, and inherit renewal/team metadata when available.
- 2026-05-04: Added team cost allocation for Finance. Billing tools now carry an allocation percentage, and the Finance view computes spend by team from allocated monthly cost.
- 2026-05-04: Started Phase 4 Requests persistence. `/dashboard/requests` now reads `access_requests` from Supabase and approve/reject updates persist through RLS-backed table updates.
- 2026-05-04: Added access request creation persistence. The tool access modal inserts `access_requests` rows with tool snapshots, and request rows can now survive even when the requested tool is an integration card rather than a persisted `tools` row.
- 2026-05-04: Added new-tool request persistence. The "Demander un nouvel outil" modal now creates `access_requests` rows with tool snapshots instead of simulating submission.
- 2026-05-04: Connected request approval to lifecycle audit. Approving an access request now creates a prepared lifecycle follow-up with a manual-required tool step and lifecycle events; nothing is executed automatically.
- 2026-05-04: Added request-to-lifecycle visibility. Approved requests store `lifecycle_request_id`, show a Lifecycle link, and `/dashboard/lifecycle?run=...` can select persisted lifecycle history once Supabase migrations are applied.
- 2026-05-04: Added a local Finance calculation verifier. Spend, seat utilization, unused-seat waste, renewal windows, category totals, and team allocation math now live in `src/lib/billingCalculations.ts` and can be checked with `npm run verify:billing`.
- 2026-05-04: Added manual lifecycle resolution. Blocked, failed, or manual-required tool steps can now be marked done or skipped from the run results, with status updates and audit events persisted through the same lifecycle tables/local fallback.
- 2026-05-04: Added a Supabase roadmap verifier. `npm run verify:supabase-roadmap` checks pending lifecycle, finance, and request migrations, generated Supabase types, and hook persistence paths before remote migration approval.
- 2026-05-04: Added an integration truth verifier. `npm run verify:integrations` now checks that live catalog capabilities point to real Edge Functions, Slack write actions remain non-live, and active workflow actions match the backend-supported allowlist.
- 2026-05-04: Added a local Supabase validation runbook and script. `./scripts/supabase-local-validate.sh` starts local Supabase, applies pending migrations locally, runs database lint, and executes the Stack-T verifiers before any remote approval.
- 2026-05-04: Added environment/security docs and verification. `npm run verify:env` checks frontend env examples, Supabase Edge Function secrets, duplicate env keys, and prevents hardcoded Slack client IDs from returning.
- 2026-05-04: Added `npm run verify:all` and wired it into local Supabase and Symphony validation so billing, env, integration truth, Supabase persistence, and TypeScript checks run as one gate.
- 2026-05-04: Added a browser lifecycle smoke verifier. `npm run verify:lifecycle` starts a local Vite server, seeds lifecycle run history, and verifies manual "mark done" plus "skip" actions persist audit events.
- 2026-05-04: Fixed the access-request approval migration contract. Lifecycle events now allow `access_request_approved` and `manual_follow_up_created`, matching the Supabase writes in `useAccessRequests`.
- 2026-05-04: Strengthened the Supabase roadmap verifier. It now parses lifecycle table `CHECK (... IN (...))` constraints and compares request statuses, tool statuses, event statuses, and event types against the app contract.
- 2026-05-04: Expanded the Supabase verifier to cover access request status constraints, lifecycle capability statuses, billing source values, and cost allocation bounds against the app write paths.
- 2026-05-04: Added secret hygiene verification. `npm run verify:secrets` scans repo files for common Linear, Supabase, OpenAI, and Slack secret patterns while allowing documented placeholders.
- 2026-05-04: Hardened HubSpot and Notion user-list Edge Functions to verify a valid Supabase caller before using provider tokens, sanitized their vendor-error logging, and added `npm run verify:edge-security` to the unified gate.
- 2026-05-04: Replaced the generic repo `AGENTS.md` with Stack-T-specific product, integration truth, security, and validation rules, and added `docs/ISSUE_BACKLOG.md` as the Codex/Symphony-ready milestone backlog.
- 2026-05-04: Added deterministic Finance seat-waste recommendations. The Finance view now surfaces reclaim/missing-data signals from monthly cost, purchased seats, assigned seats, and source labels, with coverage in `npm run verify:billing`.
- 2026-05-04: Added lifecycle single-tool retry and optional audit notes. Failed/blocked executable tool steps can be retried without rerunning successful tools, manual done/skipped actions can carry operator notes, and `npm run verify:lifecycle` covers both paths locally.
- 2026-05-04: Added canonical lifecycle run deep links. `/dashboard/lifecycle/:runId` now opens run results directly, Requests and Lifecycle history use that route, and the lifecycle smoke verifier covers direct-route loading with local persistence.
- 2026-05-04: Added minimal GitHub Actions CI. `.github/workflows/ci.yml` runs `npm ci`, `npm run verify:all`, browser smoke checks, `npm run lint`, and `npm run build` on pull requests and pushes to `main` without secrets or remote Supabase writes.
- 2026-05-04: Added access-request decision notes. Approvals and rejections now use a decision dialog, persist optional manager notes in `access_requests.decision_note`, show notes in request history, and keep requester notes separate.
- 2026-05-04: Added basic access-request routing ownership. Pending requests can be assigned to the current operator through `access_requests.reviewer_id`, request cards show owner labels, and the Supabase roadmap verifier covers the new migration/type/hook contract.
- 2026-05-04: Connected contract renewal dates deeper into Finance. Billing calculations now label renewal dates as manual, contract, missing, or conflict, surface notice deadlines, and expose manual-vs-contract date conflicts in the Finance watchlist/table.
- 2026-05-04: Added Finance team spend drilldown. Spend by team now includes the tool-level cost/allocation breakdown and highlights unallocated spend, with deterministic coverage in `npm run verify:billing`.
- 2026-05-04: Added Finance data-quality and save-boundary validation. The Finance view now highlights missing cost, seat, renewal, and contract-conflict data, while shared billing validation rejects invalid tool records before Supabase writes.
- 2026-05-04: Added database-level Finance constraints for `tools` billing fields. Pending migrations now reject negative monthly cost, negative seats, and used seats above purchased seats once applied.
- 2026-05-04: Added integration demand persistence. `/dashboard/integrations` now saves requested roadmap connectors to `integration_requests`, shows requested filters/badges/counts/notes, preselects the clicked connector in the request modal, and stays honest when Supabase Auth or env config is missing.
- 2026-05-04: Added static Supabase migration verification. `npm run verify:supabase-static` checks migration timestamp uniqueness, RLS coverage for public tables, integration request ownership policies, secret-safe request schema, and final active broad-policy drift.
- 2026-05-04: Hardened remaining broad RLS policies. A new migration replaces legacy `USING (true)` access-request/workflow catalog policies with explicit authenticated or admin/manager checks, and `./scripts/supabase-local-validate.sh` now runs repo verifiers before Docker-dependent migration apply/lint.
- 2026-05-04: Added an Integrations browser smoke verifier. `npm run verify:integrations-ui` starts a local Vite server, checks the requested filter/empty state, opens a planned connector request, and verifies the clicked connector is preselected.
- 2026-05-04: Added `npm run verify:browser` as the browser smoke umbrella for Dashboard, Lifecycle, Integrations, Requests, and Finance UI checks, and wired CI to use it after installing Chromium.
- 2026-05-04: Added a Requests browser smoke verifier. `npm run verify:requests-ui` checks the Supabase-backed Requests page renders honestly under local dev auth, including the real-data warning, owner filters, and empty states.
- 2026-05-04: Added a Dashboard browser smoke verifier and removed the fake spend trend. `/dashboard` now shows "Non suivi" plus the Finance/Supabase warning when billing data is unavailable instead of implying real zero spend.
- 2026-05-04: Moved Slack, HubSpot, and Notion steady-state OAuth token storage out of profile columns. Their hooks now use a credential Edge Function, list functions can read `integration_credentials` server-side after caller verification, and a migration moves legacy profile tokens into the server-side credential table.
- 2026-05-04: Hardened Slack, HubSpot, and Notion OAuth callback redirects. OAuth `return_url`/`state` now falls back unless the target is the configured frontend origin or localhost, and callback functions no longer log raw token-exchange payloads.

## Direction

Stack-T should become a RevOps and Finance workbench for SaaS lifecycle and spend control. The first strong product wedge is not "many integrations" by itself. It is:

> Onboard or offboard one employee across selected tools, with a safe review step, truthful tool capabilities, per-tool execution results, and an audit trail.

Billing and renewals are the second wedge: one place to see contracts, renewal deadlines, seats purchased, seats assigned, unused seats, cost per seat, and spend by team.

## Current Repo Reality

### Stack

- Frontend: Vite, React, TypeScript, Tailwind, shadcn/Radix UI, lucide icons.
- Backend/data: Supabase Auth, Postgres, RLS, Storage, Edge Functions.
- Package manager: npm.
- Main commands:
  - `npm ci`
  - `npm run dev`
  - `npx tsc --noEmit`
  - `npm run lint`
  - `npm run build`
- No full app test suite exists yet. Focused verifiers exist:
  - `npm run verify:all`
  - `npm run verify:billing`
  - `npm run verify:browser`
  - `npm run verify:dashboard-ui`
  - `npm run verify:edge-security`
  - `npm run verify:env`
  - `npm run verify:integrations`
  - `npm run verify:integrations-ui`
  - `npm run verify:lifecycle`
  - `npm run verify:secrets`
  - `npm run verify:supabase-roadmap`
  - `npm run verify:supabase-static`
- Local Supabase validation command:
  - `./scripts/supabase-local-validate.sh`

### Main App Surfaces

- `/dashboard`: connected tool library driven by integration auth state, with billing totals only when real Finance data is available.
- `/dashboard/lifecycle`: guided onboarding/offboarding flow with real-only execution, per-tool status, run history, and selected-account offboarding.
- `/dashboard/integrations`: integration catalog with capability chips and connection/config modals.
- `/dashboard/workflows`: generic workflow list and workflow execution entry point.
- `/dashboard/workflows/new`: visual workflow builder using local action registry.
- `/dashboard/contracts`: strongest finance surface today; supports contracts, files, OCR, terms scan, and non-renewal email drafts.
- `/dashboard/analytics`: Finance view backed by real `tools` monthly cost and seat data; supports manual add/edit for spend, seats, owner, team, team allocation percentage, renewal date, contract link, and 30/60/90 renewal windows.
- `/dashboard/requests`: reads `access_requests` from Supabase and supports approve/reject updates. Tool access requests can now insert rows through the access request modal once the snapshot migration is applied.
- `/dashboard/teams`: teams and members backed by Supabase.
- `/dashboard/settings`: mostly static settings form.
- `/onboarding`: company/profile setup and integration prompts.

### Database And Edge Functions

Existing schema covers:

- `profiles`, `user_roles`, `invitations`
- `teams`, `team_members`
- `tools`
- `access_requests`
- `workflows`, `workflow_steps`, `workflow_variables`, `workflow_logs`
- `contracts` plus private Supabase Storage bucket

Existing Edge Functions:

- User/integration functions:
  - `list-google-users`
  - `manage-google-user`
  - `list-microsoft-users`
  - `manage-microsoft-user`
  - `slack-oauth`
  - `list-slack-users`
  - `list-hubspot-users`
  - `hubspot-oauth`
  - `list-notion-users`
  - `notion-oauth`
  - `list-onoff-members`
  - `manage-onoff-member`
- Contract/AI functions:
  - `process-contract-ocr`
  - `scan-contract-terms`
  - `generate-non-renewal-email`

Missing but referenced by the frontend:

- `manage-slack-user`

## Integration Truth Matrix

| Tool | Current repo status | Lifecycle reality | Billing/seat reality | Recommended next move |
| --- | --- | --- | --- | --- |
| Google Workspace | OAuth/session-token path, list users, create user, suspend user, delete user. | Best first live lifecycle connector. Lifecycle execution routes to the Edge Function only with a real Supabase session and provider token. | Seat usage is partial; billing/renewal is not automated. | Harden auth/scopes and validate against a real test Workspace account. |
| Microsoft 365 | OAuth/session-token path, list users, create user, block sign-in, delete user. | Best second live lifecycle connector. Lifecycle execution routes to the Edge Function only with a real Supabase session and provider token. | Some license info can be inferred from users, but billing/renewal is not automated. | Harden auth/scopes and validate against a real test Microsoft tenant. |
| OnOff Business | API key modal, server-side credential storage, list members, list numbers, delete member. Edge Functions now verify Supabase caller and admin/manager role. | Offboarding can select real OnOff members and execute member deletion after review/confirmation. Reversible suspend is not available and stays planned. | Seat/number usage is partial; no spend/renewal automation. | Keep as destructive offboarding connector; add safer suspend/deactivate only if the vendor API supports it or a design partner accepts the delete semantics. |
| Slack | OAuth and paginated user listing exist. | Read/list is live. Invite/remove are not executable because Slack Admin API lifecycle actions need Enterprise Grid support and a tested `manage-slack-user` Edge Function. | Active listed users can estimate assigned seats; no purchased-seat or spend automation. | Keep Slack visibility live; add Admin API mode only with a design partner that has Enterprise Grid. |
| HubSpot | OAuth and list users exist. | User provisioning is not wired; workflow registry actions are filtered out because Edge Functions are missing. | No billing/renewal automation. | Keep list-users only; audit required scopes before create/deactivate. |
| Notion | OAuth and list users exist. | Invite/remove user is not wired. | No billing/renewal automation. | Keep list-users only; confirm API limits before claiming user provisioning. |
| Lemlist | Catalog only. | Planned. | Planned. | Add after lifecycle contract is stable. |
| Lusha | Catalog only. | Planned/likely limited. | Planned. | Add after lifecycle contract is stable. |
| Salesforce | Catalog only. | Planned. | Planned. | High-value, but not before MVP lifecycle is proven. |
| Zendesk/Apollo/Cognism/Outreach/Salesloft | Catalog only, explicitly marked planned. | Planned. | Planned. | Candidate backlog for design-partner demand; do not build before the core lifecycle loop is reliable. |
| GitHub/Figma/Aircall/Payfit/Deel/Pipedrive | Catalog only. | Planned. | Planned. | Roadmap backlog, not MVP. |

## Product Gaps To Fix First

1. Lifecycle Center needs real-account validation.
   The dedicated flow exists, but Google/Microsoft execution still needs validation against real test tenants and a stronger Supabase-backed history path.

2. Lifecycle retry/audit UX is still early.
   The per-tool result screen and history exist. Manual follow-up can now be resolved or skipped with audit notes, and failed/blocked executable tools can be retried one tool at a time. Richer audit timeline detail is still missing.

3. Some integration claims are ahead of implementation.
   Slack, HubSpot, and Notion can list users but do not execute provisioning/deprovisioning yet.

4. Billing analytics is partially connected to real billing data.
   Finance now reads and edits active `tools` cost, seat, owner, team, allocation, renewal fields, and linked contracts, with renewal-window alerts, team drilldowns, data-quality warnings, and save-boundary validation. It still needs live Supabase migration application.

5. Contracts are ahead of billing.
   Contracts are strong, but they are not yet connected to a subscription/seat/spend model.

6. Requests are connected to Supabase in code.
   `Requests.tsx` reads and updates `access_requests`; both request modals insert rows with tool snapshots. Approved rows link to lifecycle follow-ups. Live validation requires applying the pending request snapshot migration.

7. Security hardening is needed before real customer data.
   Current lifecycle/list/contract Edge Functions now have local caller-auth verification coverage, OnOff/Slack/HubSpot/Notion steady-state credentials now live in server-side `integration_credentials`, and OAuth callback redirects are origin-limited. OAuth callback URLs still carry short-lived connection tokens during the callback flow, and destructive actions need stricter review and audit.

8. Environment docs are covered by examples and a verifier.
   `.env.example`, `supabase/functions/.env.example`, and `docs/security/ENVIRONMENT.md` separate frontend env values from server-side Supabase Edge Function secrets. `npm run verify:env` checks the contract.

## Roadmap

### Phase 0: Stabilize The Foundation

Goal: make the repo truthful, secure enough for local development, and ready for small Linear/Symphony tasks.

Deliverables:

- Keep `docs/ROADMAP.md` as the source of truth for near-term work.
- Keep `docs/ISSUE_BACKLOG.md` as the issue-level execution backlog for Codex/Symphony tasks.
- Keep integration catalog claims aligned with actual Edge Functions.
- Keep `docs/integrations/ADAPTER_STANDARD.md` as the checklist for new connectors.
- Maintain env docs for Supabase function secrets:
  - `SUPABASE_URL`
  - `SUPABASE_SERVICE_ROLE_KEY`
  - `FRONTEND_URL`
  - `HUBSPOT_CLIENT_ID`
  - `HUBSPOT_CLIENT_SECRET`
  - `SLACK_CLIENT_ID`
  - `SLACK_CLIENT_SECRET`
  - `NOTION_CLIENT_ID`
  - `NOTION_CLIENT_SECRET`
  - `OPENAI_API_KEY`
  - `MISTRAL_API_KEY`
- Keep lifecycle/list/contract Edge Functions behind caller verification and maintain `npm run verify:edge-security`.
- Keep Slack read/list live and write lifecycle actions non-executable until Enterprise Grid Admin API support is validated.
- Add a short engineering rule: no capability is marked live unless UI, hook, Edge Function, scopes, and execution wiring exist.

Acceptance:

- `npx tsc --noEmit`, `npm run lint`, and `npm run build` pass.
- Integration catalog matches actual repo capabilities.
- No secrets are committed.

### Phase 1: Lifecycle Center MVP

Goal: build the core workflow a RevOps manager will care about first.

Route:

- Add `/dashboard/lifecycle`.
- Add sidebar item: `Lifecycle`.
- This should become more prominent than generic Workflows.

User flow:

1. Choose mode: onboard or offboard.
2. Enter employee details:
   - first name
   - last name
   - work email or personal email depending on action
   - team
   - role
   - start/end date
3. Select tools.
4. Show review screen:
   - what will happen per tool
   - live, partial, manual, or unavailable status
   - destructive action warning for offboarding
5. Run actions.
6. Show per-tool results:
   - success
   - failed
   - skipped
   - manual follow-up required
7. Save audit history.

MVP connectors:

- Google Workspace: create user, delete/deactivate path.
- Microsoft 365: create user, delete/deactivate path.
- OnOff: delete-member offboarding path, clearly marked destructive; reversible suspend remains planned.
- Slack/HubSpot/Notion: list users where supported; show write lifecycle as manual or unavailable until real write Edge Functions exist.

Data model:

- Add `lifecycle_requests`
  - `id`
  - `created_by`
  - `mode`
  - `target_first_name`
  - `target_last_name`
  - `target_personal_email`
  - `target_work_email`
  - `target_role`
  - `team_id`
  - `effective_date`
  - `status`
  - `selected_tool_count`
  - `executable_tool_count`
  - `manual_tool_count`
  - `metadata`
- Add `lifecycle_request_tools`
  - `id`
  - `lifecycle_request_id`
  - `integration_id`
  - `integration_name`
  - `capability_key`
  - `capability_status`
  - `action_label`
  - `is_executable`
  - `execution_status`
  - `execution_detail`
  - `metadata`
- Add `lifecycle_events`
  - `id`
  - `lifecycle_request_id`
  - `lifecycle_request_tool_id`
  - `actor_id`
  - `event_type`
  - `status`
  - `message`
  - `metadata`

This is slightly more explicit than reusing `workflow_logs`, but it is worth it because lifecycle audit history is a core product requirement.

Acceptance:

- A user can run a Google/Microsoft onboarding flow from one screen.
- A user can see status per selected tool.
- Failed tools do not hide successful tools.
- Offboarding requires explicit confirmation.
- Runs are queryable later.

### Phase 2: Integration Adapter Standard

Goal: add integrations one by one without rewriting the app each time.

Define one contract for each integration:

- Auth type: OAuth, API key, service account, manual.
- Capabilities:
  - `listUsers`
  - `createUser`
  - `suspendUser`
  - `deleteUser`
  - `seatUsage`
  - `billing`
  - `renewals`
- Required scopes/secrets.
- Edge Function names.
- Plan/API caveats.
- Test account notes.

Implementation rules:

- `integrationCatalog.ts` is the product truth layer.
- `workflowActions.ts` is executable action truth.
- Edge Function exists before action is executable.
- Every destructive action must prefer suspend/deactivate over hard delete when possible.
- Every integration function verifies the caller and never logs secrets.

Priority order:

1. Google Workspace hardening.
2. Microsoft 365 hardening.
3. Slack Admin API lifecycle mode, only if a design partner has Enterprise Grid.
4. HubSpot user provisioning audit.
5. Notion user capability audit.
6. Lemlist.
7. Lusha.
8. Salesforce.
9. Zendesk or Aircall.
10. Apollo, Cognism, Outreach, or Salesloft when requested by design partners.
11. GitHub/Figma/Deel/Payfit.

Acceptance:

- New integration work starts from the same checklist.
- UI status, workflow actions, and backend reality stay aligned.

### Phase 3: Billing And Renewal MVP

Goal: give Finance/RevOps a useful spend view without waiting for every vendor billing API.

Start manual-first, API-ready later.

Add or evolve data around:

- Subscription/tool record:
  - tool name
  - vendor
  - owner
  - team
  - currency
  - monthly amount in cents
  - annual amount in cents
  - seats purchased
  - seats assigned
  - renewal date
  - notice deadline
  - billing source: manual, API, contract, invoice
  - linked contract id
- Seat snapshot:
  - integration id
  - seats purchased
  - seats assigned
  - seats free
  - source
  - captured at
- Cost allocation:
  - team id
  - percentage or fixed amount

UI:

- Add a Billing tab or rename Analytics to Finance when backed by data.
- Show:
  - monthly recurring spend
  - annual recurring spend
  - unused-seat waste
  - renewals in 30/60/90 days
  - spend by team
  - missing data by tool
- Link contracts to tools/subscriptions.
- Label data source clearly: manual, API, contract, missing.

Acceptance:

- A user can manually add billing data for a SaaS tool.
- Analytics charts use real Supabase data, not empty arrays.
- Contracts can feed renewal dates and notice deadlines into billing views.

### Phase 4: Requests, Approvals, And Teams

Goal: connect access requests to real lifecycle and admin work.

Deliverables:

- Connect `Requests.tsx` to `access_requests`.
- Add request creation from tool pages.
- Approval can trigger a lifecycle/workflow run or create a manual follow-up.
- Add request history and comments/notes.
- Make role checks consistent across UI and Edge Functions.
- Improve team/user model so spend and access can be grouped by team.

Acceptance:

- Requests survive page reload.
- Managers/admins can approve/reject from the UI.
- Approval can create an auditable action.

### Phase 5: Automation And Scale

Goal: make the project safe for Symphony and later production deployment.

Deliverables:

- Add a minimal test runner after core flows settle.
- Add tests around:
  - capability filtering
  - lifecycle run state transitions
  - billing calculations
  - contract date calculations
- Add CI with typecheck, lint, build, and tests.
- Clean duplicate/legacy migrations where safe.
- Refresh Supabase generated types.
- Add production deployment docs later.
- Use Symphony only on small, well-scoped Linear issues.

Acceptance:

- A Symphony issue can be picked up without needing product interpretation.
- Each issue includes files/area, expected outcome, validation commands, and acceptance criteria.

## First Linear/Symphony-Ready Issues

Create these before letting Symphony run:

1. Add Lifecycle Center route and sidebar item.
   Status: done.
   Acceptance: `/dashboard/lifecycle` renders a stepper shell for onboard/offboard with no live execution yet.

2. Add `lifecycle_runs` and `lifecycle_run_steps` migrations with RLS.
   Status: done as `lifecycle_requests`, `lifecycle_request_tools`, and `lifecycle_events`.
   Acceptance: authenticated users can create/read only their own lifecycle runs and steps.

3. Build Lifecycle Center employee details and tool selection.
   Status: done.
   Acceptance: user can choose mode, enter employee details, select Google/Microsoft/manual tools, and reach review screen.

4. Wire Google lifecycle execution.
   Status: in progress.
   Acceptance: create/suspend actions call existing Google Edge Function and write per-step result.

5. Wire Microsoft lifecycle execution.
   Status: in progress.
   Acceptance: create/block-sign-in actions call existing Microsoft Edge Function and write per-step result.

6. Add lifecycle result screen and audit history.
   Status: done for local-first history; needs real Supabase validation.
   Acceptance: user sees success/failed/skipped/manual per tool after execution and can revisit prior runs.

7. Harden OnOff functions.
   Status: done locally for caller verification and server-side API-key storage.
   Acceptance: OnOff list/manage functions require authenticated caller, check ownership/role, avoid raw secret logging, and keep API keys out of browser/profile storage.

8. Fix Slack truth mismatch.
   Status: done locally by implementing `slack-oauth` and `list-slack-users`, while keeping `manage-slack-user` non-executable.
   Acceptance: Slack exposes live listing only; invite/remove remain partial until Enterprise Grid Admin API support is implemented and tested.

9. Connect Requests page to Supabase.
   Status: in progress; Requests now reads, creates from both request modals, approves, rejects, creates lifecycle manual follow-ups, and links approved rows to lifecycle history through Supabase in code. Live validation needs pending migrations applied.
   Acceptance: request list, approve, reject, and counts persist in `access_requests`.

10. Add manual subscription/billing model.
    Status: in progress through the existing `tools` table plus manual billing fields and Finance add/edit UX.
    Acceptance: user can add/edit tool spend, seats purchased, seats assigned, renewal date, and owner/team.

11. Connect Analytics to billing data.
    Status: in progress; Finance now reads real `tools` cost and seat data, computes renewal windows, shows team allocation drilldowns, and flags missing finance fields. Real Supabase-backed validation is still pending.
    Acceptance: spend, unused seats, utilization, and renewal windows compute from Supabase data.

12. Link contracts to subscriptions.
    Status: in progress through `tools.linked_contract_id`; Finance can select active contracts and inherit renewal/team metadata.
    Acceptance: a subscription can point to a contract and inherit renewal/notice dates when available.

## What Not To Do Yet

- Do not build 20 integrations before the lifecycle flow is excellent.
- Do not claim billing automation where APIs are not implemented.
- Do not let Symphony work vague product tickets.
- Do not store new secrets in frontend env or repo files.
- Do not hard-delete users by default when suspend/deactivate exists.

## Recommended Next Step

Continue Phase 2 hardening:

> Apply and validate pending Supabase migrations with real Auth, then test Google/Microsoft lifecycle execution against safe tenant accounts.

That keeps the product honest before adding more tools. After that, move into manual-first billing so Finance has a useful spend view without waiting for every vendor billing API.
