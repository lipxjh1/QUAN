import { useEffect, useState, type ReactNode, type ButtonHTMLAttributes } from "react";

export const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(" ");

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx("rounded-2xl bg-white/90 shadow-sm ring-1 ring-slate-200 backdrop-blur", className)}>
      {children}
    </div>
  );
}

export function Button({
  children,
  variant = "primary",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "outline" | "danger" }) {
  const styles: Record<string, string> = {
    primary: "bg-brand-500 text-white hover:bg-brand-600 shadow-sm",
    ghost: "bg-transparent text-slate-600 hover:bg-slate-100",
    outline: "bg-white text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50",
    danger: "bg-rose-500 text-white hover:bg-rose-600",
  };
  return (
    <button
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed",
        styles[variant],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={cx("h-4 w-4 animate-spin", className)} viewBox="0 0 24 24" fill="none">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
    </svg>
  );
}

export function Badge({ children, tone = "slate" }: { children: ReactNode; tone?: "slate" | "green" | "amber" | "sky" }) {
  const tones: Record<string, string> = {
    slate: "bg-slate-100 text-slate-600",
    green: "bg-brand-100 text-brand-700",
    amber: "bg-amber-100 text-amber-700",
    sky: "bg-sky-100 text-sky-700",
  };
  return <span className={cx("rounded-full px-2.5 py-0.5 text-xs font-medium", tones[tone])}>{children}</span>;
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-xl bg-slate-50 px-4 py-3 ring-1 ring-slate-200">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-bold text-slate-900">{value}</div>
      {sub ? <div className="text-xs text-slate-500">{sub}</div> : null}
    </div>
  );
}

export function CopyButton({ text, label = "Sao chép" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1200);
        } catch {
          /* ignore */
        }
      }}
      className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100"
    >
      {done ? "✓ Đã chép" : label}
    </button>
  );
}

export function Banner({ tone = "amber", children }: { tone?: "amber" | "sky" | "rose"; children: ReactNode }) {
  const tones: Record<string, string> = {
    amber: "bg-amber-50 text-amber-800 ring-amber-200",
    sky: "bg-sky-50 text-sky-800 ring-sky-200",
    rose: "bg-rose-50 text-rose-800 ring-rose-200",
  };
  return <div className={cx("rounded-xl px-4 py-3 text-sm ring-1", tones[tone])}>{children}</div>;
}

// ---- Toasts -----------------------------------------------------------------
type Toast = { id: number; msg: string; tone: "success" | "error" | "info" };

export function toast(msg: string, tone: Toast["tone"] = "info") {
  window.dispatchEvent(new CustomEvent("qp-toast", { detail: { msg, tone } }));
}

export function Toaster() {
  const [items, setItems] = useState<Toast[]>([]);
  useEffect(() => {
    const onToast = (e: Event) => {
      const { msg, tone } = (e as CustomEvent).detail as { msg: string; tone: Toast["tone"] };
      const id = Date.now() + Math.random();
      setItems((s) => [...s, { id, msg, tone }]);
      setTimeout(() => setItems((s) => s.filter((t) => t.id !== id)), 4000);
    };
    window.addEventListener("qp-toast", onToast);
    return () => window.removeEventListener("qp-toast", onToast);
  }, []);
  const tones: Record<string, string> = {
    success: "bg-brand-600 text-white",
    error: "bg-rose-600 text-white",
    info: "bg-slate-800 text-white",
  };
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4">
      {items.map((t) => (
        <div key={t.id} className={cx("pointer-events-auto rounded-xl px-4 py-2.5 text-sm font-medium shadow-lg", tones[t.tone])}>
          {t.msg}
        </div>
      ))}
    </div>
  );
}
