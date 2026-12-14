#!/usr/bin/env bash
# Prints a one-click clinician sign-in link without sending an email.
# The link works once and expires after the project's magic-link lifetime (1 hour by default),
# so run this shortly before you need it.
#
# Usage: scripts/signin-link.sh you@example.com
set -euo pipefail

EMAIL="${1:?usage: scripts/signin-link.sh <clinician email>}"
REF="${SUPABASE_PROJECT_REF:-jtxbuvcslrggosrjxqjz}"
SITE="${SITE_URL:-https://zazapatero1-oss.github.io/PRO/}"
export PATH="$HOME/.local/node/bin:$HOME/.local/bin:$PATH"

KEY="$(supabase projects api-keys --project-ref "$REF" -o json 2>/dev/null \
  | python3 -c 'import json,sys; print(next(k["api_key"] for k in json.load(sys.stdin) if k["name"]=="service_role"))')"

BODY="$(python3 -c 'import json,sys; print(json.dumps({"type":"magiclink","email":sys.argv[1],"redirect_to":sys.argv[2]}))' "$EMAIL" "${SITE}clinician")"

curl -fsS "https://$REF.supabase.co/auth/v1/admin/generate_link" \
  -H "apikey: $KEY" -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d "$BODY" \
  | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d.get("action_link") or d["properties"]["action_link"])'
