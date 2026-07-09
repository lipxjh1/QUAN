import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { Button, Card, Spinner, Badge, CopyButton } from "../components/ui";
import { CONFIG, isConfigured, explorerContract } from "../config";
import { fmtToken, fmtVnd, stroopsToVnd, shortAddr, fmtTime } from "../lib/format";
import { getReceipt, getMerchant, type Receipt, type Merchant } from "../lib/stellar";
import { downloadReceiptPdf, receiptUrl } from "../lib/receipt";

export default function ReceiptPage() {
  const { id } = useParams();
  const receiptId = id ? Number(id) : NaN;

  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [merchant, setMerchant] = useState<Merchant | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!isConfigured() || Number.isNaN(receiptId)) {
      setLoading(false);
      setErr("Biên lai không hợp lệ");
      return;
    }
    getReceipt(receiptId)
      .then(async (r) => {
        setReceipt(r);
        try {
          setMerchant(await getMerchant(r.merchantId));
        } catch {
          /* ignore merchant fetch */
        }
      })
      .catch(() => setErr(`Không tìm thấy biên lai #${receiptId}`))
      .finally(() => setLoading(false));
  }, [receiptId]);

  if (loading)
    return (
      <div className="grid place-items-center py-20 text-slate-400">
        <Spinner className="h-6 w-6" />
      </div>
    );

  if (err || !receipt)
    return (
      <Card className="mx-auto max-w-md p-6 text-center">
        <div className="text-4xl">🧾</div>
        <h1 className="mt-2 text-lg font-bold">{err ?? "Không tìm thấy biên lai"}</h1>
        <Link to="/" className="mt-4 inline-block text-sm font-semibold text-brand-700 underline">
          Về trang chủ
        </Link>
      </Card>
    );

  return (
    <div className="mx-auto max-w-md">
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between bg-slate-900 px-6 py-4 text-white">
          <div>
            <div className="text-xs opacity-70">Biên lai QuánPay</div>
            <div className="text-lg font-black">#{receipt.id}</div>
          </div>
          <Badge tone="green">on-chain · bất biến</Badge>
        </div>

        <div className="p-6">
          <div className="text-center">
            <div className="text-sm text-slate-500">{merchant?.name ?? `Quán #${receipt.merchantId}`}</div>
            <div className="mt-1 text-4xl font-black text-slate-900">{fmtToken(receipt.amount)}</div>
            <div className="text-sm text-slate-500">≈ {fmtVnd(stroopsToVnd(receipt.amount))}</div>
          </div>

          <div className="mt-5 space-y-2 rounded-xl bg-slate-50 p-4 text-sm ring-1 ring-slate-200">
            <Row k="Mã đơn" v={<span className="mono">{receipt.orderId}</span>} />
            <Row k="Người trả" v={<span className="mono">{shortAddr(receipt.payer, 6, 6)}</span>} />
            <Row k="Thời gian" v={fmtTime(receipt.timestamp)} />
            <Row k="Mạng" v={CONFIG.network} />
          </div>

          <div className="mt-5 flex flex-col items-center">
            <div className="rounded-xl bg-white p-2 ring-1 ring-slate-200">
              <QRCodeSVG value={receiptUrl(receipt.id)} size={132} includeMargin />
            </div>
            <div className="mt-1 text-xs text-slate-400">Quét để tra cứu biên lai này</div>
          </div>

          <div className="mt-5 flex gap-2">
            <Button className="flex-1" onClick={() => downloadReceiptPdf(receipt, merchant?.name ?? "")}>
              Tải PDF
            </Button>
            <a
              href={explorerContract(CONFIG.contractId)}
              target="_blank"
              rel="noreferrer"
              className="flex flex-1 items-center justify-center rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-200"
            >
              Explorer ↗
            </a>
          </div>
          <div className="mt-3 text-center">
            <CopyButton text={window.location.href} label="Sao chép link biên lai" />
          </div>
        </div>
      </Card>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-slate-500">{k}</span>
      <span className="text-slate-900">{v}</span>
    </div>
  );
}
