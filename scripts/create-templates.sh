#!/usr/bin/env bash
# Creates the WhatsApp message templates this integration sends.
#
# Templates are required for anything outside the 24-hour customer service
# window - which is every post-payment update. Approval takes a few days.
#
# Usage:  ./scripts/create-templates.sh [WABA_ID]
# Reads META_SYSTEM_USER_TOKEN, WABA_ID and GRAPH_API_VERSION from .env.
# Pass a WABA id to override the one in .env - useful for submitting against
# a test WABA before the production number exists.

set -euo pipefail
cd "$(dirname "$0")/.."

[ -f .env ] || { echo "No .env found. Copy .env.example first." >&2; exit 1; }
set -a; . ./.env; set +a

: "${META_SYSTEM_USER_TOKEN:?set META_SYSTEM_USER_TOKEN in .env}"
WABA_ID="${1:-${WABA_ID:-}}"
: "${WABA_ID:?set WABA_ID in .env or pass it as the first argument}"
API="https://graph.facebook.com/${GRAPH_API_VERSION:-v23.0}/${WABA_ID}/message_templates"

echo "Submitting to WABA ${WABA_ID}"
echo

submit() {
  local name="$1" payload="$2"
  printf '%-18s ' "$name"
  local out code
  out=$(curl -sS -w '\n%{http_code}' -X POST "$API" \
    -H "Authorization: Bearer ${META_SYSTEM_USER_TOKEN}" \
    -H 'Content-Type: application/json' \
    -d "$payload")
  code=$(printf '%s' "$out" | tail -n1)
  body=$(printf '%s' "$out" | sed '$d')
  if [ "$code" = "200" ]; then
    echo "submitted  ($(printf '%s' "$body" | grep -o '"status":"[A-Z_]*"' || echo 'PENDING'))"
  else
    echo "FAILED ($code)"
    printf '  %s\n' "$body"
  fi
}

# {{1}} order id
submit order_confirmed '{
  "name":"order_confirmed","language":"en","category":"UTILITY",
  "components":[{"type":"BODY",
    "text":"Thanks for your order with Nut Tribe. Your order {{1}} has been confirmed and we are preparing it for dispatch.",
    "example":{"body_text":[["NT-1047"]]}}]}'

# {{1}} order id, {{2}} amount in rupees
submit payment_received '{
  "name":"payment_received","language":"en","category":"UTILITY",
  "components":[{"type":"BODY",
    "text":"We have received your payment of Rs {{2}} for order {{1}}. We will let you know as soon as it ships.",
    "example":{"body_text":[["NT-1047","650"]]}}]}'

# {{1}} order id, {{2}} courier, {{3}} awb
submit order_shipped '{
  "name":"order_shipped","language":"en","category":"UTILITY",
  "components":[{"type":"BODY",
    "text":"Good news! Your Nut Tribe order {{1}} has shipped via {{2}}. Your tracking number is {{3}}. Thank you for shopping with us.",
    "example":{"body_text":[["NT-1047","Delhivery","1234567890"]]}}]}'

# {{1}} order id
submit order_delivered '{
  "name":"order_delivered","language":"en","category":"UTILITY",
  "components":[{"type":"BODY",
    "text":"Your Nut Tribe order {{1}} has been delivered. We hope you enjoy it - reply here if anything is not right.",
    "example":{"body_text":[["NT-1047"]]}}]}'

echo
echo "Check status in WhatsApp Manager > Message templates. Approval usually takes"
echo "a few hours to a couple of days. Nothing can be sent until a template is APPROVED."
