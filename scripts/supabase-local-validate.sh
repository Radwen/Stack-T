#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if ! command -v supabase >/dev/null 2>&1; then
  echo "Supabase CLI is not installed or not on PATH." >&2
  exit 1
fi

echo "Running repo verifiers before local database work..."
npm run verify:all
npm run verify:browser

if ! command -v docker >/dev/null 2>&1; then
  echo "Repo and browser verifiers passed, but Docker CLI is not installed or not on PATH." >&2
  echo "Install Docker Desktop for Mac, start it, then rerun this script to apply and lint migrations locally." >&2
  exit 1
fi

if ! docker info >/dev/null 2>&1; then
  echo "Repo and browser verifiers passed, but Docker is not running." >&2
  echo "Start Docker Desktop, then rerun this script to apply and lint migrations locally." >&2
  exit 1
fi

echo "Starting local Supabase services if needed..."
supabase start

echo "Applying pending migrations to the local database only..."
supabase migration up --local

echo "Listing local migration status..."
supabase migration list --local

echo "Running local database lint..."
supabase db lint --local --fail-on error

echo "Local Supabase validation passed."
