// Thin wrapper over @stellar/freighter-api 6.x.
// API (verified July 2026):
//   isConnected()      -> { isConnected } | boolean
//   requestAccess()    -> { address, error? }
//   getAddress()       -> { address, error? }
//   signTransaction(xdr, { networkPassphrase, address }) -> { signedTxXdr, error? }
import {
  isConnected,
  requestAccess,
  getAddress,
  signTransaction,
} from "@stellar/freighter-api";
import { CONFIG } from "../config";

export async function isFreighterInstalled(): Promise<boolean> {
  try {
    const c = (await isConnected()) as boolean | { isConnected: boolean };
    return typeof c === "boolean" ? c : !!c.isConnected;
  } catch {
    return false;
  }
}

/** Prompt the user to connect; returns their public key (G…). */
export async function connectWallet(): Promise<string> {
  if (!(await isFreighterInstalled())) {
    throw new Error("Chưa thấy ví Freighter. Cài extension tại freighter.app rồi thử lại.");
  }
  const res = (await requestAccess()) as { address?: string; error?: unknown };
  if (res.error) throw new Error(String(res.error));
  if (!res.address) throw new Error("Không lấy được địa chỉ ví.");
  return res.address;
}

/** Silently read the already-authorized address, or null. */
export async function readAddress(): Promise<string | null> {
  try {
    const res = (await getAddress()) as { address?: string; error?: unknown };
    if (res.error || !res.address) return null;
    return res.address;
  } catch {
    return null;
  }
}

/** Ask Freighter to sign a transaction XDR; returns the signed XDR. */
export async function signXdr(xdr: string, address: string): Promise<string> {
  const res = (await signTransaction(xdr, {
    networkPassphrase: CONFIG.networkPassphrase,
    address,
  })) as { signedTxXdr?: string; error?: unknown };
  if (res.error) throw new Error(String(res.error));
  if (!res.signedTxXdr) throw new Error("Ký giao dịch thất bại.");
  return res.signedTxXdr;
}
