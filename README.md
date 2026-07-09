# QuánPay — QR stablecoin payments + immutable on-chain receipts

> **Stellar APAC Hackathon 2026 · Track: Payments · Project code: `QPAY`**
>
> Micro-merchants accept digital money with a single QR sticker. Near-zero fees,
> settlement in seconds, and every payment writes a permanent on-chain receipt —
> a trustworthy revenue ledger the merchant can later use to prove income.

QuánPay is one Soroban contract that is **both a payment gateway and a receipt
ledger**. A customer scans a QR, pays a stablecoin; the contract moves the money
straight to the merchant's wallet **and** records an immutable `Receipt` + emits a
`paid` event that updates the merchant dashboard in real time.

---

## Problem

Vietnam has millions of micro-merchants — food stalls, market sellers, coffee
carts. Every way they take money hurts:

- **Cash:** no books, counted by hand, no real revenue record → can't prove
  cash-flow to borrow.
- **Bank transfer / bank QR:** bank-dependent, hidden fees on tiny orders, slow
  batched settlement, and near-useless for foreign tourists.
- **Card POS:** 1.5–3% per transaction, hardware + paperwork — too much for a
  small stall.

Net: merchants get paid in a way that is **opaque, costly, and has no trustworthy
ledger**.

## Solution

**QuánPay = paste one QR.**

1. Owner creates a store in the app → gets a `merchant_id`.
2. Owner types an amount (₫) → app shows a **QR** (dynamic per order, or a static
   "table" QR where the customer types the amount).
3. Customer **scans**, sees *"Bún chị Hoa — 1.85 USDC"*, taps **Pay** →
   stablecoin lands in the owner's wallet in seconds, fee ≈ 0.
4. Each payment writes an **immutable on-chain receipt** (permanent, tamper-proof).
5. Owner opens the **dashboard**: real-time revenue, receipts, daily chart, and
   **"Cash out to VND"** (SEP-24 off-ramp).

## How it works on Stellar

QuánPay leans on Stellar primitives instead of rebuilding them (composability):

- **Soroban smart contract** (Rust) — payment gateway + immutable receipt ledger.
- **Stellar Asset Contract (SAC)** — the payment token is moved via the standard
  token interface (`transfer`). Demo uses the **native XLM SAC** (bulletproof, no
  trustlines); swap `TOKEN_ID` for a **USDC** SAC in production.
- **Freighter** wallet — the customer signs the `pay` transaction.
- **Soroban RPC** — reads via simulation, writes via `prepareTransaction` + send,
  and the dashboard streams `paid` events via `getEvents`.
- **SEP-24 off-ramp** (to VND) — flow is present as a clearly-labelled mock (no
  public VND Testnet anchor exists; see `BLOCKERS.md`).

Why Stellar fits micro-merchants: **fee ≈ 0** (accept a 10,000₫ order profitably),
**~5s settlement**, built-in **stablecoin + anchor off-ramp**, and **immutable
on-chain receipts** as the basis for transparent books and future micro-credit.

### Architecture

```
MERCHANT                                   CUSTOMER
  │ register_merchant                        │ scan QR → pay page
  │ POS: amount → dynamic QR                 │ connect Freighter
  ▼                                          ▼ pay(merchant_id, order_id, amount, payer)
┌─────────────────────────────────────────────────────────────┐
│  QuánPay Soroban contract (Rust + soroban-sdk 26)            │
│  • merchant registry                                         │
│  • pay → token.transfer(payer → owner) via SAC               │
│  • writes IMMUTABLE Receipt + emits `paid` event             │
│  • order_id unique per merchant → anti double-charge         │
└───────────────┬─────────────────────────────────────────────┘
                │ token (USDC / native XLM SAC) → merchant wallet
                │
   Dashboard (React): real-time revenue + receipts + chart (getEvents/polling)
                │
   Off-ramp: SEP-24 (mock) → VND
```

## Contract interface

