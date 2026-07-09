import { NavLink, Route, Routes, Navigate, Outlet, useOutletContext } from "react-router-dom";
import { Button, Badge, Toaster, cx } from "./components/ui";
import { useWallet } from "./hooks";
import { CONFIG, isConfigured } from "./config";
import { shortAddr } from "./lib/format";
import MerchantPage from "./pages/MerchantPage";
import PayPage from "./pages/PayPage";
import ReceiptPage from "./pages/ReceiptPage";

export type WalletCtx = ReturnType<typeof useWallet>;
export const useWalletCtx = () => useOutletContext<WalletCtx>();

function Layout() {
  const wallet = useWallet();
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    cx(
      "rounded-lg px-3 py-1.5 text-sm font-medium transition",
      isActive ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
    );

  return (
    <div className="mx-auto min-h-screen max-w-5xl px-4 pb-16">
      <header className="flex flex-wrap items-center justify-between gap-3 py-5">
        <NavLink to="/" className="flex items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-500 text-lg font-black text-white">Q</span>
          <div>
            <div className="text-lg font-black leading-none text-slate-900">QuánPay</div>
            <div className="text-[11px] text-slate-500">Quét QR • trả tiền số • biên lai on-chain</div>
          </div>
        </NavLink>

        <nav className="flex items-center gap-1">
          <NavLink to="/" className={linkClass} end>
            Chủ quán
          </NavLink>
          <NavLink to="/pay" className={linkClass}>
            Trả tiền (demo)
          </NavLink>
        </nav>

        <div className="flex items-center gap-2">
          <Badge tone={CONFIG.network === "testnet" ? "amber" : "green"}>{CONFIG.network}</Badge>
          {wallet.address ? (
            <span className="mono rounded-lg bg-slate-100 px-3 py-1.5 text-xs text-slate-700">
              {shortAddr(wallet.address, 6, 4)}
            </span>
          ) : (
            <Button variant="outline" onClick={() => wallet.connect()} disabled={wallet.connecting}>
              {wallet.connecting ? "Đang kết nối…" : "Kết nối ví"}
            </Button>
          )}
        </div>
      </header>

      {!isConfigured() && (
        <div className="mb-5 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800 ring-1 ring-rose-200">
          ⚠️ Chưa cấu hình <code className="mono">CONTRACT_ID</code>/<code className="mono">TOKEN_ID</code>. Chạy{" "}
          <code className="mono">bash scripts/deploy.sh</code> để deploy lên Testnet và sinh <code className="mono">frontend/.env</code>, rồi khởi động lại dev server.
        </div>
      )}

      <Outlet context={wallet} />
      <Toaster />

      <footer className="mt-14 border-t border-slate-200 pt-6 text-center text-xs text-slate-400">
        QuánPay · Stellar APAC Hackathon 2026 · Payments · phí gần 0 + biên lai on-chain bất biến
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<MerchantPage />} />
        <Route path="/pay" element={<PayPage />} />
        <Route path="/r/:id" element={<ReceiptPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
