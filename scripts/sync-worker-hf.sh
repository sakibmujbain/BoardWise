#!/bin/bash
# Syncs the files needed by the worker HF Space into a local clone of the HF git repo.
# Usage: ./scripts/sync-worker-hf.sh <path-to-hf-repo>
# Example: ./scripts/sync-worker-hf.sh ~/hf-boardwise-worker

set -e

HF_REPO="${1:?Usage: $0 <path-to-hf-repo>}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

echo "Syncing to $HF_REPO ..."

# Core monorepo files
cp "$ROOT/package.json"          "$HF_REPO/package.json"
cp "$ROOT/pnpm-workspace.yaml"   "$HF_REPO/pnpm-workspace.yaml"
cp "$ROOT/pnpm-lock.yaml"        "$HF_REPO/pnpm-lock.yaml"
cp "$ROOT/tsconfig.json"         "$HF_REPO/tsconfig.json"
cp "$ROOT/start-worker.sh"       "$HF_REPO/start-worker.sh"

# Dockerfile lives inside apps/worker but must be at the HF repo root
cp "$ROOT/apps/worker/Dockerfile" "$HF_REPO/Dockerfile"

# Source packages
rsync -a --delete \
  --exclude=node_modules --exclude=dist --exclude=.env \
  "$ROOT/apps/worker/"    "$HF_REPO/apps/worker/"

rsync -a --delete \
  --exclude=node_modules --exclude=dist \
  "$ROOT/packages/db/"      "$HF_REPO/packages/db/"

rsync -a --delete \
  --exclude=node_modules --exclude=dist \
  "$ROOT/packages/shared/"  "$HF_REPO/packages/shared/"

echo "Done. Now cd into $HF_REPO, git add -A, commit, and push."
