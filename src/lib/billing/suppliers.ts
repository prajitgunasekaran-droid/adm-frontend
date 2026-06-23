import { useCallback, useEffect, useState } from "react";
import * as api from "./api/suppliersApi";

export type Supplier = {
  code: string;
  name: string;
  phone?: string;
  gst?: string;
  address?: string;
  notes?: string;
};

export type PurchaseLine = {
  code: string;          // inventory code
  name: string;
  qty: number;
  cost: number;          // per-bag cost
  total: number;
};

export type Purchase = {
  id: string;
  date: string;
  supplierCode: string;
  invoiceNo?: string;
  lines: PurchaseLine[];
  total: number;
  note?: string;
};

const SUP_KEY = "adm_suppliers_v1";
const PUR_KEY = "adm_purchases_v1";

function load<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function save<T>(key: string, value: T) {
  if (typeof window === "undefined") return;
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* noop */ }
}

export function useSuppliers() {
  const [suppliers, setSuppliers] = useState<Supplier[]>(() => load<Supplier[]>(SUP_KEY, []));
  const [purchases, setPurchases] = useState<Purchase[]>(() => load<Purchase[]>(PUR_KEY, []));
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [sups, purs] = await Promise.all([api.fetchSuppliers(), api.fetchPurchases()]);
        if (cancelled) return;
        setSuppliers(sups);
        save(SUP_KEY, sups);
        setPurchases(purs);
        save(PUR_KEY, purs);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load suppliers");
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const persistS = useCallback((next: Supplier[]) => {
    setSuppliers(next);
    save(SUP_KEY, next);
  }, []);
  const persistP = useCallback((next: Purchase[]) => {
    setPurchases(next);
    save(PUR_KEY, next);
  }, []);

  const addSupplier = useCallback((s: Supplier) => {
    const code = (s.code || s.name).trim().toUpperCase();
    if (!code) return { ok: false, error: "Code or name required" };
    if (suppliers.some((x) => x.code === code)) return { ok: false, error: "Code exists" };

    const optimistic = { ...s, code };
    const next = [...suppliers, optimistic];
    persistS(next);

    api.createSupplier(optimistic)
      .then((created) => persistS(next.map((x) => (x.code === code ? created : x))))
      .catch((err) => {
        persistS(suppliers);
        setError(err instanceof Error ? err.message : "Failed to create supplier");
      });

    return { ok: true };
  }, [suppliers, persistS]);

  const updateSupplier = useCallback((code: string, patch: Partial<Supplier>) => {
    const next = suppliers.map((s) => (s.code === code ? { ...s, ...patch, code } : s));
    persistS(next);
    api.updateSupplier(code, patch).catch((err) => {
      setError(err instanceof Error ? err.message : "Failed to update supplier");
    });
  }, [suppliers, persistS]);

  const removeSupplier = useCallback((code: string) => {
    const next = suppliers.filter((s) => s.code !== code);
    persistS(next);
    api.deleteSupplier(code).catch((err) => {
      setError(err instanceof Error ? err.message : "Failed to remove supplier");
    });
  }, [suppliers, persistS]);

  // NOTE: stock "in" moves for each purchase line are created automatically
  // by the backend (suppliersController.js createPurchase), inside the same
  // DB transaction as the purchase itself. We do NOT write stock moves here
  // anymore — doing so would create duplicates that only exist locally and
  // never reach Supabase.
  const addPurchase = useCallback((p: Omit<Purchase, "id">) => {
    return api.createPurchase(p)
      .then((created) => {
        persistP([...purchases, created]);
        return created;
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to record purchase");
        throw err;
      });
  }, [purchases, persistP]);

  const removePurchase = useCallback((id: string) => {
    const next = purchases.filter((p) => p.id !== id);
    persistP(next);
    api.deletePurchase(id).catch((err) => {
      setError(err instanceof Error ? err.message : "Failed to remove purchase");
    });
  }, [purchases, persistP]);

  const findSupplier = useCallback((q: string) => {
    const n = q.trim().toUpperCase();
    if (!n) return undefined;
    return suppliers.find((s) =>
      s.code === n ||
      s.name.trim().toUpperCase() === n ||
      (s.phone || "").replace(/\D/g, "") === n.replace(/\D/g, ""),
    );
  }, [suppliers]);

  return {
    suppliers, purchases, ready, error,
    addSupplier, updateSupplier, removeSupplier,
    addPurchase, removePurchase, findSupplier,
  };
}
