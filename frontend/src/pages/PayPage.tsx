import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useWalletCtx } from "../App";
import { Button, Card, Spinner, Banner, CopyButton, Badge, toast } from "../components/ui";
import { CONFIG, isConfigured, explorerTx, friendbotUrl } from "../config";
import {
  fmtToken,
  fmtVnd,
  fmtTokenAmount,
  stroopsToVnd,
  vndToStroops,
  vndToTokens,
  roundTokens,
  shortAddr,
  makeOrderId,
} from "../lib/format";
import { getMerchant, pay, type Merchant } from "../lib/stellar";
import { chaChing } from "../lib/sound";

export default function PayPage() {
  const [params] = useSearchParams();
  const { address, connect, connecting } = useWalletCtx();

  const merchantId = params.get("m") ? Number(params.get("m")) : null;
  const paramOrder = params.get("o") ?? "";
  const paramAmt = params.get("amt") ?? "";

  // A "static" table QR carries only the merchant — the customer types the amount.
  const isStatic = !paramAmt || !paramOrder;
  const [customVnd, setCustomVnd] = useState(20000);
  const [staticOrder] = useState(() => makeOrderId());

  const amount = useMemo(() => {
    if (isStatic) return vndToStroops(customVnd);
    try {
      return BigInt(paramAmt);
    } catch {
      return 0n;
    }
  }, [isStatic, customVnd, paramAmt]);
  const orderId = isStatic ? staticOrder : paramOrder;

  const [merchant, setMerchant] = useState<Merchant | null>(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [result, setResult] = useState<{ hash: string; receiptId: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const valid = merchantId != null && !!orderId;

  useEffect(() => {
    if (merchantId == null || !isConfigured()) {
      setLoading(false);
      return;
    }
    getMerchant(merchantId)
      .then(setMerchant)
      .catch(() => setErr(`Không tìm thấy quán #${merchantId}`))
      .finally(() => setLoading(false));
  }, [merchantId]);

  const doPay = async () => {
    if (amount <= 0n) return toast("Nhập số tiền > 0", "error");
    let payer = address;
    if (!payer) {
      try {
        payer = await connect();
      } catch {
        return;
      }
    }
    setPaying(true);
    setErr(null);
    try {
      const res = await pay({ merchantId: merchantId!, orderId, amount, payer });
      setResult(res);
      chaChing();
      toast("Trả tiền thành công 🎉", "success");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Thanh toán thất bại";
      setErr(/order|paid|#2/i.test(msg) ? "Đơn này có thể đã được thanh toán rồi." : msg);
      toast("Thanh toán thất bại", "error");
    } finally {
      setPaying(false);
    }
  };

  if (!isConfigured())
    return <Banner tone="rose">Chưa cấu hình contract. Chạy scripts/deploy.sh.</Banner>;

  if (!valid)
    return (
      <Card className="mx-auto max-w-md p-6 text-center">
        <div className="text-4xl">🤔</div>
        <h1 className="mt-2 text-lg font-bold">Link trả tiền không hợp lệ</h1>
        <p className="mt-1 text-sm text-slate-500">
          Trang này mở từ mã QR của quán (ít nhất cần tham số <span className="mono">m</span>). Nhờ chủ quán tạo QR ở tab “Bàn thu tiền”.
        </p>
        <Link to="/" className="mt-4 inline-block text-sm font-semibold text-brand-700 underline">
          Về trang chủ quán
        </Link>
      </Card>
    );

  const tokens = roundTokens(vndToTokens(customVnd));

  return (
    <div className="mx-auto max-w-md">
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-brand-500 to-brand-700 px-6 py-6 text-white">
          <div className="flex items-center justify-between">
            <div className="text-sm opacity-90">Bạn đang trả cho</div>
            {isStatic && <Badge tone="sky">QR tĩnh</Badge>}
          </div>
          <div className="text-2xl font-black">{loading ? "…" : merchant?.name ?? `Quán #${merchantId}`}</div>
        </div>

        <div className="p-6">
          {result ? (
            <div className="text-center">
              <div className="animate-cha-ching text-6xl">🎉</div>
              <div className="mt-2 text-xl font-black text-slate-900">Đã trả {fmtToken(amount)}</div>
              <div className="text-sm text-slate-500">
                cho {merchant?.name} · ≈ {fmtVnd(stroopsToVnd(amount))}
              </div>
              <div className="mt-5 space-y-2">
                <Link
                  to={`/r/${result.receiptId}`}
                  className="block rounded-xl bg-brand-50 px-4 py-3 text-sm font-semibold text-brand-700 hover:bg-brand-100"
                >
                  📜 Xem biên lai #{result.receiptId} (on-chain)
                </Link>
                <a
                  href={explorerTx(result.hash)}
                  target="_blank"
                  rel="noreferrer"
                  className="block rounded-xl bg-slate-50 px-4 py-3 text-sm font-medium text-slate-600 hover:bg-slate-100"
                >
                  Xem giao dịch trên Stellar Expert ↗
                </a>
              </div>
            </div>
          ) : (
            <>
              {isStatic ? (
                <div>
                  <label className="text-xs font-medium text-slate-500">Nhập số tiền (₫)</label>
                  <input
                    type="number"
                    value={customVnd}
                    min={0}
                    step={1000}
                    onChange={(e) => setCustomVnd(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 text-center text-3xl font-black outline-none focus:border-brand-500"
                  />
                  <div className="mt-1 text-center text-sm text-slate-500">
                    ≈ {fmtTokenAmount(tokens)} {CONFIG.tokenSymbol}
                  </div>
                </div>
              ) : (
                <div className="text-center">
                  <div className="text-sm text-slate-500">Số tiền</div>
                  <div className="text-4xl font-black text-slate-900">{fmtToken(amount)}</div>
                  <div className="text-sm text-slate-500">≈ {fmtVnd(stroopsToVnd(amount))}</div>
                </div>
              )}

              <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-500 ring-1 ring-slate-200">
                <div className="flex justify-between">
                  <span>Mã đơn</span>
                  <span className="mono">{orderId}</span>
                </div>
                <div className="mt-1 flex justify-between">
                  <span>Token</span>
                  <span className="mono">
                    {CONFIG.tokenSymbol} ({shortAddr(CONFIG.tokenId, 4, 4)})
                  </span>
                </div>
                {address && (
                  <div className="mt-1 flex justify-between">
                    <span>Ví của bạn</span>
                    <span className="mono">{shortAddr(address, 6, 4)}</span>
                  </div>
                )}
              </div>

              {err && (
                <div className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700 ring-1 ring-rose-200">{err}</div>
              )}

              <Button className="mt-5 w-full py-3 text-base" onClick={doPay} disabled={paying || connecting}>
                {paying ? <Spinner /> : null}
                {paying ? "Đang xử lý…" : address ? `Trả ${fmtToken(amount)}` : "Kết nối ví & trả"}
              </Button>

              {address && (
                <div className="mt-3 text-center text-xs text-slate-400">
                  Chưa đủ XLM trả phí?{" "}
                  <a className="underline" href={friendbotUrl(address)} target="_blank" rel="noreferrer">
                    Nạp test XLM
                  </a>
                  <span className="mx-1">·</span>
                  <CopyButton text={window.location.href} label="Sao chép link" />
                </div>
              )}
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
