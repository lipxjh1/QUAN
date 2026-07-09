#!/usr/bin/env bash
# =============================================================================
# OPTIONAL — create a custom "USDC-like" test stablecoin (TESTUSD) via the
# Stellar Asset Contract, instead of using native XLM as the demo token.
#
# The main demo (scripts/deploy.sh) uses native XLM because it needs no
# trustlines and is bulletproof for a live pitch. Use THIS only if you want the
# on-chain asset to literally read "TESTUSD" (closer to the USDC narrative).
#
# Classic assets require the RECEIVER to hold a trustline, so both the payer and
# the merchant must trust TESTUSD before they can hold it.
#
# After running, edit deployments.json + frontend/.env to point TOKEN_ID at the
# printed SAC id, and re-run register_merchant with the new token.
#
# Usage:  bash scripts/optional-testusd-token.sh
# =============================================================================
set -euo pipefail
NETWORK="${NETWORK:-testnet}"
ISSUER_KEY="${ISSUER_KEY:-quanpay-issuer}"
MERCHANT_KEY="${MERCHANT_KEY:-quanpay-merchant}"
PAYER_KEY="${PAYER_KEY:-quanpay-payer}"
CODE="TESTUSD"
MINT_AMOUNT="1000000000"   # 100 TESTUSD @ 7 decimals

say() { printf "\033[1;36m▶ %s\033[0m\n" "$*"; }
ok()  { printf "\033[1;32m✓ %s\033[0m\n" "$*"; }

ensure_key() { stellar keys address "$1" >/dev/null 2>&1 || stellar keys generate "$1" --network "$NETWORK" --fund; }
ensure_key "$ISSUER_KEY"; ensure_key "$MERCHANT_KEY"; ensure_key "$PAYER_KEY"

ISSUER_ADDR="$(stellar keys address "$ISSUER_KEY")"
MERCHANT_ADDR="$(stellar keys address "$MERCHANT_KEY")"
PAYER_ADDR="$(stellar keys address "$PAYER_KEY")"
ASSET="$CODE:$ISSUER_ADDR"
say "asset = $ASSET"

# 1. Deploy the SAC for TESTUSD:ISSUER
say "deploying SAC for $ASSET"
TOKEN_ID="$(stellar contract asset deploy --asset "$ASSET" --source-account "$ISSUER_KEY" --network "$NETWORK" 2>/dev/null | tail -n1)"
ok "TOKEN_ID (TESTUSD SAC) = $TOKEN_ID"

# 2. Trustlines: payer + merchant must trust TESTUSD to hold it
say "creating trustlines (payer + merchant)"
stellar tx new change-trust --source-account "$PAYER_KEY"    --line "$ASSET" --limit 1000000000000 --network "$NETWORK"
stellar tx new change-trust --source-account "$MERCHANT_KEY" --line "$ASSET" --limit 1000000000000 --network "$NETWORK"
ok "trustlines set"

# 3. Mint TESTUSD to the payer (issuer is the SAC admin)
say "minting $MINT_AMOUNT to payer"
stellar contract invoke --id "$TOKEN_ID" --source-account "$ISSUER_KEY" --network "$NETWORK" \
  -- mint --to "$PAYER_ADDR" --amount "$MINT_AMOUNT"
ok "minted"

echo
ok "Custom token ready: $TOKEN_ID"
echo "   Now set TOKEN_ID=$TOKEN_ID in deployments.json and frontend/.env,"
echo "   set VITE_TOKEN_SYMBOL=TESTUSD, then re-run register_merchant with this token."
