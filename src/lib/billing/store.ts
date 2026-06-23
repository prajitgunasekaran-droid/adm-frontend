import { useEffect, useState, useCallback } from "react";
import type { Bill } from "./types";
import { getSettings } from "./settings";
import * as api from "./api/billsApi";

const BILLS_KEY = "adm_bills_v2";
const TRASH_KEY = "adm_bills_trash_v1";
const CTR_KEY = "adm_ctr_v2";

/** Auto-generated next bill number: prefix + zero-padded counter+1 */
export const genBillNo = (n: number) => {
  const prefix = getSettings().billPrefix || "ADM";
  return `${prefix}${String((n || 0) + 1).padStart(4, "0")}`;
};

export const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);

export type TrashedBill = Bill & { deletedAt: number };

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

export function useBillingStore() {
  const [bills, setBills] = useState<Bill[]>(() => load<Bill[]>(BILLS_KEY, []));
  const [trash, setTrash] = useState<TrashedBill[]>(() => load<TrashedBill[]>(TRASH_KEY, []));
  const [ctr, setCtr] = useState(() => load<number>(CTR_KEY, 0));
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ── load from backend on mount ──────────────────────────────
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [active, trashed] = await Promise.all([api.fetchBills(), api.fetchBin()]);
        if (cancelled) return;
        setBills(active);
        save(BILLS_KEY, active);
        setCtr(active.length);
        save(CTR_KEY, active.length);
        setTrash(trashed);
        save(TRASH_KEY, trashed);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load bills");
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // ── addBill ──────────────────────────────────────────────────
  // NOTE: the backend automatically creates the matching "out" stock moves
  // for every item in this bill (billsController.js insertStockOutMoves),
  // inside the same DB transaction as the bill insert. Callers must NOT also
  // write stock moves for this bill — see stock.ts deprecation notes.
  const addBill = useCallback(
    (b: Omit<Bill, "sNo" | "id">): Bill => {
      // Optimistic local record so the UI (which expects a Bill back
      // synchronously) keeps working exactly as before.
      const id = newId();
      const optimistic: Bill = { ...b, id, sNo: bills.length + 1 };
      const withOptimistic = [...bills, optimistic];
      setBills(withOptimistic);
      save(BILLS_KEY, withOptimistic);
      const nc = ctr + 1;
      setCtr(nc);
      save(CTR_KEY, nc);

      api.createBill(b)
        .then((created) => {
          setBills((prev) => {
            const next = prev.map((x) => (x.id === id ? created : x));
            save(BILLS_KEY, next);
            return next;
          });
        })
        .catch((err) => {
          // Roll back the optimistic bill on failure
          setBills((prev) => {
            const next = prev.filter((x) => x.id !== id);
            save(BILLS_KEY, next);
            return next;
          });
          setCtr((c) => {
            const next = Math.max(0, c - 1);
            save(CTR_KEY, next);
            return next;
          });
          setError(err instanceof Error ? err.message : "Failed to save bill");
        });

      return optimistic;
    },
    [bills, ctr],
  );

  // ── updateBill ───────────────────────────────────────────────
  const updateBill = useCallback(
    (id: string, patch: Partial<Bill>) => {
      setBills((prev) => {
        const next = prev.map((b) => (b.id === id ? { ...b, ...patch } : b));
        save(BILLS_KEY, next);
        return next;
      });
      api.updateBill(id, patch).catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to update bill");
      });
    },
    [],
  );

  // ── deleteBill (soft) ────────────────────────────────────────
  const deleteBill = useCallback(
    (id: string) => {
      setBills((prev) => {
        const removed = prev.find((b) => b.id === id);
        const nb = prev.filter((b) => b.id !== id).map((b, i) => ({ ...b, sNo: i + 1 }));
        save(BILLS_KEY, nb);
        if (removed) {
          setTrash((t) => {
            const nt = [...t, { ...removed, deletedAt: Date.now() }];
            save(TRASH_KEY, nt);
            return nt;
          });
        }
        return nb;
      });
      api.deleteBill(id).catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to delete bill");
      });
    },
    [],
  );

  // ── restoreBill ──────────────────────────────────────────────
  const restoreBill = useCallback(
    (id: string): Bill | null => {
      const item = trash.find((b) => b.id === id);
      if (!item) return null;
      const { deletedAt, ...rest } = item;
      void deletedAt;
      const restored: Bill = { ...rest, sNo: bills.length + 1 };

      setBills((prev) => {
        const nb = [...prev, restored];
        save(BILLS_KEY, nb);
        return nb;
      });
      setTrash((prev) => {
        const nt = prev.filter((b) => b.id !== id);
        save(TRASH_KEY, nt);
        return nt;
      });

      api.restoreBill(id)
        .then(() => api.fetchBills())
        .then((fresh) => {
          setBills(fresh);
          save(BILLS_KEY, fresh);
          setCtr(fresh.length);
          save(CTR_KEY, fresh.length);
        })
        .catch((err) => {
          setError(err instanceof Error ? err.message : "Failed to restore bill");
        });

      return restored;
    },
    [bills, trash],
  );

  // ── purgeBill ────────────────────────────────────────────────
  const purgeBill = useCallback(
    (id: string) => {
      setTrash((prev) => {
        const nt = prev.filter((b) => b.id !== id);
        save(TRASH_KEY, nt);
        return nt;
      });
      api.purgeBill(id).catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to permanently delete bill");
      });
    },
    [],
  );

  // ── emptyTrash ───────────────────────────────────────────────
  const emptyTrash = useCallback(() => {
    const ids = trash.map((b) => b.id);
    setTrash([]);
    save(TRASH_KEY, []);
    Promise.all(ids.map((id) => api.purgeBill(id))).catch((err) => {
      setError(err instanceof Error ? err.message : "Failed to empty trash");
    });
  }, [trash]);

  return {
    bills, trash, ctr, ready, error,
    addBill, updateBill, deleteBill,
    restoreBill, purgeBill, emptyTrash,
  };
}

export const fmt = (n: number) =>
  new Intl.NumberFormat("en-IN").format(Math.round(n || 0));

export const today = () => new Date().toISOString().slice(0, 10);
