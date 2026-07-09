#![cfg(test)]
//! Unit tests for QuánPay — the 5 required cases from Brief-QPAY.md §2.2.
//! Run with:  cargo test        (from repo root or contracts/quanpay)

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Events},
    token::{StellarAssetClient, TokenClient},
    Address, Env, String,
};

/// Deploy a fresh test token via the Stellar Asset Contract and return
/// (token_address, admin_client_for_minting, user_client_for_balances).
fn make_token<'a>(env: &Env, admin: &Address) -> (Address, StellarAssetClient<'a>, TokenClient<'a>) {
    let sac = env.register_stellar_asset_contract_v2(admin.clone());
    let addr = sac.address();
    (
        addr.clone(),
        StellarAssetClient::new(env, &addr),
        TokenClient::new(env, &addr),
    )
}

fn setup<'a>() -> (Env, QuanPayClient<'a>) {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register(QuanPay, ());
    let client = QuanPayClient::new(&env, &contract_id);
    (env, client)
}

// 1) register_merchant stores correctly and returns an id.
#[test]
fn test_register_merchant() {
    let (env, client) = setup();
    let owner = Address::generate(&env);
    let admin = Address::generate(&env);
    let (token_addr, _, _) = make_token(&env, &admin);

    let id = client.register_merchant(&owner, &String::from_str(&env, "Bún chị Hoa"), &token_addr);
    assert_eq!(id, 1);

    let m = client.get_merchant(&1);
    assert_eq!(m.id, 1);
    assert_eq!(m.owner, owner);
    assert_eq!(m.name, String::from_str(&env, "Bún chị Hoa"));
    assert_eq!(m.token, token_addr);

    // A second merchant gets the next id.
    let owner2 = Address::generate(&env);
    let id2 = client.register_merchant(&owner2, &String::from_str(&env, "Cà phê Bụi"), &token_addr);
    assert_eq!(id2, 2);
    assert_eq!(client.merchant_count(), 2);
}

// 2) A valid pay: token leaves payer -> owner, Receipt written, total bumped, event emitted.
#[test]
fn test_pay_success() {
    let (env, client) = setup();
    let owner = Address::generate(&env);
    let payer = Address::generate(&env);
    let admin = Address::generate(&env);
    let (token_addr, token_admin, token) = make_token(&env, &admin);
    token_admin.mint(&payer, &1_000i128); // fund the payer

    let mid = client.register_merchant(&owner, &String::from_str(&env, "Bún"), &token_addr);
    let order = String::from_str(&env, "order-0001");
    let rid = client.pay(&mid, &order, &150i128, &payer);

    assert_eq!(rid, 1);
    // Money moved.
    assert_eq!(token.balance(&owner), 150i128);
    assert_eq!(token.balance(&payer), 850i128);
    // Receipt written correctly.
    let r = client.get_receipt(&1);
    assert_eq!(r.merchant_id, mid);
    assert_eq!(r.amount, 150i128);
    assert_eq!(r.payer, payer);
    assert_eq!(r.order_id, order);
    // Total bumped.
    assert_eq!(client.get_merchant_total(&mid), 150i128);
    // Receipt indexed.
    assert_eq!(client.get_merchant_receipts(&mid).len(), 1);

    // The `pay` invocation emitted a `paid` event. `env.events().all()` returns only the
    // last invocation's events; filtering to our contract drops the token's own transfer
    // event, leaving exactly the `paid` event.
    let our_events = env
        .events()
        .all()
        .filter_by_contract(&client.address)
        .events()
        .len();
    assert!(our_events >= 1, "expected a `paid` event from the contract");
}

// 3) Re-using an order_id for the same merchant is rejected (anti double-charge).
#[test]
fn test_duplicate_order_rejected() {
    let (env, client) = setup();
    let owner = Address::generate(&env);
    let payer = Address::generate(&env);
    let admin = Address::generate(&env);
    let (token_addr, token_admin, _) = make_token(&env, &admin);
    token_admin.mint(&payer, &1_000i128);

    let mid = client.register_merchant(&owner, &String::from_str(&env, "Bún"), &token_addr);
    let order = String::from_str(&env, "dup-1");

    // First pay OK.
    client.pay(&mid, &order, &100i128, &payer);
    assert!(client.is_order_paid(&mid, &order));

    // Second pay with the SAME order_id must fail.
    let res = client.try_pay(&mid, &order, &100i128, &payer);
    assert!(res.is_err(), "duplicate order_id should be rejected");

    // Balance unchanged after the rejected second charge.
    assert_eq!(client.get_merchant_total(&mid), 100i128);
}

// 4) Paying a non-existent merchant panics.
#[test]
fn test_pay_nonexistent_merchant() {
    let (env, client) = setup();
    let payer = Address::generate(&env);
    let admin = Address::generate(&env);
    let (token_addr, token_admin, _) = make_token(&env, &admin);
    token_admin.mint(&payer, &1_000i128);
    let _ = token_addr;

    let res = client.try_pay(&999u64, &String::from_str(&env, "x"), &10i128, &payer);
    assert!(res.is_err(), "paying an unknown merchant should fail");
}

// 5) After multiple pays, receipts index and total are correct.
#[test]
fn test_multiple_pays_receipts_and_total() {
    let (env, client) = setup();
    let owner = Address::generate(&env);
    let payer = Address::generate(&env);
    let admin = Address::generate(&env);
    let (token_addr, token_admin, token) = make_token(&env, &admin);
    token_admin.mint(&payer, &1_000i128);

    let mid = client.register_merchant(&owner, &String::from_str(&env, "Bún"), &token_addr);
    client.pay(&mid, &String::from_str(&env, "o-1"), &100i128, &payer);
    client.pay(&mid, &String::from_str(&env, "o-2"), &50i128, &payer);
    client.pay(&mid, &String::from_str(&env, "o-3"), &25i128, &payer);

    let ids = client.get_merchant_receipts(&mid);
    assert_eq!(ids.len(), 3);
    assert_eq!(ids.get(0).unwrap(), 1);
    assert_eq!(ids.get(1).unwrap(), 2);
    assert_eq!(ids.get(2).unwrap(), 3);

    assert_eq!(client.get_merchant_total(&mid), 175i128);
    assert_eq!(token.balance(&owner), 175i128);
    assert_eq!(token.balance(&payer), 825i128);

    // Amounts are the individual receipt values, in order.
    assert_eq!(client.get_receipt(&1).amount, 100i128);
    assert_eq!(client.get_receipt(&2).amount, 50i128);
    assert_eq!(client.get_receipt(&3).amount, 25i128);
}
