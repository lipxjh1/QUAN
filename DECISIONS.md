# DECISIONS — key choices & rationale

Autonomous build decisions (per the brief: pick the simplest, safest, most
demo-able option and keep moving).

## Toolchain / versions (verified against live docs, July 2026)
- **soroban-sdk = 26.1.0** — current stable that docs.rs resolves as `latest`
  (27.0.0 exists but 26.1.0 is the well-documented stable; the deployed contract's
  SDK version is independent of the CLI version, so `stellar-cli` 26/27 both build it).
- **Build target `wasm32v1-none`** — the current Soroban Wasm target (replaced
  `wasm32-unknown-unknown` in recent stellar-cli). `stellar contract build` selects it.
- **`overflow-checks = true` in `[profile.release]`** — REQUIRED: stellar-cli 26+
  errors on a release build without it.
- **Frontend:** React 19 + **Vite 6** + TS 5.7 + **Tailwind 3.4**. Chose the
  battle-tested stable line over the newest majors (Vite 8 / Tailwind 4 / TS 7) for
  reliability — verified `tsc --noEmit` clean and `vite build` succeeds.
- **@stellar/stellar-sdk 16**, **@stellar/freighter-api 6** (verified the v6 API:
  `requestAccess()/getAddress()` return `{ address }`; `signTransaction(xdr, { networkPassphrase, address })` returns `{ signedTxXdr }`).

## Contract design
- **One contract = gateway + ledger.** `pay` transfers the token AND writes an
  immutable receipt in the same call, so the receipt can never disagree with the money.
- **Anti double-charge** via a persistent `OrderUsed(merchant_id, order_id)` flag —
  `order_id` is unique *per merchant*. Second use panics (`Error::OrderAlreadyPaid`).
- **Storage split:** small counters (`NextMerchantId`, `NextReceiptId`) in `instance`
  storage; merchants/receipts/lists/totals in `persistent` storage.
- **Precomputed `MerchantTotal`** so the dashboard total is O(1).
- **Events:** used the stable `env.events().publish(("paid", merchant_id), data)` API
  (rather than the newer `#[contractevent]` macro) for maximum version safety.
- **No explicit TTL bumping in the MVP.** Fresh persistent entries live long enough
  for a hackathon demo; adding aggressive `extend_ttl` risks exceeding max-TTL errors.
  Documented as a known simplification (add TTL bumps for production).
- **Payment token = native XLM SAC by default.** Classic custom assets need the
  receiver to hold a trustline (extra friction that can break a live demo). Native
  XLM's SAC needs none and every Friendbot account has XLM. The UI still labels the
  token "USDC" (configurable). `scripts/optional-testusd-token.sh` provides the full
  custom-token path (SAC deploy + trustlines + mint) for teams who want a named token.

## Frontend
- **Reads via simulation** with a throwaway `Keypair.random()` source account (a
  read-only simulate doesn't require the source to exist on-chain) — lets the pay
  page show the store name before the customer connects a wallet.
- **Writes:** `prepareTransaction` (simulate + attach Soroban auth + fees) → Freighter
  sign → `sendTransaction` → poll `getTransaction`. Payer == source == required-auth,
  so source-account auth also authorizes the nested token transfer.
- **Real-time dashboard:** primary source is polling `get_merchant_receipts` /
  `get_merchant_total` every 5s (reliable); `getEvents` on the `paid` topic is also
  implemented and wrapped in try/catch so RPC event-window limits never break the UI.
  New receipts trigger a "cạch" chime + toast.
- **Hash routing** (`HashRouter`) so QR deep links (`#/pay?m&o&amt`) and receipt
  pages (`#/r/:id`) work on any static host without server rewrites.
- **Demo FX rate = 24,324 ₫ / token** (config `VITE_DEMO_VND_PER_TOKEN`), clearly
  labelled "demo rate" — makes 45,000₫ ≈ 1.85 tokens (matches the brief's story).
- **Token amounts** use 7 decimals (Stellar standard); amounts flow as base-unit
  `bigint` end-to-end to avoid float drift.
