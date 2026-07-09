# BLOCKERS — what's blocked/mocked and why

Per the brief's rule: when something can't be solved autonomously, document it,
mock it clearly, and keep the rest of the pipeline moving.

## 1. Contract not compiled/deployed *inside the build sandbox* (environmental)
The environment used to author this project has a **network allowlist** that blocks:
- Stellar **Testnet** endpoints — Friendbot, `soroban-testnet.stellar.org` (RPC),
  `horizon-testnet.stellar.org` (all return `blocked-by-allowlist`).
- The **Rust toolchain** installer (`static.rust-lang.org`) and crate tarball
  downloads (`static.crates.io`).

Consequence: `stellar contract build` / `deploy` and `cargo test` could not be run
here. **Mitigation:** the contract + tests are written and reviewed against the
current `soroban-sdk 26.1` docs, and everything needed to deploy in one command is
provided. On any machine with Rust + stellar-cli + Testnet access:

```bash
make test               # run the 5 unit tests
bash scripts/deploy.sh  # build + deploy to Testnet, capture CONTRACT_ID/TOKEN_ID
bash scripts/e2e.sh     # end-to-end proof on Testnet
```

The **frontend was fully verified** in-sandbox (npm reachable): `tsc --noEmit` clean,
`vite build` succeeds (1100 modules).

## 2. SEP-24 off-ramp to VND is mocked
There is no reliable public **SEP-24 Testnet anchor that supports VND**. The
off-ramp is implemented as a clearly-labelled **MOCK** in the dashboard
(`frontend/src/lib/offramp.ts` + the "Đổi ra VND" modal, badged `MOCK · SEP-24`):
it computes a real quote (amount → ₫ minus a 1% anchor fee) and simulates the
interactive step + settlement. Swap in a real SEP-24 anchor's `/transactions/deposit`
interactive flow when one is available.

## 3. `node_modules` / `.npmcache` could not be deleted from the output folder
The sandbox mount returned `Operation not permitted` on unlink, so a partial
`frontend/node_modules/` and a `.npmcache/` may remain in the delivered folder.
They are **git-ignored** and harmless. Delete them from your file explorer, or just
run `cd frontend && npm install` (it will produce a correct, complete `node_modules`).

## 4. Git could not be initialized in the sandbox
The mount filesystem blocks git (can't unlink lock files; corrupts `.git/config`).
A partial `.git/` (or `._broken_git/`) may remain in the folder — **delete it**, then
run **`bash scripts/git-init.sh`** on your machine to create the repo with clean
milestone commits (scaffold → contract → tests → scripts → frontend → docs+phase2).
