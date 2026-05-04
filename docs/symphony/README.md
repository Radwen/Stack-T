# Stack-T Symphony Setup

This folder contains the local-first Symphony setup for Stack-T. It follows the OpenAI Symphony Elixir README structure: install Symphony separately, keep a repo-owned `WORKFLOW.md`, use YAML front matter for runtime config, and use the Markdown body as the Codex execution prompt.

Symphony is intentionally isolated from your other Linear setup:

- Linear token: `STACK_T_LINEAR_API_KEY`
- Workspace root: `~/.symphony/stack-t/workspaces`
- Symphony install: `~/.local/share/stack-t-symphony/openai-symphony`
- Optional logs: `~/.symphony/stack-t/logs`

## Repo Facts

- Stack: Vite, React, TypeScript, Tailwind, Supabase.
- Package manager: npm (`package-lock.json` is present).
- Run locally: `npm run dev`.
- Build: `npm run build`.
- Typecheck: `npx tsc --noEmit`.
- Lint: `npm run lint`.
- Tests: no test script is currently defined.
- Env example: `.env.example`.

Required app env values are frontend Supabase and OAuth client IDs:

```bash
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
VITE_GOOGLE_CLIENT_ID=
VITE_MICROSOFT_CLIENT_ID=
VITE_NOTION_CLIENT_ID=
```

Do not commit real `.env` files or secrets.

## Prerequisites

Install the Mac prerequisites:

```bash
brew install git node mise
```

Verify Codex is available:

```bash
codex --version
```

If `codex` is not found, open the Codex desktop app and make sure its CLI is installed/on your PATH.

## Install Symphony

From the Stack-T repo root:

```bash
./scripts/symphony-bootstrap.sh
```

The script clones or updates OpenAI Symphony under `~/.local/share/stack-t-symphony/openai-symphony`, then runs the official Elixir setup commands:

```bash
mise trust
mise install
mise exec -- mix setup
mise exec -- mix build
```

## Create Your Local Workflow

Copy the example workflow and edit the Linear project slug if needed:

```bash
cp docs/symphony/WORKFLOW.example.md docs/symphony/WORKFLOW.md
```

Open `docs/symphony/WORKFLOW.md` and set:

```yaml
tracker:
  project_slug: "stack-t"
```

Use the slug from the Stack-T Linear project URL. Keep `api_key: $STACK_T_LINEAR_API_KEY` so this project stays separate from any other Linear account or project.

Export the Stack-T Linear token:

```bash
export STACK_T_LINEAR_API_KEY="lin_api_your_stack_t_token"
export CODEX_HOME="$HOME/.codex"
```

## Launch Locally

Run the local Symphony service:

```bash
cd "$HOME/.local/share/stack-t-symphony/openai-symphony/elixir"
mkdir -p "$HOME/.symphony/stack-t/logs"
mise exec -- ./bin/symphony --logs-root "$HOME/.symphony/stack-t/logs" "/Users/rad/Documents/New project/Stack-T/docs/symphony/WORKFLOW.md"
```

The current Elixir CLI is a long-running service. Stop it with `Ctrl-C` when you are done.

## Keep Your Mac Awake

Keep the Mac awake while Symphony runs:

```bash
caffeinate -dimsu
```

Or wrap the Symphony run:

```bash
cd "$HOME/.local/share/stack-t-symphony/openai-symphony/elixir"
caffeinate -dimsu -- mise exec -- ./bin/symphony --logs-root "$HOME/.symphony/stack-t/logs" "/Users/rad/Documents/New project/Stack-T/docs/symphony/WORKFLOW.md"
```

For a background run:

```bash
cd "$HOME/.local/share/stack-t-symphony/openai-symphony/elixir"
mkdir -p "$HOME/.symphony/stack-t/logs"
nohup caffeinate -dimsu -- mise exec -- ./bin/symphony --logs-root "$HOME/.symphony/stack-t/logs" "/Users/rad/Documents/New project/Stack-T/docs/symphony/WORKFLOW.md" > "$HOME/.symphony/stack-t/logs/symphony.out" 2>&1 &
```

## Validation Hooks

The workflow installs dependencies when a fresh issue workspace is created:

```bash
npm ci
```

After each Codex run, Symphony runs:

```bash
npx tsc --noEmit
npm run lint
npm run build
```

These hooks preserve the app's current behavior and catch broken TypeScript, lint, or production build output before handoff.

## Optional VPS Later

You do not need a server for the first version. Later, move the same setup to a VPS only if you want Symphony running all day. Use the same `WORKFLOW.md`, the same `STACK_T_LINEAR_API_KEY` separation, and persistent directories for Symphony install, logs, and workspaces.
