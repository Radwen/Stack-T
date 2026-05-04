#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SYMPHONY_DIR="${STACK_T_SYMPHONY_DIR:-$HOME/.local/share/stack-t-symphony/openai-symphony}"
WORKFLOW_EXAMPLE="$REPO_ROOT/docs/symphony/WORKFLOW.example.md"
WORKFLOW_LOCAL="$REPO_ROOT/docs/symphony/WORKFLOW.md"
LOGS_ROOT="${STACK_T_SYMPHONY_LOGS_ROOT:-$HOME/.symphony/stack-t/logs}"
WORKSPACE_ROOT="${STACK_T_SYMPHONY_WORKSPACE_ROOT:-$HOME/.symphony/stack-t/workspaces}"

usage() {
  cat <<EOF
Usage: scripts/symphony-bootstrap.sh

Installs or updates OpenAI Symphony for Stack-T in:
  $SYMPHONY_DIR

Environment overrides:
  STACK_T_SYMPHONY_DIR
  STACK_T_SYMPHONY_LOGS_ROOT
  STACK_T_SYMPHONY_WORKSPACE_ROOT
EOF
}

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then
  usage
  exit 0
fi

require_command() {
  local name="$1"
  if ! command -v "$name" >/dev/null 2>&1; then
    echo "Missing required command: $name" >&2
    echo "Install prerequisites with: brew install git node mise" >&2
    exit 1
  fi
}

require_command git
require_command node
require_command npm
require_command mise
require_command codex

if ! command -v caffeinate >/dev/null 2>&1; then
  echo "Warning: caffeinate was not found. macOS normally includes it at /usr/bin/caffeinate." >&2
fi

mkdir -p "$(dirname "$SYMPHONY_DIR")" "$LOGS_ROOT" "$WORKSPACE_ROOT"

if [[ -d "$SYMPHONY_DIR/.git" ]]; then
  echo "Updating Symphony in $SYMPHONY_DIR"
  git -C "$SYMPHONY_DIR" pull --ff-only
else
  echo "Cloning Symphony into $SYMPHONY_DIR"
  git clone https://github.com/openai/symphony "$SYMPHONY_DIR"
fi

cd "$SYMPHONY_DIR/elixir"

echo "Installing Symphony Elixir runtime with mise"
mise trust
mise install

echo "Installing and building Symphony"
mise exec -- mix setup
mise exec -- mix build

cat <<EOF

Symphony is installed for Stack-T.

Next:
  1. Copy the workflow example:
     cp "$WORKFLOW_EXAMPLE" "$WORKFLOW_LOCAL"

  2. Edit "$WORKFLOW_LOCAL" and confirm tracker.project_slug.

  3. Export the Stack-T Linear token:
     export STACK_T_LINEAR_API_KEY="lin_api_your_stack_t_token"
     export CODEX_HOME="\$HOME/.codex"

  4. Launch locally:
     cd "$SYMPHONY_DIR/elixir"
     mise exec -- ./bin/symphony --logs-root "$LOGS_ROOT" "$WORKFLOW_LOCAL"

Keep the Mac awake while it runs:
  caffeinate -dimsu -- mise exec -- ./bin/symphony --logs-root "$LOGS_ROOT" "$WORKFLOW_LOCAL"

EOF
