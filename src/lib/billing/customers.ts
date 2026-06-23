import { useCallback, useEffect, useState } from "react";
import * as api from "./api/customersApi";

export type Customer = {
  code: string; // unique key (uppercased)
  name: string;
  phone?: string;
  address?: string;
  openingBalance?: number; // initial Dr (+) credit owed by them to us
  notes?: string;
};

export type Payment = {
  id: string;
  custCode: string; // links to Customer.code
  date: string;
  amount: number;
  mode: "cash" | "bank";
  note?: string;
};

// Local cache only (instant paint + offline fallback). Supabase via the
// backend API is now the source of truth — every mutation below calls the
// backend, and these keys are just kept warm so a refresh isn't blank while
// the network request is in flight.
const CUST_KEY = "adm_customers_v1";
const PAY_KEY = "adm_payments_v1";

function loadCache<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveCache<T>(key: string, value: T) {
  if (typeof window === "undefined") return;
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* noop */ }
}

export function useCustomers() {
  const [customers, setCustomers] = useState<Customer[]>(() => loadCache<Customer[]>(CUST_KEY, []));
  const [payments, setPayments] = useState<Payment[]>(() => loadCache<Payment[]>(PAY_KEY, []));
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ── load from backend on mount ──────────────────────────────
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const custs = await api.fetchCustomers();
        if (cancelled) return;
        setCustomers(custs);
        saveCache(CUST_KEY, custs);

        const pays = await api.fetchAllPayments(custs);
        if (cancelled) return;
        setPayments(pays);
        saveCache(PAY_KEY, pays);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load customers");
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const persistC = useCallback((next: Customer[]) => {
    setCustomers(next);
    saveCache(CUST_KEY, next);
  }, []);
  const persistP = useCallback((next: Payment[]) => {
    setPayments(next);
    saveCache(PAY_KEY, next);
  }, []);

  // ── addCustomer ──────────────────────────────────────────────
  const addCustomer = useCallback((c: Customer) => {
    const code = (c.code || c.name).trim().toUpperCase();
    if (!code) return { ok: false, error: "Code or name required" };
    if (customers.some((x) => x.code === code)) return { ok: false, error: "Code exists" };

    // Optimistic local update so the UI feels instant (matches old sync behaviour).
    const optimistic = { ...c, code };
    const withOptimistic = [...customers, optimistic];
    persistC(withOptimistic);

    api.createCustomer(optimistic)
      .then((created) => {
        persistC(withOptimistic.map((x) => (x.code === code ? created : x)));
      })
      .catch((err) => {
        // Roll back to the pre-add list on failure
        persistC(customers);
        setError(err instanceof Error ? err.message : "Failed to create customer");
      });

    return { ok: true };
  }, [customers, persistC]);

  // ── updateCustomer ───────────────────────────────────────────
  const updateCustomer = useCallback((code: string, patch: Partial<Customer>) => {
    const next = customers.map((c) => (c.code === code ? { ...c, ...patch, code } : c));
    persistC(next);
    api.updateCustomer(code, patch).catch((err) => {
      setError(err instanceof Error ? err.message : "Failed to update customer");
    });
  }, [customers, persistC]);

  // ── removeCustomer ───────────────────────────────────────────
  const removeCustomer = useCallback((code: string) => {
    const next = customers.filter((c) => c.code !== code);
    persistC(next);
    api.deleteCustomer(code).catch((err) => {
      setError(err instanceof Error ? err.message : "Failed to delete customer");
    });
  }, [customers, persistC]);

  // ── addPayment ───────────────────────────────────────────────
  const addPayment = useCallback((p: Omit<Payment, "id">) => {
    api.addPayment(p)
      .then((created) => {
        persistP([...payments, created]);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to record payment");
      });
  }, [payments, persistP]);

  // ── removePayment ────────────────────────────────────────────
  const removePayment = useCallback((id: string) => {
    const next = payments.filter((p) => p.id !== id);
    persistP(next);
    api.deletePayment(id).catch((err) => {
      setError(err instanceof Error ? err.message : "Failed to remove payment");
    });
  }, [payments, persistP]);

  // ── synchronous lookups (read from already-loaded state) ─────
  const findByName = useCallback((name: string) => {
    const n = name.trim().toUpperCase();
    if (!n) return undefined;
    return customers.find((c) => c.name.trim().toUpperCase() === n);
  }, [customers]);

  const findByCode = useCallback((code: string) => {
    const n = code.trim().toUpperCase();
    if (!n) return undefined;
    return customers.find((c) => c.code === n);
  }, [customers]);

  const findByPhone = useCallback((phone: string) => {
    const n = (phone || "").replace(/\D/g, "");
    if (n.length < 6) return undefined;
    return customers.find((c) => (c.phone || "").replace(/\D/g, "") === n);
  }, [customers]);

  /** Auto-add or update a customer record (used after each bill save). */
  const upsertFromBill = useCallback((c: { name: string; code?: string; phone?: string }) => {
    const name = (c.name || "").trim().toUpperCase();
    if (!name) return;
    const code = (c.code || name).trim().toUpperCase();
    const existing = customers.find((x) => x.code === code || x.name.trim().toUpperCase() === name);

    if (existing) {
      const patch: Partial<Customer> = {};
      if (!existing.phone && c.phone) patch.phone = c.phone.trim();
      if (existing.name !== name) patch.name = name;
      if (Object.keys(patch).length) {
        const next = customers.map((x) => (x.code === existing.code ? { ...x, ...patch } : x));
        persistC(next);
        api.updateCustomer(existing.code, patch).catch((err) => {
          setError(err instanceof Error ? err.message : "Failed to update customer");
        });
      }
      return;
    }

    const optimistic: Customer = { code, name, phone: c.phone?.trim() };
    persistC([...customers, optimistic]);
    api.createCustomer(optimistic).catch((err) => {
      setError(err instanceof Error ? err.message : "Failed to create customer");
    });
  }, [customers, persistC]);

  return {
    customers, payments, ready, error,
    addCustomer, updateCustomer, removeCustomer,
    addPayment, removePayment,
    findByName, findByCode, findByPhone, upsertFromBill,
  };
}
