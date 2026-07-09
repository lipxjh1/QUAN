// Generate a printable PDF receipt with an on-chain lookup QR.
import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import type { Receipt } from "./stellar";
import { CONFIG, explorerContract } from "../config";
import { fmtToken, fmtVnd, stroopsToVnd, fmtTime, shortAddr } from "./format";

/** URL that opens the public receipt-lookup page for this receipt. */
export function receiptUrl(receiptId: number): string {
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#/r/${receiptId}`;
}

export async function downloadReceiptPdf(
  receipt: Receipt,
  merchantName: string
): Promise<void> {
  const doc = new jsPDF({ unit: "pt", format: [360, 560] });
  const g = 24;
  let y = 44;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("QuánPay", g, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(120);
  doc.text("Biên lai on-chain • bất biến", g, (y += 16));
  doc.setTextColor(20);

  doc.setDrawColor(220);
  doc.line(g, (y += 12), 336, y);

  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text(merchantName || `Merchant #${receipt.merchantId}`, g, (y += 26));
  doc.setFont("helvetica", "normal");

  const rows: Array<[string, string]> = [
    ["Số tiền", `${fmtToken(receipt.amount)}  (≈ ${fmtVnd(stroopsToVnd(receipt.amount))})`],
    ["Mã biên lai", `#${receipt.id}`],
    ["Mã đơn", receipt.orderId],
    ["Người trả", shortAddr(receipt.payer, 6, 6)],
    ["Thời gian", fmtTime(receipt.timestamp)],
    ["Token", `${CONFIG.tokenSymbol} (${shortAddr(CONFIG.tokenId, 4, 4)})`],
    ["Mạng", CONFIG.network],
  ];
  doc.setFontSize(10);
  for (const [k, v] of rows) {
    y += 20;
    doc.setTextColor(120);
    doc.text(k, g, y);
    doc.setTextColor(20);
    doc.text(String(v), 130, y, { maxWidth: 206 });
  }

  // QR that links to the on-chain lookup page.
  try {
    const dataUrl = await QRCode.toDataURL(receiptUrl(receipt.id), { margin: 1, width: 240 });
    doc.addImage(dataUrl, "PNG", 120, (y += 24), 120, 120);
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text("Quét để tra cứu biên lai on-chain", 118, y + 132);
  } catch {
    /* QR failed — skip image */
  }

  doc.setFontSize(7);
  doc.setTextColor(150);
  doc.text(explorerContract(CONFIG.contractId), g, 544, { maxWidth: 312 });

  doc.save(`QuanPay-bien-lai-${receipt.id}.pdf`);
}
