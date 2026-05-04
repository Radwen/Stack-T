# Stack-T

RevOps and Finance SaaS management app for tool access, lifecycle workflows, integrations, contracts, renewals, and seat/spend visibility.

## Development

```sh
npm install
cp .env.example .env
npm run dev
```

Fill `.env` with the Supabase and OAuth values for the development environment before testing real integrations.

For local UI work without Supabase credentials, use dev auth:

```sh
VITE_DEV_AUTH_BYPASS=true npm run dev -- --host 127.0.0.1 --port 8080
```

## Validation

```sh
npm run verify:all
npm run verify:browser
npm run lint
npm run build
```

`npm run verify:all` runs the repo-side integration truth, billing, security, lifecycle, Supabase roadmap/static checks, and TypeScript checks.

`npm run verify:browser` runs Playwright smoke checks for the lifecycle, integrations, and finance flows.

## Local Supabase Validation

Install the Supabase CLI:

```sh
brew install supabase/tap/supabase
```

Install and start Docker Desktop for Mac:

```sh
brew install --cask docker
open -a Docker
```

After Docker Desktop says it is running, validate migrations locally:

```sh
./scripts/supabase-local-validate.sh
```

This script runs repo verifiers first, then uses local-only Supabase commands to start Supabase, reset the local database, and lint migrations. It does not push migrations, deploy functions, or write to the linked remote Supabase project.

More detail is in `docs/supabase/LOCAL_VALIDATION.md`.

## Stack

- Vite
- TypeScript
- React
- Tailwind CSS
- Supabase
