#![no_std]
//! QuánPay — a Soroban contract that is BOTH a payment gateway AND an immutable
//! receipt ledger for micro-merchants.
//!
//! Flow: a merchant registers once (`register_merchant`). A customer scans a QR and
//! calls `pay(...)`. The contract moves stablecoin from the payer to the merchant's
//! wallet via the token's Stellar Asset Contract (SAC) interface, writes an immutable
//! `Receipt`, bumps the merchant's running total, and emits a `paid` event so the
//! dashboard can update in real time.
//!
//! Design rules (see Brief-QPAY.md §2.2):
//!   * `order_id` is unique per merchant  -> blocks double-charge / replay.
//!   * Receipts are write-once, never mutated or deleted -> immutability is the pitch.
//!   * `register_merchant` and `pay` both enforce `require_auth` on the acting party.
//!   * `pay` emits an event for real-time frontends.

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, panic_with_error, symbol_short, token,
    Address, Env, String, Vec,
};

// ----------------------------------------------------------------------------
// Data model
// ----------------------------------------------------------------------------

#[derive(Clone)]
#[contracttype]
pub struct Merchant {
    pub id: u64,
    pub owner: Address, // merchant wallet — funds land here
    pub name: String,   // e.g. "Bún chị Hoa"
    pub token: Address, // accepted token (USDC SAC / test token SAC)
    pub created_at: u64,
}

#[derive(Clone)]
#[contracttype]
pub struct Receipt {
    pub id: u64,
    pub merchant_id: u64,
    pub order_id: String, // merchant-generated order id (dedupe key)
    pub payer: Address,
    pub amount: i128,   // token base units (7 decimals for Stellar assets)
    pub timestamp: u64, // ledger time — immutable receipt clock
}

/// Composite key marking an (merchant_id, order_id) pair as already paid.
#[derive(Clone)]
#[contracttype]
pub struct OrderKey {
    pub merchant_id: u64,
    pub order_id: String,
}

/// Storage keys. `persistent` for anything that can grow / must survive; small
/// counters live in `instance` storage.
#[contracttype]
pub enum DataKey {
    NextMerchantId,        // instance: u64 counter (starts at 1)
    NextReceiptId,         // instance: u64 counter (starts at 1)
    Merchant(u64),         // persistent: Merchant
    Receipt(u64),          // persistent: Receipt
    MerchantReceipts(u64), // persistent: Vec<u64> of receipt ids
    MerchantTotal(u64),    // persistent: i128 running revenue
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    MerchantNotFound = 1,
    OrderAlreadyPaid = 2, // duplicate order_id for this merchant (anti double-charge)
    InvalidAmount = 3,    // amount must be > 0
    ReceiptNotFound = 4,
}

// ----------------------------------------------------------------------------
// Contract
// ----------------------------------------------------------------------------

#[contract]
pub struct QuanPay;

#[contractimpl]
impl QuanPay {
    /// Register a store. Only the owner can register themselves. Returns the new
    /// `merchant_id`.
    pub fn register_merchant(env: Env, owner: Address, name: String, token: Address) -> u64 {
        owner.require_auth();

        let id: u64 = env
            .storage()
            .instance()
            .get(&DataKey::NextMerchantId)
            .unwrap_or(1u64);

        let merchant = Merchant {
            id,
            owner: owner.clone(),
            name,
            token,
            created_at: env.ledger().timestamp(),
        };

        env.storage().persistent().set(&DataKey::Merchant(id), &merchant);
        env.storage()
            .persistent()
            .set(&DataKey::MerchantReceipts(id), &Vec::<u64>::new(&env));
        env.storage()
            .persistent()
            .set(&DataKey::MerchantTotal(id), &0i128);
        env.storage()
            .instance()
            .set(&DataKey::NextMerchantId, &(id + 1));

        env.events().publish((symbol_short!("reg"), id), owner);
        id
    }

    /// Pay a merchant. Called (and authorized) by the customer.
    ///
    /// Checks the merchant exists and this `order_id` has not been paid before
    /// (per-merchant uniqueness -> blocks double-charge / replay). Transfers
    /// `amount` of the merchant's token from `payer` to the merchant owner via the
    /// token contract, writes an immutable `Receipt`, bumps the running total, and
    /// emits a `paid` event. Returns the new `receipt_id`.
    pub fn pay(env: Env, merchant_id: u64, order_id: String, amount: i128, payer: Address) -> u64 {
        payer.require_auth();

        if amount <= 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }

