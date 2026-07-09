// All on-chain interaction with the QuánPay contract.
// Reads  = local simulation (no fee, no signature).
// Writes = build -> prepare(simulate+auth+fees) -> Freighter sign -> send -> poll.
// Events = RPC getEvents on the `paid` topic (drives the real-time dashboard).
import {
  rpc,
  Contract,
  TransactionBuilder,
  Account,
  Address,
  Keypair,
  nativeToScVal,
  scValToNative,
  xdr,
  BASE_FEE,
} from "@stellar/stellar-sdk";
import { CONFIG } from "../config";
import { signXdr } from "./freighter";

export const server = new rpc.Server(CONFIG.rpcUrl, {
  allowHttp: CONFIG.rpcUrl.startsWith("http://"),
});

const contract = () => new Contract(CONFIG.contractId);

// ---- ScVal encoders ---------------------------------------------------------
const u64 = (n: number | bigint) => nativeToScVal(BigInt(n), { type: "u64" });
const i128 = (n: bigint) => nativeToScVal(n, { type: "i128" });
const str = (s: string) => nativeToScVal(s, { type: "string" });
const addr = (a: string) => new Address(a).toScVal();

// ---- Types (JS-friendly) ----------------------------------------------------
export interface Merchant {
  id: number;
  owner: string;
  name: string;
  token: string;
  createdAt: number;
}
export interface Receipt {
  id: number;
  merchantId: number;
  orderId: string;
  payer: string;
  amount: string; // token base units (stroops), as string to be safe
  timestamp: number;
}
export interface PaidEvent {
  merchantId: number;
  receiptId: number;
  orderId: string;
  payer: string;
  amount: string;
  ledger: number;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---- Reads (simulation) -----------------------------------------------------
async function simulate(method: string, args: xdr.ScVal[]): Promise<unknown> {
  if (!CONFIG.contractId) throw new Error("CONTRACT_ID chưa cấu hình (chạy scripts/deploy.sh).");
  // Any valid, well-formed account works as the source for a read-only simulation;
  // it does not need to exist on-chain.
  const source = new Account(Keypair.random().publicKey(), "0");
  const tx = new TransactionBuilder(source, {
    fee: BASE_FEE,
    networkPassphrase: CONFIG.networkPassphrase,
  })
    .addOperation(contract().call(method, ...args))
    .setTimeout(30)
    .build();

  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  const retval = sim.result?.retval;
  if (!retval) throw new Error(`Không có kết quả từ ${method}`);
  return scValToNative(retval);
}

export async function getMerchant(id: number): Promise<Merchant> {
  const m = (await simulate("get_merchant", [u64(id)])) as Record<string, unknown>;
  return {
    id: Number(m.id),
    owner: String(m.owner),
    name: String(m.name),
    token: String(m.token),
    createdAt: Number(m.created_at),
  };
}

export async function getReceipt(id: number): Promise<Receipt> {
  const r = (await simulate("get_receipt", [u64(id)])) as Record<string, unknown>;
  return {
    id: Number(r.id),
    merchantId: Number(r.merchant_id),
    orderId: String(r.order_id),
    payer: String(r.payer),
    amount: (r.amount as bigint).toString(),
    timestamp: Number(r.timestamp),
  };
}

export async function getMerchantReceiptIds(id: number): Promise<number[]> {
  const ids = (await simulate("get_merchant_receipts", [u64(id)])) as Array<number | bigint>;
  return ids.map((x) => Number(x));
}

export async function getMerchantTotal(id: number): Promise<string> {
  const t = (await simulate("get_merchant_total", [u64(id)])) as bigint;
  return t.toString();
}

/** Fetch multiple receipts (newest first). */
export async function getReceipts(ids: number[]): Promise<Receipt[]> {
  const out = await Promise.all(ids.map((id) => getReceipt(id)));
  return out.sort((a, b) => b.id - a.id);
}

// ---- Writes (Freighter-signed) ---------------------------------------------
async function submit(
  method: string,
  args: xdr.ScVal[],
  signerAddress: string
): Promise<{ hash: string; returnValue: unknown }> {
  if (!CONFIG.contractId) throw new Error("CONTRACT_ID chưa cấu hình (chạy scripts/deploy.sh).");
  const account = await server.getAccount(signerAddress);
  const built = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: CONFIG.networkPassphrase,
  })
    .addOperation(contract().call(method, ...args))
    .setTimeout(120)
    .build();

  // Simulate + attach Soroban auth + resource fees.
  const prepared = await server.prepareTransaction(built);
  const signedXdr = await signXdr(prepared.toXDR(), signerAddress);
  const signedTx = TransactionBuilder.fromXDR(signedXdr, CONFIG.networkPassphrase);

  const sent = await server.sendTransaction(signedTx);
  if (sent.status === "ERROR") {
    throw new Error("Gửi giao dịch thất bại: " + JSON.stringify(sent.errorResult ?? sent));
  }

  let got = await server.getTransaction(sent.hash);
  const started = Date.now();
  while (got.status === rpc.Api.GetTransactionStatus.NOT_FOUND) {
    if (Date.now() - started > 35000) throw new Error("Hết thời gian chờ xác nhận giao dịch.");
    await sleep(1500);
    got = await server.getTransaction(sent.hash);
  }
  if (got.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
    throw new Error("Giao dịch thất bại trên mạng (" + got.status + ").");
  }
  const returnValue = got.returnValue ? scValToNative(got.returnValue) : null;
  return { hash: sent.hash, returnValue };
}

