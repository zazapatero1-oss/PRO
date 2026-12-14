#!/usr/bin/env bash
# Sets (or changes) a clinician's sign-in password. The password is typed into a hidden prompt
# and sent straight to Supabase; it is never printed or saved.
#
# Usage: scripts/set-password.sh you@example.com
set -euo pipefail

EMAIL="${1:?usage: scripts/set-password.sh <clinician email>}"
REF="${SUPABASE_PROJECT_REF:-jtxbuvcslrggosrjxqjz}"
export PATH="$HOME/.local/node/bin:$HOME/.local/bin:$PATH"

KEY="$(supabase projects api-keys --project-ref "$REF" -o json 2>/dev/null \
  | python3 -c 'import json,sys; print(next(k["api_key"] for k in json.load(sys.stdin) if k["name"]=="service_role"))')"
API="https://$REF.supabase.co/auth/v1/admin"

# generate_link returns the account's id; the link itself is discarded unused.
USER_ID="$(python3 -c 'import json,sys; print(json.dumps({"type":"magiclink","email":sys.argv[1]}))' "$EMAIL" \
  | curl -fsS "$API/generate_link" -H "apikey: $KEY" -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" -d @- \
  | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d.get("id") or d["user"]["id"])')"

read -rsp "New password (at least 8 characters): " PW1; echo
read -rsp "Type it again: " PW2; echo
[ "$PW1" = "$PW2" ] || { echo "Passwords did not match. Nothing changed."; exit 1; }
[ "${#PW1}" -ge 8 ] || { echo "Too short. Nothing changed."; exit 1; }

printf '%s' "$PW1" | python3 -c 'import json,sys; print(json.dumps({"password":sys.stdin.read()}))' \
  | curl -fsS -o /dev/null -X PUT "$API/users/$USER_ID" -H "apikey: $KEY" -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" -d @-
unset PW1 PW2
echo "Password set. Sign in at https://zazapatero1-oss.github.io/PRO/clinician with your email and this password."
