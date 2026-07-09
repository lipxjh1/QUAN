import { useCallback, useEffect, useState } from "react";
import { connectWallet, readAddress } from "./lib/freighter";
import { toast } from "./components/ui";

/** Wallet connection state shared by pages. */
export function useWallet() {
  const [address, setAddress] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  useEffect(() => {
    readAddress().then(setAddress).catch(() => setAddress(null));
  }, []);

  const connect = useCallback(async () => {
    setConnecting(true);
    try {
      const a = await connectWallet();
      setAddress(a);
      toast("Đã kết nối ví Freighter", "success");
      return a;
    } catch (e) {
      toast(e instanceof Error ? e.message : "Kết nối ví thất bại", "error");
      throw e;
    } finally {
      setConnecting(false);
    }
  }, []);

  return { address, connecting, connect, setAddress };
}
