# Supabase Local Validation

Use this before applying pending migrations to the remote Supabase project.

## What This Validates

- Repo-side verifiers pass before Docker-dependent database work starts.
- Local Supabase starts through Docker.
- Pending migrations apply locally with `supabase migration up --local`.
- Local database lint passes with `supabase db lint --local --fail-on error`.
- Stack-T verifiers pass through `npm run verify:all`.
- Browser smoke checks pass through `npm run verify:browser`.

`npm run verify:all` currently includes:

- `npm run verify:billing`
- `npm run verify:edge-security`
- `npm run verify:env`
- `npm run verify:integrations`
- `npm run verify:lifecycle-execution`
- `npm run verify:lifecycle-review`
- `npm run verify:secrets`
- `npm run verify:supabase-roadmap`
- `npm run verify:supabase-static`
- `npx tsc --noEmit`

The script also runs browser-level checks of local UI flows:

```sh
npm run verify:browser
```

`npm run verify:browser` covers Lifecycle, Integrations, and Finance smoke checks.

## Local-Only Command

```sh
./scripts/supabase-local-validate.sh
```

The script only uses `--local` Supabase commands. It does not push migrations, deploy functions, or write to the linked remote project.

## If Docker Is Not Running

The script still runs `npm run verify:all` and `npm run verify:browser` first. If those pass but Docker is unavailable, open Docker Desktop on your Mac, wait until it says Docker is running, then rerun:

```sh
./scripts/supabase-local-validate.sh
```

If the script says the Docker CLI is not installed or not on `PATH`, install Docker Desktop for Mac first:

```sh
brew install --cask docker
open -a Docker
```

Then wait for Docker Desktop to finish starting and rerun the validation script.

## After This Passes

Remote application still needs explicit approval. The remote step should be:

```sh
supabase migration list
supabase db push
supabase db lint --linked --fail-on error
```

After remote migration approval, validate in the browser with real Supabase Auth:

- `/dashboard/lifecycle`: prepare a run, resolve a manual tool, confirm audit event persists after refresh.
- `/dashboard/requests`: create a tool request, approve/reject it, confirm lifecycle link appears for approved requests.
- `/dashboard/analytics`: create or edit a billing tool, confirm spend, renewal, seat, contract, and team allocation data persists.
