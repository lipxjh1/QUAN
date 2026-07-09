import { CONFIG } from "../config";

// 10^decimals — token base units per whole token (7 dp for Stellar assets).
const SCALE = 10 ** CONFIG.tokenDecimals;

/** ₫ -> whole tokens (float). */
export const vndToTokens = (vnd: number): number => vnd / CONFIG.demoVndPerToken;

/** Round token amount to 2 decimals for display / QR consistency. */
export const roundTokens = (tokens: number): number => Math.round(tokens * 100) / 100;

/** ₫ -> token base units (stroops), rounded to the displayed 2-dp token amount. */
export const vndToStroops = (vnd: number): bigint => {
  const tokens = roundTokens(vndToTokens(vnd));
  return BigInt(Math.round(tokens * SCALE));
};

export const stroopsToTokens = (stroops: bigint | number | string): number =>
  Number(BigInt(stroops)) / SCALE;

export const stroopsToVnd = (stroops: bigint | number | string): number =>
  Math.round(stroopsToTokens(stroops) * CONFIG.demoVndPerToken);

/** "45.000 ₫" */
export const fmtVnd = (vnd: number): string =>
  `${Math.round(vnd).toLocaleString("vi-VN")} ₫`;

/** "1.85 USDC" */
export const fmtToken = (stroops: bigint | number | string): string => {
  const t = stroopsToTokens(stroops);
  return `${t.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${CONFIG.tokenSymbol}`;
};

/** "1.85" (no symbol) */
export const fmtTokenAmount = (tokens: number): string =>
  tokens.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** GABC…WXYZ */
export const shortAddr = (a: string, head = 4, tail = 4): string =>
  a && a.length > head + tail ? `${a.slice(0, head)}…${a.slice(-tail)}` : a;

export const fmtTime = (unixSeconds: number): string =>
  new Date(unixSeconds * 1000).toLocaleString("vi-VN");

/** short unique order id, e.g. "QP-lr4k2-8f3" */
export const makeOrderId = (): string =>
  `QP-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
