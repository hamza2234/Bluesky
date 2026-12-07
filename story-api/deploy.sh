#!/usr/bin/env bash
# نشر story-api على Cloudflare بموارد مستقلة تمامًا (story-*).
# يتطلب: CLOUDFLARE_API_TOKEN بصلاحيات Workers Scripts:Edit, D1:Edit, R2:Edit, KV:Edit
# اختياري: STORY_OWNER_KEY (وإلا يُضبط يدويًا لاحقًا)
set -euo pipefail
cd "$(dirname "$0")"

if [[ -z "${CLOUDFLARE_API_TOKEN:-}" ]]; then
  echo "ERROR: اضبط CLOUDFLARE_API_TOKEN أولًا." >&2
  exit 1
fi
WR="npx wrangler"

echo "== whoami =="
$WR whoami || true

if grep -q 'REPLACE_WITH_STORY_DB_ID' wrangler.toml; then
  echo "== create D1 story-db =="
  OUT=$($WR d1 create story-db 2>&1 || true)
  DB_ID=$(echo "$OUT" | grep -oE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}' | head -1 || true)
  [[ -z "$DB_ID" ]] && { echo "تعذّر إنشاء D1:"; echo "$OUT"; exit 1; }
  sed -i "s/REPLACE_WITH_STORY_DB_ID/$DB_ID/" wrangler.toml
  echo "D1 id: $DB_ID"
fi

echo "== R2 buckets =="
$WR r2 bucket create story-schematics 2>/dev/null || true
$WR r2 bucket create story-media 2>/dev/null || true

if grep -q 'REPLACE_WITH_STORY_KV_ID' wrangler.toml; then
  echo "== create KV STORY_QUOTA =="
  OUT=$($WR kv namespace create STORY_QUOTA 2>&1 || true)
  KV_ID=$(echo "$OUT" | grep -oE '[0-9a-f]{32}' | head -1 || true)
  [[ -z "$KV_ID" ]] && { echo "تعذّر إنشاء KV:"; echo "$OUT"; exit 1; }
  sed -i "s/REPLACE_WITH_STORY_KV_ID/$KV_ID/" wrangler.toml
  echo "KV id: $KV_ID"
fi

echo "== schema + seed =="
$WR d1 execute story-db --file=schema.sql --remote
$WR d1 execute story-db --file=seed.sql --remote

echo "== sample schematic =="
$WR r2 object put "story-schematics/clean/sample-schematic.pdf" \
  --file=seed/clean/sample-schematic.pdf --content-type=application/pdf --remote || true

if [[ -n "${STORY_OWNER_KEY:-}" ]]; then
  echo "== owner key =="
  printf '%s' "$STORY_OWNER_KEY" | $WR secret put STORY_OWNER_KEY
fi

echo "== deploy =="
$WR deploy
