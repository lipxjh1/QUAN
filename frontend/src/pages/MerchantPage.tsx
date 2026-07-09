import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { useWalletCtx } from "../App";
import { Button, Card, Stat, Spinner, Badge, Banner, CopyButton, toast } from "../components/ui";
import { CONFIG, isConfigured, explorerContract, friendbotUrl } from "../config";
import {
  fmtVnd,
  fmtToken,
  fmtTokenAmount,
  stroopsToVnd,
  vndToStroops,
  vndToTokens,
  roundTokens,
  shortAddr,
  fmtTime,
  makeOrderId,
} from "../lib/format";
import {
  registerMerchant,
  getMerchant,
  getMerchantReceiptIds,
  getMerchantTotal,
  getReceipts,
  type Merchant,
  type Receipt,
} from "../lib/stellar";
import { chaChing } from "../lib/sound";
import { downloadReceiptPdf } from "../lib/receipt";
import { quoteOffRamp, submitOffRamp, type OffRampQuote } from "../lib/offramp";

const storeKey = () => `qp_merchant_${CONFIG.contractId}`;

export default function MerchantPage() {
  const { address, connect, connecting } = useWalletCtx();
  const [merchantId, setMerchantId] = useState<number | null>(() => {
    const v = localStorage.getItem(storeKey());
    return v ? Number(v) : null;
  });
  const [merchant, setMerchant] = useState<Merchant | null>(null);
  const [tab, setTab] = useState<"pos" | "dashboard">("pos");

  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [total, setTotal] = useState<string>("0");
  const [loading, setLoading] = useState(false);
  const prevCount = useRef<number>(0);

  const rememberMerchant = useCallback((id: number) => {
    localStorage.setItem(storeKey(), String(id));
    setMerchantId(id);
  }, []);

  const forgetMerchant = () => {
    localStorage.removeItem(storeKey());
    setMerchantId(null);
    setMerchant(null);
    setReceipts([]);
    setTotal("0");
    prevCount.current = 0;
  };

  useEffect(() => {
    if (merchantId == null || !isConfigured()) return;
    getMerchant(merchantId).then(setMerchant).catch(() => {
      toast(`Không tìm thấy quán #${merchantId} trên contract này`, "error");
    });
  }, [merchantId]);

  const reload = useCallback(
    async (silent = true) => {
      if (merchantId == null || !isConfigured()) return;
      if (!silent) setLoading(true);
      try {
        const [ids, t] = await Promise.all([
          getMerchantReceiptIds(merchantId),
          getMerchantTotal(merchantId),
        ]);
        const list = await getReceipts(ids);
        setReceipts(list);
        setTotal(t);
        if (list.length > prevCount.current && prevCount.current !== 0) {
          chaChing();
          toast("💰 Cạch! Có tiền về", "success");
        }
        prevCount.current = list.length;
      } catch (e) {
        if (!silent) toast(e instanceof Error ? e.message : "Lỗi tải dữ liệu", "error");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [merchantId]
  );

  useEffect(() => {
    if (merchantId == null) return;
    prevCount.current = 0;
    reload(false);
    const iv = setInterval(() => reload(true), 5000);
    return () => clearInterval(iv);
  }, [merchantId, reload]);

  if (!merchantId) {
    return (
      <StoreSetup
        address={address}
        connecting={connecting}
        connect={connect}
        onCreated={rememberMerchant}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black text-slate-900">{merchant?.name ?? `Quán #${merchantId}`}</h1>
            <Badge tone="green">#{merchantId}</Badge>
          </div>
          <div className="text-sm text-slate-500">
            Tiền về ví: <span className="mono">{shortAddr(merchant?.owner ?? "", 6, 6)}</span>
          </div>
        </div>
        <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
          <TabBtn active={tab === "pos"} onClick={() => setTab("pos")}>
            Bàn thu tiền
          </TabBtn>
          <TabBtn active={tab === "dashboard"} onClick={() => setTab("dashboard")}>
            Doanh thu
          </TabBtn>
        </div>
      </div>

      {tab === "pos" ? (
        <POS merchantId={merchantId} receipts={receipts} />
      ) : (
        <Dashboard
          merchant={merchant}
          merchantId={merchantId}
          receipts={receipts}
          total={total}
          loading={loading}
          onReload={() => reload(false)}
          onForget={forgetMerchant}
        />
      )}
    </div>
  );
}

function TabBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={
        "rounded-lg px-4 py-1.5 text-sm font-semibold transition " +
        (active ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800")
      }
    >
      {children}
    </button>
  );
}

function StoreSetup({
  address,
  connect,
  connecting,
  onCreated,
}: {
  address: string | null;
  connect: () => Promise<string>;
  connecting: boolean;
  onCreated: (id: number) => void;
}) {
  const [name, setName] = useState("Bún chị Hoa");
  const [busy, setBusy] = useState(false);
  const [existingId, setExistingId] = useState("");

  const register = async () => {
    let owner = address;
    if (!owner) {
      try {
        owner = await connect();
      } catch {
        return;
      }
    }
    if (!name.trim()) return toast("Nhập tên quán", "error");
    setBusy(true);
    try {
      const id = await registerMerchant(owner, name.trim(), CONFIG.tokenId);
      toast(`Đã tạo quán #${id} 🎉`, "success");
      onCreated(id);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Tạo quán thất bại", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <Card className="p-6">
        <h1 className="text-xl font-black text-slate-900">Mở quán trên QuánPay</h1>
        <p className="mt-1 text-sm text-slate-500">
          Kết nối ví Freighter (ví này là nơi tiền về), đặt tên quán, rồi tạo. Chỉ mất vài giây.
        </p>

        <label className="mt-5 block text-sm font-medium text-slate-700">Tên quán</label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-brand-500"
          placeholder="VD: Bún chị Hoa"
        />

        <div className="mt-3 text-xs text-slate-500">
          Token nhận:{" "}
          <span className="mono">{CONFIG.tokenSymbol}</span>{" "}
          <span className="mono">({shortAddr(CONFIG.tokenId, 4, 4)})</span>
        </div>

        <Button className="mt-5 w-full" onClick={register} disabled={busy || connecting}>
          {busy ? <Spinner /> : null}
          {address ? "Tạo quán" : connecting ? "Đang kết nối…" : "Kết nối ví & tạo quán"}
        </Button>
      </Card>

      <div className="space-y-4">
        <Card className="p-6">
          <h2 className="font-bold text-slate-800">Đã có quán?</h2>
          <p className="mt-1 text-sm text-slate-500">Nhập lại mã quán (merchant_id) để mở bảng thu tiền trên máy này.</p>
          <div className="mt-3 flex gap-2">
            <input
              value={existingId}
              onChange={(e) => setExistingId(e.target.value.replace(/\D/g, ""))}
              className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-brand-500"
              placeholder="VD: 1"
            />
            <Button variant="outline" onClick={() => existingId && onCreated(Number(existingId))}>
              Mở
            </Button>
          </div>
        </Card>

        {address && (
          <Banner tone="sky">
            Ví mới chưa có XLM để trả phí?{" "}
            <a className="font-semibold underline" href={friendbotUrl(address)} target="_blank" rel="noreferrer">
              Nạp test XLM qua Friendbot
            </a>
            .
          </Banner>
        )}
      </div>
    </div>
  );
}

function POS({ merchantId, receipts }: { merchantId: number; receipts: Receipt[] }) {
  const [vnd, setVnd] = useState(45000);
  const [order, setOrder] = useState<{ orderId: string; amountStroops: bigint } | null>(null);

  const tokens = roundTokens(vndToTokens(vnd));
  const payUrl = useMemo(() => {
    if (!order) return "";
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}#/pay?m=${merchantId}&o=${encodeURIComponent(order.orderId)}&amt=${order.amountStroops.toString()}`;
  }, [order, merchantId]);

  const staticUrl = useMemo(() => {
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}#/pay?m=${merchantId}`;
  }, [merchantId]);

  const paidReceipt = order ? receipts.find((r) => r.orderId === order.orderId) : undefined;
  useEffect(() => {
    if (paidReceipt) toast("Khách đã trả đơn này ✅", "success");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paidReceipt?.id]);

  const genQr = () => {
    if (vnd <= 0) return toast("Nhập số tiền > 0", "error");
    setOrder({ orderId: makeOrderId(), amountStroops: vndToStroops(vnd) });
  };

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <Card className="p-6">
        <h2 className="font-bold text-slate-800">Nhập số tiền cần thu</h2>
        <div className="mt-3 flex items-end gap-2">
          <div className="flex-1">
            <label className="text-xs font-medium text-slate-500">Số tiền (₫)</label>
            <input
              type="number"
              value={vnd}
              min={0}
              step={1000}
              onChange={(e) => setVnd(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 text-2xl font-bold outline-none focus:border-brand-500"
            />
          </div>
        </div>
        <div className="mt-2 text-sm text-slate-600">
          ≈ <span className="font-bold text-brand-700">{fmtTokenAmount(tokens)} {CONFIG.tokenSymbol}</span>{" "}
          <span className="text-slate-400">· tỷ giá demo 1 {CONFIG.tokenSymbol} = {CONFIG.demoVndPerToken.toLocaleString("vi-VN")}₫</span>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {[20000, 45000, 100000].map((v) => (
            <button
              key={v}
              onClick={() => setVnd(v)}
              className="rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-200"
            >
              {fmtVnd(v)}
            </button>
          ))}
        </div>

        <Button className="mt-5 w-full" onClick={genQr}>
          Sinh mã QR thu tiền
        </Button>
      </Card>

      <Card className="flex flex-col items-center justify-center p-6">
        {!order ? (
          <div className="text-center text-slate-400">
            <div className="mx-auto mb-3 h-40 w-40 rounded-2xl border-2 border-dashed border-slate-200" />
            Mã QR sẽ hiện ở đây
          </div>
        ) : paidReceipt ? (
          <div className="animate-cha-ching text-center">
            <div className="text-5xl">✅</div>
            <div className="mt-2 text-lg font-bold text-slate-900">Đã nhận {fmtToken(paidReceipt.amount)}</div>
            <div className="text-sm text-slate-500">≈ {fmtVnd(stroopsToVnd(paidReceipt.amount))}</div>
            <Link to={`/r/${paidReceipt.id}`} className="mt-3 inline-block text-sm font-semibold text-brand-700 underline">
              Xem biên lai #{paidReceipt.id}
            </Link>
            <div>
              <Button variant="outline" className="mt-4" onClick={() => setOrder(null)}>
                Thu đơn mới
              </Button>
            </div>
          </div>
        ) : (
          <div className="text-center">
            <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
              <QRCodeSVG value={payUrl} size={220} includeMargin />
            </div>
            <div className="mt-3 text-2xl font-black text-slate-900">{fmtVnd(vnd)}</div>
            <div className="text-sm text-slate-500">{fmtTokenAmount(tokens)} {CONFIG.tokenSymbol}</div>
            <div className="mt-2 flex items-center justify-center gap-2 text-xs text-slate-400">
              <Spinner className="text-slate-400" /> Chờ khách quét & trả…
            </div>
            <div className="mt-2">
              <CopyButton text={payUrl} label="Sao chép link trả tiền" />
            </div>
            <div className="mono mt-1 text-[11px] text-slate-400">đơn: {order.orderId}</div>
          </div>
        )}
      </Card>

      <Card className="p-6 md:col-span-2">
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-slate-800">QR tĩnh để bàn</h3>
              <Badge tone="sky">tuỳ chọn</Badge>
            </div>
            <p className="mt-1 max-w-md text-sm text-slate-500">
              Dán một lần ở quầy — khách quét rồi <b>tự nhập số tiền</b>, không cần chủ quán thao tác mỗi đơn.
            </p>
            <div className="mt-2">
              <CopyButton text={staticUrl} label="Sao chép link QR tĩnh" />
            </div>
          </div>
          <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
            <QRCodeSVG value={staticUrl} size={132} includeMargin />
          </div>
        </div>
      </Card>
    </div>
  );
}

function Dashboard({
  merchant,
  merchantId,
  receipts,
  total,
  loading,
  onReload,
  onForget,
}: {
  merchant: Merchant | null;
  merchantId: number;
  receipts: Receipt[];
  total: string;
  loading: boolean;
  onReload: () => void;
  onForget: () => void;
}) {
  const [offramp, setOfframp] = useState(false);

  const today = new Date().toDateString();
  const todays = receipts.filter((r) => new Date(r.timestamp * 1000).toDateString() === today);
  const todayVnd = todays.reduce((s, r) => s + stroopsToVnd(r.amount), 0);

  const chartData = useMemo(() => {
    const byDay = new Map<string, number>();
    for (const r of receipts) {
      const d = new Date(r.timestamp * 1000);
      const key = `${d.getDate()}/${d.getMonth() + 1}`;
      byDay.set(key, (byDay.get(key) ?? 0) + stroopsToVnd(r.amount));
    }
    return Array.from(byDay.entries())
      .map(([day, vnd]) => ({ day, vnd }))
      .slice(-14);
  }, [receipts]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Doanh thu hôm nay" value={fmtVnd(todayVnd)} sub={`${todays.length} đơn`} />
        <Stat label="Tổng doanh thu" value={fmtToken(total)} sub={`≈ ${fmtVnd(stroopsToVnd(total))}`} />
        <Stat label="Tổng số đơn" value={receipts.length} />
        <div className="rounded-xl bg-slate-50 px-4 py-3 ring-1 ring-slate-200">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Rút ra tiền Việt</div>
          <Button className="mt-2 w-full" variant="outline" onClick={() => setOfframp(true)}>
            Đổi ra VND
          </Button>
        </div>
      </div>

      <Card className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-bold text-slate-800">Doanh thu theo ngày (₫)</h3>
          <button onClick={onReload} className="text-sm text-slate-500 hover:text-slate-800">
            {loading ? "Đang tải…" : "↻ Làm mới"}
          </button>
        </div>
        {chartData.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400">Chưa có dữ liệu</div>
        ) : (
          <div style={{ width: "100%", height: 220 }}>
            <ResponsiveContainer>
              <BarChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef2f7" />
                <XAxis dataKey="day" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 11, fill: "#94a3b8" }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
                />
                <Tooltip formatter={(v) => fmtVnd(Number(v))} />
                <Bar dataKey="vnd" fill="#16a34a" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      <Card className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-bold text-slate-800">Biên lai on-chain</h3>
          <Badge tone="green">bất biến</Badge>
        </div>
        {receipts.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400">
            Chưa có biên lai. Sang tab “Bàn thu tiền” để tạo QR và nhận thanh toán.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {receipts.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <div className="font-semibold text-slate-900">
                    {fmtToken(r.amount)} <span className="text-slate-400">· ≈ {fmtVnd(stroopsToVnd(r.amount))}</span>
                  </div>
                  <div className="text-xs text-slate-500">
                    <span className="mono">#{r.id}</span> · đơn <span className="mono">{r.orderId}</span> · từ{" "}
                    <span className="mono">{shortAddr(r.payer)}</span> · {fmtTime(r.timestamp)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Link to={`/r/${r.id}`} className="rounded-lg px-2 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-50">
                    Xem
                  </Link>
                  <button
                    onClick={() => merchant && downloadReceiptPdf(r, merchant.name)}
                    className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100"
                  >
                    PDF
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="flex items-center justify-between text-xs text-slate-400">
        <a href={explorerContract(CONFIG.contractId)} target="_blank" rel="noreferrer" className="underline">
          Xem contract trên Stellar Expert
        </a>
        <button onClick={onForget} className="hover:text-rose-500">
          Đổi quán khác trên máy này
        </button>
      </div>

      {offramp && (
        <OffRampModal
          totalStroops={BigInt(total || "0")}
          merchantName={merchant?.name ?? `Quán #${merchantId}`}
          onClose={() => setOfframp(false)}
        />
      )}
    </div>
  );
}

function OffRampModal({
  totalStroops,
  merchantName,
  onClose,
}: {
  totalStroops: bigint;
  merchantName: string;
  onClose: () => void;
}) {
  const [quote] = useState<OffRampQuote>(() => quoteOffRamp(totalStroops));
  const [state, setState] = useState<"quote" | "processing" | "done">("quote");
  const [settledAt, setSettledAt] = useState("");

  const submit = async () => {
    setState("processing");
    const res = await submitOffRamp(quote);
    setSettledAt(res.settledAt);
    setState("done");
  };

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-slate-900/40 px-4" onClick={onClose}>
      <Card className="w-full max-w-md p-6">
        <div onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-black text-slate-900">Đổi ra VND</h3>
            <Badge tone="amber">MOCK · SEP-24</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Off-ramp mô phỏng luồng anchor SEP-24 (chưa có anchor VND testnet công khai — xem BLOCKERS.md).
          </p>

          {state === "done" ? (
            <div className="mt-5 text-center">
              <div className="text-5xl">🏦</div>
              <div className="mt-2 font-bold text-slate-900">Đã gửi lệnh rút {fmtVnd(quote.netVnd)}</div>
              <div className="text-sm text-slate-500">Tham chiếu {quote.reference} · {settledAt}</div>
              <Button className="mt-5 w-full" onClick={onClose}>
                Xong
              </Button>
            </div>
          ) : (
            <>
              <div className="mt-4 space-y-2 rounded-xl bg-slate-50 p-4 text-sm ring-1 ring-slate-200">
                <Row k={`Số dư (${quote.tokenSymbol})`} v={fmtToken(quote.amountStroops)} />
                <Row k="Quy đổi (₫)" v={fmtVnd(quote.grossVnd)} />
                <Row k="Phí anchor (1%)" v={`- ${fmtVnd(quote.feeVnd)}`} />
                <div className="border-t border-slate-200 pt-2">
                  <Row k="Nhận về" v={<span className="font-bold text-brand-700">{fmtVnd(quote.netVnd)}</span>} />
                </div>
              </div>
              <div className="mt-2 text-xs text-slate-400">Người nhận: {merchantName}</div>
              <div className="mt-5 flex gap-2">
                <Button variant="outline" className="flex-1" onClick={onClose}>
                  Huỷ
                </Button>
                <Button className="flex-1" onClick={submit} disabled={state === "processing"}>
                  {state === "processing" ? <Spinner /> : null}
                  {state === "processing" ? "Đang xử lý…" : "Xác nhận rút"}
                </Button>
              </div>
            </>
          )}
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
