#!/usr/bin/env bash
# Initialize the QuánPay git repo with milestone commits.
# Run on your own machine (the build sandbox's filesystem blocked git, and may have
# left a broken/partial .git or ._broken_git behind — this script clears it first).
#   bash scripts/git-init.sh
set -euo pipefail
cd "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# Clean any partial repo left by the build sandbox.
rm -rf ._broken_git 2>/dev/null || true
if [ -d .git ] && ! git rev-parse --git-dir >/dev/null 2>&1; then
  echo "Removing broken .git left by the build sandbox…"; rm -rf .git
fi
if [ -d .git ]; then echo "A valid git repo already exists — aborting."; exit 1; fi

git init -q
git add .gitignore LICENSE Brief-QPAY.md Cargo.toml Makefile
git commit -q -m "chore: scaffold — workspace, brief, license, gitignore, Makefile"

git add contracts/quanpay/Cargo.toml contracts/quanpay/src/lib.rs
git commit -q -m "feat(contract): QuánPay Soroban contract — register_merchant/pay/getters, SAC transfer, immutable receipts, paid event, per-merchant order_id uniqueness"

git add contracts/quanpay/src/test.rs
git commit -q -m "test(contract): 5 unit tests — register, pay (token+receipt+total+event), duplicate order_id, unknown merchant, multi-pay totals"

git add scripts/deploy.sh scripts/e2e.sh scripts/optional-testusd-token.sh scripts/git-init.sh
git commit -q -m "feat(scripts): Testnet deploy, on-chain e2e proof, optional TESTUSD SAC token"

git add frontend/package.json frontend/index.html frontend/vite.config.ts \
        frontend/tsconfig.json frontend/tsconfig.node.json frontend/tailwind.config.js \
        frontend/postcss.config.js frontend/.env.example frontend/src
git commit -q -m "feat(frontend): merchant POS + real-time dashboard, customer pay page, on-chain receipt lookup (React 19 + Vite + TS + Tailwind, stellar-sdk + Freighter)"

git add -A
git commit -q -m "docs+phase2: README/DECISIONS/BLOCKERS/STATUS; off-ramp mock, PDF receipt, revenue chart, static QR, cash-register sound"

echo "Done. History:"; git --no-pager log --oneline