| Function | Caller | Purpose |
|---|---|---|
| `register_merchant(owner, name, token) -> u64` | Merchant | `require_auth(owner)`; create store, return `merchant_id`. |
| `pay(merchant_id, order_id, amount, payer) -> u64` | Customer | `require_auth(payer)`; check merchant + unused `order_id`; `token.transfer(payer→owner)`; write Receipt; bump total; emit `paid`; return `receipt_id`. |
| `get_merchant(merchant_id) -> Merchant` | Anyone | Store name/owner/token for the pay page. |
| `get_receipt(receipt_id) -> Receipt` | Anyone | Public receipt lookup. |
| `get_merchant_receipts(merchant_id) -> Vec<u64>` | Merchant | Dashboard receipt list. |
| `get_merchant_total(merchant_id) -> i128` | Merchant | Precomputed revenue total. |
| `is_order_paid(merchant_id, order_id) -> bool` | Anyone | Helper. |

Guarantees: receipts are **write-once** (never mutated/deleted), `order_id` is
**unique per merchant** (blocks replay/double-charge), auth is enforced on the
acting party, and `pay` **emits an event** for real-time UIs.

## Tech stack & verified versions (July 2026)

- **Contract:** Rust + `soroban-sdk 26.1.0`, built/deployed with `stellar-cli` (26/27).
  Build target `wasm32v1-none`. Release profile has `overflow-checks = true`
  (required by stellar-cli 26+).
- **Frontend:** React 19 + Vite 6 + TypeScript 5.7 + TailwindCSS 3.4;
  `@stellar/stellar-sdk 16`, `@stellar/freighter-api 6`, `qrcode.react`, `recharts`,
  `jspdf`. Verified: `tsc --noEmit` clean and `vite build` succeeds.

## Run locally

Prereqs: **Rust 1.84+** (`rustup`), **stellar-cli 26+**, **Node 20+**, and the
**Freighter** browser extension with **two Testnet accounts** (one merchant, one
customer).

```bash
# 1. Contract: test, then deploy to Testnet + wire up config
make test                       # runs the 5 unit tests
bash scripts/deploy.sh          # builds, deploys, writes deployments.json + frontend/.env

# 2. Prove the full flow on-chain (money moves, receipt written, replay blocked)
bash scripts/e2e.sh

# 3. Frontend
cd frontend && npm install && npm run dev      # http://localhost:5173
```

`scripts/deploy.sh` prints and stores your **CONTRACT_ID** and **TOKEN_ID**, and
generates `frontend/.env` so the UI points at your deployment.

Optional — use a named "USDC-like" test token instead of native XLM:

```bash
bash scripts/optional-testusd-token.sh   # deploys a TESTUSD SAC + trustlines + mint
```

## Deployment

Fill in after running `scripts/deploy.sh` (values live in `deployments.json`):

| | |
|---|---|
| Network | Stellar **Testnet** |
| `CONTRACT_ID` | `C… (see deployments.json / frontend/.env)` |
| `TOKEN_ID` | `C… (native XLM SAC by default)` |

> Note: deployment must run on a machine with Testnet network access. It was **not**
> executed inside the build sandbox because that environment's network allowlist
> blocks Stellar Testnet (Friendbot / RPC / Horizon) and the Rust toolchain
> download. All code is written and verified (contract reviewed against current
> `soroban-sdk` docs; frontend typechecks + builds). See `BLOCKERS.md`.

## Demo script (matches the pitch)

1. **Merchant** tab → Connect Freighter A → create store *"Bún chị Hoa"*.
2. Enter **45,000₫** → QR appears (*≈ 1.85 tokens*).
3. Open the QR link in an incognito tab (**Customer**, Freighter B) → *"Bún chị Hoa
   — 1.85"* → **Pay** → real tx on Testnet.
4. Back on the Merchant dashboard → **auto-updates**: +1 order, revenue up, new
   receipt, a *"cạch"* chime.
5. Click the receipt → public **on-chain lookup** page (+ PDF with a lookup QR).
6. Click **"Cash out to VND"** → SEP-24 off-ramp flow (mock).
7. (Optional) Re-pay the same `order_id` → rejected (anti double-charge).

## Repository layout

```
contracts/quanpay/        Soroban contract (src/lib.rs) + tests (src/test.rs)
scripts/                  deploy.sh · e2e.sh · optional-testusd-token.sh
frontend/                 React + Vite app (merchant + customer + receipt pages)
Makefile                  build / test / deploy / e2e / token / fe shortcuts
DECISIONS.md              key choices + rationale
BLOCKERS.md               what's mocked / blocked and why
STATUS.md                 what's done, how to run, what needs the user's machine
Brief-QPAY.md             original hackathon brief
```

## Team

QuánPay — Stellar APAC Hackathon 2026 (Payments).

## License

MIT — see `LICENSE`.