        let merchant: Merchant = env
            .storage()
            .persistent()
            .get(&DataKey::Merchant(merchant_id))
            .unwrap_or_else(|| panic_with_error!(&env, Error::MerchantNotFound));

        // Anti double-charge: reject a re-used order_id for this merchant.
        let order_key = OrderKey {
            merchant_id,
            order_id: order_id.clone(),
        };
        if env.storage().persistent().has(&order_key) {
            panic_with_error!(&env, Error::OrderAlreadyPaid);
        }

        // Move the money: payer -> merchant owner, via the token's SAC interface.
        // The payer's authorization on this call also authorizes the nested transfer
        // (payer is the tx source / required auth party).
        let tkn = token::TokenClient::new(&env, &merchant.token);
        tkn.transfer(&payer, &merchant.owner, &amount);

        // Write an immutable receipt.
        let receipt_id: u64 = env
            .storage()
            .instance()
            .get(&DataKey::NextReceiptId)
            .unwrap_or(1u64);

        let receipt = Receipt {
            id: receipt_id,
            merchant_id,
            order_id: order_id.clone(),
            payer: payer.clone(),
            amount,
            timestamp: env.ledger().timestamp(),
        };
        env.storage().persistent().set(&DataKey::Receipt(receipt_id), &receipt);
        env.storage().persistent().set(&order_key, &true);
        env.storage().instance().set(&DataKey::NextReceiptId, &(receipt_id + 1));

        // Append to the merchant's receipt index.
        let mut ids: Vec<u64> = env
            .storage()
            .persistent()
            .get(&DataKey::MerchantReceipts(merchant_id))
            .unwrap_or_else(|| Vec::new(&env));
        ids.push_back(receipt_id);
        env.storage()
            .persistent()
            .set(&DataKey::MerchantReceipts(merchant_id), &ids);

        // Bump running total.
        let total: i128 = env
            .storage()
            .persistent()
            .get(&DataKey::MerchantTotal(merchant_id))
            .unwrap_or(0i128);
        env.storage()
            .persistent()
            .set(&DataKey::MerchantTotal(merchant_id), &(total + amount));

        // Real-time signal for the dashboard ("cạch" — money in).
        // topic = ("paid", merchant_id); data = (receipt_id, order_id, payer, amount)
        env.events().publish(
            (symbol_short!("paid"), merchant_id),
            (receipt_id, order_id, payer, amount),
        );

        receipt_id
    }

    /// Public: fetch a merchant (used by the customer pay page to show the store name).
    pub fn get_merchant(env: Env, merchant_id: u64) -> Merchant {
        env.storage()
            .persistent()
            .get(&DataKey::Merchant(merchant_id))
            .unwrap_or_else(|| panic_with_error!(&env, Error::MerchantNotFound))
    }

    /// Public: fetch a single receipt (public receipt lookup page).
    pub fn get_receipt(env: Env, receipt_id: u64) -> Receipt {
        env.storage()
            .persistent()
            .get(&DataKey::Receipt(receipt_id))
            .unwrap_or_else(|| panic_with_error!(&env, Error::ReceiptNotFound))
    }

    /// Merchant dashboard: list of this merchant's receipt ids (oldest -> newest).
    pub fn get_merchant_receipts(env: Env, merchant_id: u64) -> Vec<u64> {
        env.storage()
            .persistent()
            .get(&DataKey::MerchantReceipts(merchant_id))
            .unwrap_or_else(|| Vec::new(&env))
    }

    /// Merchant dashboard: precomputed running revenue total (token base units).
    pub fn get_merchant_total(env: Env, merchant_id: u64) -> i128 {
        env.storage()
            .persistent()
            .get(&DataKey::MerchantTotal(merchant_id))
            .unwrap_or(0i128)
    }

    /// Helper: has this order already been paid for this merchant?
    pub fn is_order_paid(env: Env, merchant_id: u64, order_id: String) -> bool {
        env.storage()
            .persistent()
            .has(&OrderKey { merchant_id, order_id })
    }

    /// Helper: how many merchants exist (next id - 1).
    pub fn merchant_count(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&DataKey::NextMerchantId)
            .unwrap_or(1u64)
            - 1
    }
}

mod test;
