import { useCallback, useEffect, useState } from "react";
import * as api from "./api/stockApi";

export type StockMove = {
  id: string;
  code: string;
  type: "in" | "out";
  qty: number;
  date: string; // yyyy-mm-dd
  ref?: string; // billId or purchaseId
  refLabel?: string; // bill no / supplier name shown in UI
  note?: string;
  cost?: number; // per-bag cost on stock in
};

export type MinStockMap = Record<string, number>;

const MOVES_KEY = "adm_stock_moves_v1";
const MIN_KEY = "adm_min_stock_v1";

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

// ============================================================================
// Legacy localStorage-only stock move helpers have been removed. Stock moves
// for bills and purchases are now created automatically by the backend
// (billsController.js insertStockOutMoves / suppliersController.js
// createPurchase), inside the same DB transaction as the bill/purchase
// itself. Use the useStock() hook below — backed by stockApi.ts — for all
// stock move reads/writes from React components.
// ============================================================================

export function computeStock(moves: StockMove[]): Record<string, number> {
  const m: Record<string, number> = {};
  for (const mv of moves) {
    m[mv.code] = (m[mv.code] || 0) + (mv.type === "in" ? mv.qty : -mv.qty);
  }
  return m;
}

// ===== Hook for UI — this is the real, backend-connected path =====
export function useStock() {
  const [moves, setMoves] = useState<StockMove[]>(() => load<StockMove[]>(MOVES_KEY, []));
  const [minStock, setMinStockState] = useState<MinStockMap>(() => load<MinStockMap>(MIN_KEY, {}));
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [serverMoves, serverMin] = await Promise.all([
        api.fetchStockMoves(),
        api.fetchMinStock(),
      ]);
      setMoves(serverMoves);
      save(MOVES_KEY, serverMoves);
      setMinStockState(serverMin);
      save(MIN_KEY, serverMin);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load stock data");
    }
  }, []);

  useEffect(() => {
    (async () => {
      await refresh();
      setReady(true);
    })();
  }, [refresh]);

  const addMove = useCallback((m: Omit<StockMove, "id">) => {
    api.createMove(m)
      .then((created) => {
        setMoves((prev) => {
          const next = [...prev, created];
          save(MOVES_KEY, next);
          return next;
        });
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to add stock move"));
  }, []);

  const removeMove = useCallback((id: string) => {
    setMoves((prev) => {
      const next = prev.filter((m) => m.id !== id);
      save(MOVES_KEY, next);
      return next;
    });
    api.deleteMove(id).catch((err) => {
      setError(err instanceof Error ? err.message : "Failed to remove stock move");
      // Re-sync with server state on failure
      refresh();
    });
  }, [refresh]);

  const setMin = useCallback((code: string, value: number) => {
    setMinStockState((prev) => {
      const next = { ...prev, [code]: value };
      save(MIN_KEY, next);
      return next;
    });
    api.setMinStock(code, value).catch((err) => {
      setError(err instanceof Error ? err.message : "Failed to update minimum stock");
    });
  }, []);

  const stock = computeStock(moves);

  return { moves, minStock, stock, ready, error, addMove, removeMove, setMin };
}
