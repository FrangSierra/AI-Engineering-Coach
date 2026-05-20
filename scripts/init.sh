#!/usr/bin/env bash
set -euo pipefail

echo "=== AI Engineering Coach harness init ==="

if [[ ! -f package.json ]]; then
  echo "Run from repository root." >&2
  exit 1
fi

echo "=== Validate harness state ==="
node -e "JSON.parse(require('fs').readFileSync('feature_list.json','utf8')); console.log('feature_list.json ok')"

echo "=== Type check ==="
npm run typecheck

echo "=== Unit tests ==="
npm run test

echo "=== Build ==="
npm run build

echo "=== Harness init complete ==="
