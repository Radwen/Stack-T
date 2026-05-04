# Stack-T Agent Guide

Stack-T is a RevOps and Finance SaaS workbench for managing SaaS access, onboarding/offboarding, integrations, billing, renewals, seat usage, contracts, and approvals.

## Product North Star

Within 10 minutes, a RevOps manager should be able to connect the core GTM stack, see who has access to what, spot unused seats and upcoming renewals, and run a reliable onboarding or offboarding flow across the tools Stack-T truly supports.

Lead with visibility plus action. Do not optimize for the maximum number of shallow integrations.

## Current Stack

- Frontend: Vite, React, TypeScript, Tailwind, shadcn/Radix UI.
- Backend: Supabase Auth, Postgres/RLS, Storage, Edge Functions.
- Package manager: npm.
- Main validation:
  - `npm run verify:all`
  - `npm run verify:lifecycle`
  - `npm run lint`
  - `npm run build`

## Source Of Truth

- Product roadmap: `docs/ROADMAP.md`
- Issue backlog: `docs/ISSUE_BACKLOG.md`
- Integration standard: `docs/integrations/ADAPTER_STANDARD.md`
- Supabase local validation: `docs/supabase/LOCAL_VALIDATION.md`
- Secrets/env rules: `docs/security/ENVIRONMENT.md`

## Product Rules

- The first sellable loop is lifecycle: onboard/offboard a user with review, per-tool results, and audit history.
- The second sellable loop is finance: contracts, renewal dates, seats purchased, seats assigned, unused seats, cost per seat, spend by team, and data-source labels.
- Keep the product GTM/RevOps/Finance focused. Prioritize Google Workspace or Microsoft 365, Slack, HubSpot, Notion, Zendesk/support tools, sales engagement, enrichment, and finance inputs.
- Do not build 20 shallow integrations before the core lifecycle and finance loops are trustworthy.
- Do not make AI chat a primary UI.

## Integration Truth Rules

- `src/config/integrationCatalog.ts` is the product capability truth layer.
- `src/config/workflowActions.ts` is the executable action truth layer.
- A capability is `live` only when UI, hook, Edge Function, required scopes/secrets, execution wiring, safe error handling, and validation exist.
- Slack is planned until `slack-oauth`, `list-slack-users`, and `manage-slack-user` exist.
- HubSpot and Notion are list-users only until provisioning is audited and implemented.
- Billing automation is not live unless the data comes from a real API, contract, invoice, or manual subscription record and the UI labels that source.

## Security Rules

- Never commit `.env`, `.env.local`, service-role keys, OAuth client secrets, API keys, provider tokens, contract files, billing exports, or Linear/Supabase tokens.
- Service-role keys and third-party secrets belong only in Supabase Edge Function secrets.
- Provider OAuth tokens and API keys belong in `integration_credentials` behind Edge Functions, not in browser storage or client-readable profile fields.
- OAuth callback `return_url`/`state` values must be origin-limited before redirecting back to the browser.
- Edge Functions that touch users, tools, contracts, billing, or provider APIs must verify the caller with the Supabase bearer token.
- Admin lifecycle actions must check admin/manager authorization or ownership.
- Offboarding must require review/confirmation and should prefer suspend, deactivate, or block sign-in over hard delete.
- Log outcomes and statuses, not secrets, provider tokens, raw vendor error payloads, generated passwords, or contract text.

## Development Rules

- Read the relevant existing files before changing code.
- Keep changes focused and reversible.
- Follow existing hooks, config, and Supabase patterns before adding abstractions.
- Do not add dependencies unless the issue truly needs them.
- Preserve app behavior unless the task explicitly changes it.
- Keep local-first behavior working, but do not fake real integration success.
- Do not push, deploy, apply remote Supabase migrations, or run destructive live actions without explicit approval.

## Validation Before Handoff

Run the smallest relevant checks while developing. Before a substantial handoff, run:

```sh
npm run verify:all
npm run lint
npm run build
```

Run browser lifecycle smoke when lifecycle UI or persistence changes:

```sh
npm run verify:lifecycle
```

For pending Supabase migrations, local validation requires Docker:

```sh
./scripts/supabase-local-validate.sh
```

Remote migration application still needs explicit approval.
