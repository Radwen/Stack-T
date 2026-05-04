---
tracker:
  kind: linear
  api_key: $STACK_T_LINEAR_API_KEY
  project_slug: "stack-t"
  active_states:
    - Todo
    - In Progress
  terminal_states:
    - Done
    - Closed
    - Cancelled
    - Canceled
    - Duplicate
polling:
  interval_ms: 30000
workspace:
  root: ~/.symphony/stack-t/workspaces
hooks:
  timeout_ms: 600000
  after_create: |
    set -euo pipefail
    git clone https://github.com/Radwen/Stack-T.git .
    npm ci
    if [ ! -f .env ] && [ -f .env.example ]; then
      cp .env.example .env
    fi
  before_run: |
    set -euo pipefail
    npm ci --prefer-offline --no-audit
  after_run: |
    set -euo pipefail
    npm run verify:all
    npm run lint
    npm run build
  before_remove: |
    git status --short || true
agent:
  max_concurrent_agents: 1
  max_turns: 20
codex:
  command: codex app-server
  thread_sandbox: workspace-write
---
# Stack-T Codex Execution Prompt

You are working on Stack-T from a Linear issue.

Issue: {{ issue.identifier }}
Title: {{ issue.title }}
Description:
{{ issue.description }}

Start by reading the repository before making changes. Read `AGENTS.md`, `docs/ROADMAP.md`, and `docs/ISSUE_BACKLOG.md` before choosing an implementation path. This is a Vite, React, TypeScript, Tailwind, Supabase project using npm as the package manager. The product is a RevOps and Finance SaaS for managing tool access, onboarding/offboarding, integrations, billing, renewals, seat usage, and spend efficiency.

Prioritize the roadmap in this order unless the issue says otherwise:

1. Lifecycle Center: onboarding and offboarding users across tools with review, per-tool result status, and safe failure handling.
2. Integration truth: never claim a live capability unless the frontend, backend, scopes, and action wiring actually support it.
3. Billing and renewals: contracts, renewal dates, seat counts, assigned vs unused seats, cost per seat, spend by team, and alerts.
4. Dashboard: spend, utilization, efficiency, renewal risk, and operational exceptions.

Use the repo's existing patterns. Keep changes focused and reversible. Do not add dependencies unless the issue truly requires them. Do not invent repo commands; this repo currently uses:

- `npm ci`
- `npm run verify:all`
- `npm run verify:lifecycle`
- `npm run lint`
- `npm run build`

There is no detected test script yet. If you add tests, add the smallest useful test command and document it.

Security rules:

- Never commit `.env`, service-role keys, OAuth client secrets, API keys, tokens, contract files, or billing exports.
- OAuth/API secrets belong server-side, preferably Supabase Edge Function secrets.
- Treat user emails, roles, finance data, integration tokens, contracts, and audit logs as sensitive.
- Offboarding and destructive actions must have a review/confirmation step and should prefer deactivate/suspend over hard delete.
- Log action outcomes without logging secrets.

Integration rules:

- Update the capability catalog and workflow action definitions together when changing integration capabilities.
- For each tool, be explicit about supported actions: create user, deactivate user, list users, license usage, billing, renewal, OAuth scopes, and missing backend functions.
- Do not fake billing automation. If a tool cannot provide billing via API yet, show it as manual, planned, or needs setup.

Before finishing, run validation in this workspace:

```bash
npm run verify:all
npm run verify:lifecycle
npm run lint
npm run build
```

In your final response, include:

- What changed.
- Which validation commands passed or failed.
- Any manual setup that remains.
- Any risks or follow-up issues that should be added to Linear.
