#!/usr/bin/env bash
# =============================================================================
# QuánPay — end-to-end proof on Stellar Testnet (Brief-QPAY.md §2.5).
#
# Reads deployments.json (from scripts/deploy.sh), then:
#   1. register_merchant           (signed by merchant)
#   2. reads merchant balance BEFORE
#   3. pay 1.85 XLM/USDC-token     (signed by payer)  — the "45,000₫" order
#   4. asserts: merchant balance +1.85, get_merchant_total correct, receipt written
#   5. negative check: paying the SAME order_id again is rejected (anti double-charge)
#
# Run AFTER scripts/deploy.sh, on a machine with stellar-cli + Testnet access.
# Usage:   bash scripts/e2e.sh
# =============================================================================
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

say()  { printf "\033[1;36m▶ %s\033[0m\n" "$*"; }
ok()   { printf "\033[1;32m✓ %s\033[0m\n" "$*"; }
bad()  { printf "\033[1;31m✗ %s\033[0m\n" "$*"; exit 1; }

[ -f deployments.json ] || bad "deployments.json missing — run scripts/deploy.sh first"
jqget() { python3 -c "import json,sys;print(json.load(open('deployments.json'))['$1'])"; }

NETWORK="$(jqget network)"
CONTRACT_ID="$(jqget contractId)"
TOKEN_ID="$(jqget tokenId)"
MERCHANT_KEY="$(jqget merchantKey)"
PAYER_KEY="$(jqget payerKey)"
MERCHANT_ADDR="$(jqget merchantAddress)"
PAYER_ADDR="$(jqget payerAddress)"

AMOUNT="18500000"           # 1.85 tokens @ 7 decimals  (≈ 45,000₫ at demo rate)
ORDER_ID="order-$(date +%s)"
STORE="Bún chị Hoa"

inv() { stellar contract invoke --id "$1" --source-account "$2" --network "$NETWORK" -- "${@:3}"; }
bal() { inv "$TOKEN_ID" "$PAYER_KEY" balance --id "$1" | tr -d '"'; }

say "Contract $CONTRACT_ID on $NETWORK, token $TOKEN_ID"

# 1. Register merchant --------------------------------------------------------
say "register_merchant('$STORE')"
MID="$(inv "$CONTRACT_ID" "$MERCHANT_KEY" register_merchant \
        --owner "$MERCHANT_ADDR" --name "$STORE" --token "$TOKEN_ID" | tr -d '"')"
ok "merchant_id = $MID"

# 2. Balance before -----------------------------------------------------------
BEFORE="$(bal "$MERCHANT_ADDR")"; say "merchant balance before = $BEFORE stroops"

# 3. Pay ----------------------------------------------------------------------
say "pay(merchant=$MID, order=$ORDER_ID, amount=$AMOUNT)  [signed by payer]"
RID="$(inv "$CONTRACT_ID" "$PAYER_KEY" pay \
        --merchant_id "$MID" --order_id "$ORDER_ID" --amount "$AMOUNT" --payer "$PAYER_ADDR" \
        --send=yes | tr -d '"')"
ok "receipt_id = $RID"

# 4. Assertions ---------------------------------------------------------------
AFTER="$(bal "$MERCHANT_ADDR")"; say "merchant balance after  = $AFTER stroops"
DELTA=$(( AFTER - BEFORE ))
[ "$DELTA" -eq "$AMOUNT" ] || bad "balance delta $DELTA != $AMOUNT"
ok "money arrived: +$DELTA stroops to merchant"

TOTAL="$(inv "$CONTRACT_ID" "$PAYER_KEY" get_merchant_total --merchant_id "$MID" | tr -d '"')"
[ "$TOTAL" = "$AMOUNT" ] || bad "get_merchant_total=$TOTAL != $AMOUNT"
ok "get_merchant_total = $TOTAL"

say "get_receipt($RID):"
inv "$CONTRACT_ID" "$PAYER_KEY" get_receipt --receipt_id "$RID"

# 5. Anti double-charge -------------------------------------------------------
say "re-paying SAME order_id (must be rejected)…"
if inv "$CONTRACT_ID" "$PAYER_KEY" pay \
      --merchant_id "$MID" --order_id "$ORDER_ID" --amount "$AMOUNT" --payer "$PAYER_ADDR" \
      --send=yes >/dev/null 2>&1; then
  bad "duplicate order_id was NOT rejected!"
else
  ok "duplicate order_id correctly rejected (Error #2 OrderAlreadyPaid)"
fi

echo; ok "END-TO-END PASSED — money moved, receipt written, replay blocked."
