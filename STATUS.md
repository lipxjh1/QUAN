# STATUS — QuánPay build handoff

## Where it's at
- **Phase 1 (required): code complete + frontend verified.** Contract, 5 unit
  tests, deploy + e2e scripts, and a full two-role frontend are done. The frontend
  **typechecks clean and builds** (`tsc --noEmit` = 0 errors, `vite build` OK).
- **Phase 2 (bonus): implemented.** Off-ramp (SEP-24 mock), public receipt page +
  PDF with lookup QR, daily revenue chart, static "table" QR, and real-time
  "cạch" sound + toast are all in.
- **Remaining step = deploy on your machine.** Building/deploying the Rust contract
  to Testnet and running `cargo test` must be done where Rust + stellar-cli + Testnet
  access exist — the build sandbox blocks those (see `BLOCKERS.md`). One command does it.

## IDs
Filled in by `scripts/deploy.sh` (written to `deployments.json` + `frontend/.env`):
- `CONTRACT_ID` = _(run deploy)_
- `TOKEN_ID` = _(native XLM SAC by default; run deploy)_
- Network = Testnet · Passphrase = `Test SDF Network ; September 2015`

## Run it
```bash
# contract
make test                      # 5 unit tests (register / pay / dup order / bad merchant / totals)
bash scripts/deploy.sh         # build + deploy Testnet -> CONTRACT_ID, TOKEN_ID, frontend/.env
bash scripts/e2e.sh            # on-chain proof: money moves, receipt written, replay blocked

# frontend  (http://localhost:5173)
cd frontend && npm install && npm run dev
```

## Tests / verification
- **Contract unit tests (5)** — written in `contracts/quanpay/src/test.rs`; run with
  `make test`. Cases: (1) register stores + ids, (2) valid pay moves token + writes
  receipt + bumps total + emits event, (3) duplicate `order_id` rejected, (4) pay to
  unknown merchant fails, (5) multi-pay receipts list + total correct.
- **Frontend** — verified in-sandbox: `tsc --noEmit` 0 errors; `vite build` succeeds.
- **Scripts** — use only verified current CLI syntax (`stellar keys generate --fund`,
  `--source-account`, `stellar contract id asset --asset native`, `tx new change-trust`).

## Demo script (2.6)
1. Merchant tab → Connect Freighter A → create "Bún chị Hoa".
2. Enter 45,000₫ → QR (≈ 1.85 tokens).
3. Incognito tab → open QR link → Freighter B → Pay → real Testnet tx.
4. Merchant dashboard auto-updates: +1 order, revenue up, new receipt, chime.
5. Open receipt → on-chain lookup page (+ PDF).
6. "Đổi ra VND" → SEP-24 off-ramp (mock).
7. Re-pay same order_id → rejected.

## Mocked / not done (+ why)
- **Off-ramp to VND**: MOCK — no public VND SEP-24 Testnet anchor (`BLOCKERS.md`).
- **Deploy/tests not run in sandbox**: environment blocks Testnet + Rust toolchain;
  run the two commands above on your machine.
- **Token = native XLM SAC** by default (robust, trustline-free). For a named
  "USDC-like" token run `scripts/optional-testusd-token.sh` and repoint `TOKEN_ID`.
- **`node_modules` / `.npmcache`** may linger in the folder (sandbox couldn't delete);
  git-ignored — delete them or just `npm install`.

## Suggested next steps
- Run deploy + e2e, paste the real `CONTRACT_ID`/`TOKEN_ID` into `README.md`.
- Make the 8-slide deck + 5 Q&A. Pitch angles: fee ≈ 0 for tiny orders, immutable
  on-chain receipts as trustworthy books → micro-credit, VND off-ramp, and
  composability (USDC + Freighter + SAC + SEP-24).
