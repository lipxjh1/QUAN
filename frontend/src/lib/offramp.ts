// MOCK off-ramp (SEP-24 style) — clearly labeled as a demo.
// Real integration needs a Testnet SEP-24 anchor that supports VND. None is
// reliably available for the hackathon, so we simulate the interactive flow and
// the quote. See BLOCKERS.md. The UI must make it obvious this is a mock.
import { CONFIG } from "../config";
import { stroopsToVnd } from "./format";

export interface OffRampQuote {
  tokenSymbol: string;
  amountStroops: string;
  grossVnd: number;
  feeVnd: number;
  netVnd: number;
  rate: number;
  reference: string;
  mock: true;
}

const FEE_RATE = 0.01; // 1% demo anchor fee

export function quoteOffRamp(amountStroops: bigint): OffRampQuote {
  const gross = stroopsToVnd(amountStroops);
  const fee = Math.round(gross * FEE_RATE);
  return {
    tokenSymbol: CONFIG.tokenSymbol,
    amountStroops: amountStroops.toString(),
    grossVnd: gross,
    feeVnd: fee,
    netVnd: gross - fee,
    rate: CONFIG.demoVndPerToken,
    reference: "QP-OFRP-" + Math.random().toString(36).slice(2, 8).toUpperCase(),
    mock: true,
  };
}

/** Simulate the anchor's interactive step + settlement delay. */
export async function submitOffRamp(_quote: OffRampQuote): Promise<{ ok: true; settledAt: string }> {
  await new Promise((r) => setTimeout(r, 1500));
  return { ok: true, settledAt: new Date().toLocaleString("vi-VN") };
}