export async function registerMerchant(
  owner: string,
  name: string,
  tokenId: string
): Promise<number> {
  const { returnValue } = await submit(
    "register_merchant",
    [addr(owner), str(name), addr(tokenId)],
    owner
  );
  return Number(returnValue);
}

export async function pay(p: {
  merchantId: number;
  orderId: string;
  amount: bigint;
  payer: string;
}): Promise<{ hash: string; receiptId: number }> {
  const { hash, returnValue } = await submit(
    "pay",
    [u64(p.merchantId), str(p.orderId), i128(p.amount), addr(p.payer)],
    p.payer
  );
  return { hash, receiptId: Number(returnValue) };
}

// ---- Events (real-time dashboard) ------------------------------------------
export async function getLatestLedger(): Promise<number> {
  return (await server.getLatestLedger()).sequence;
}

/**
 * Poll `paid` events for a merchant. Returns events plus the ledger to resume from.
 * Wrapped by callers in try/catch — if the RPC event window has rolled past, the
 * dashboard still refreshes from get_merchant_receipts.
 */
export async function getPaidEvents(
  merchantId: number,
  startLedger?: number
): Promise<{ events: PaidEvent[]; nextLedger: number }> {
  const latest = await getLatestLedger();
  const start = startLedger && startLedger > 0 ? startLedger : Math.max(latest - 8000, 1);

  const topicSym = nativeToScVal("paid", { type: "symbol" }).toXDR("base64");
  const topicMid = u64(merchantId).toXDR("base64");

  const res = await server.getEvents({
    startLedger: start,
    filters: [
      {
        type: "contract",
        contractIds: [CONFIG.contractId],
        topics: [[topicSym, topicMid]],
      },
    ],
    limit: 100,
  });

  const events: PaidEvent[] = (res.events ?? []).map((e) => {
    const rawVal = (e as unknown as { value: xdr.ScVal | string }).value;
    const val = typeof rawVal === "string" ? xdr.ScVal.fromXDR(rawVal, "base64") : rawVal;
    const data = scValToNative(val) as [number | bigint, string, string, bigint];
    return {
      merchantId,
      receiptId: Number(data[0]),
      orderId: String(data[1]),
      payer: String(data[2]),
      amount: data[3].toString(),
      ledger: Number((e as unknown as { ledger: number }).ledger),
    };
  });

  return { events, nextLedger: (res.latestLedger ?? latest) + 1 };
}
