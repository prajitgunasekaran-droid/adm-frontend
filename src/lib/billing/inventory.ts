import { useEffect, useState, useCallback, useMemo } from "react";
import * as api from "./api/inventoryApi";

export type InventoryItem = {
  code: string;
  name: string;
  kg: number;
  buy: number;
  sell: number;
  custom?: boolean;
};

export const BASE_INVENTORY: InventoryItem[] = [
  { code: "C2", name: "CALF", kg: 20, buy: 546, sell: 558 },
  { code: "G2", name: "G-PRO", kg: 20, buy: 438, sell: 450 },
  { code: "M2", name: "MILKYRICH", kg: 20, buy: 555, sell: 567 },
  { code: "B2", name: "BIOPASS", kg: 20, buy: 506, sell: 518 },
  { code: "A2", name: "AP(BIOPASS)", kg: 20, buy: 462, sell: 474 },
  { code: "M5", name: "MILKYRICH", kg: 50, buy: 1360, sell: 1385 },
  { code: "B5", name: "BIOPASS", kg: 50, buy: 1225, sell: 1250 },
  { code: "A5", name: "AP(BIOPASS)", kg: 50, buy: 1115, sell: 1140 },
  { code: "P5", name: "POPULAR", kg: 50, buy: 840, sell: 865 },
  { code: "M7", name: "MILKYRICH", kg: 70, buy: 1916, sell: 1951 },
  { code: "B7", name: "BIOPASS", kg: 70, buy: 1727, sell: 1762 },
  { code: "PM7", name: "PROMAX", kg: 70, buy: 2068, sell: 2103 },
  { code: "S7", name: "SUPER", kg: 70, buy: 1587, sell: 1622 },
  { code: "J7", name: "JU(BIOPASS JUTE)", kg: 70, buy: 1755, sell: 1790 },
  { code: "A7", name: "AP(BIOPASS)", kg: 70, buy: 1568, sell: 1603 },
];

export const DEALER = {
  name: "A D M D.GUNASEKARAN AGENCIES",
  state: "TAMIL NADU",
  corporate: "SKM Animal Feeds and Foods Pvt Ltd",
  cid: "601533886",
};

// Local cache only — Supabase via the backend API is the source of truth.
// This module-level cache exists so a few call sites (e.g. ProfitSummary.tsx)
// that read inventory data outside of the useInventory() hook still get a
// synchronous answer. It's refreshed every time useInventory() loads.
const ITEMS_KEY = "adm_inventory_items_cache_v1";

let ITEMS_CACHE: InventoryItem[] = [];
if (typeof window !== "undefined") {
  try { ITEMS_CACHE = JSON.parse(localStorage.getItem(ITEMS_KEY) || "[]"); } catch { ITEMS_CACHE = []; }
}
// Seed the cache with base inventory on first-ever load so the app isn't
// empty before the network request resolves.
if (ITEMS_CACHE.length === 0) ITEMS_CACHE = [...BASE_INVENTORY];

function setItemsCache(items: InventoryItem[]) {
  ITEMS_CACHE = items;
  if (typeof window !== "undefined") {
    try { localStorage.setItem(ITEMS_KEY, JSON.stringify(items)); } catch { /* noop */ }
  }
}

export const getInventory = (): InventoryItem[] => ITEMS_CACHE;
export const findItem = (code: string) => ITEMS_CACHE.find((i) => i.code === code);

// Back-compat export — snapshot at import time; prefer getInventory() for fresh data.
export const INVENTORY = ITEMS_CACHE;

export function useInventory() {
  const [items, setItems] = useState<InventoryItem[]>(ITEMS_CACHE);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ── load from backend on mount ──────────────────────────────
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rows = await api.fetchInventory();
        if (cancelled) return;
        setItems(rows);
        setItemsCache(rows);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load inventory");
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const persist = useCallback((next: InventoryItem[]) => {
    setItems(next);
    setItemsCache(next);
  }, []);

  // Base items not present in the fetched list are the ones marked hidden
  // server-side (the backend's list endpoint excludes is_hidden rows).
  const hidden = useMemo(() => {
    const present = new Set(items.map((i) => i.code));
    return BASE_INVENTORY.filter((b) => !present.has(b.code)).map((b) => b.code);
  }, [items]);

  const custom = useMemo(() => items.filter((i) => i.custom), [items]);

  const addItem = useCallback((it: InventoryItem) => {
    const code = it.code.trim().toUpperCase();
    if (!code) return { ok: false, error: "Code required" };
    if (items.some((x) => x.code === code)) return { ok: false, error: "Code already exists" };

    const optimistic: InventoryItem = { ...it, code, custom: true };
    const next = [...items, optimistic];
    persist(next);

    api.createInventory(optimistic)
      .then((created) => persist(next.map((x) => (x.code === code ? created : x))))
      .catch((err) => {
        persist(items);
        setError(err instanceof Error ? err.message : "Failed to create item");
      });

    return { ok: true };
  }, [items, persist]);

  const removeItem = useCallback((code: string) => {
    // Backend decides hide-vs-soft-delete based on is_base; frontend just
    // optimistically removes it from the visible list either way.
    const next = items.filter((i) => i.code !== code);
    persist(next);
    api.deleteInventory(code).catch((err) => {
      persist(items);
      setError(err instanceof Error ? err.message : "Failed to remove item");
    });
  }, [items, persist]);

  const updatePrices = useCallback((code: string, patch: Partial<Pick<InventoryItem, "buy" | "sell" | "name" | "kg">>) => {
    const next = items.map((i) => (i.code === code ? { ...i, ...patch } : i));
    persist(next);
    api.updateInventory(code, patch).catch((err) => {
      setError(err instanceof Error ? err.message : "Failed to update item");
    });
  }, [items, persist]);

  // Resetting an override means re-fetching the canonical row from the
  // backend (there's no separate "override" concept server-side anymore —
  // base prices and overrides are unified into one row per item).
  const resetOverride = useCallback((code: string) => {
    api.fetchInventory()
      .then((rows) => {
        persist(rows);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to reset item"));
  }, [persist]);

  const restoreHidden = useCallback((code: string) => {
    api.showInventory(code)
      .then(() => api.fetchInventory())
      .then((rows) => persist(rows))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to restore item"));
  }, [persist]);

  const find = useCallback((code: string) => items.find((i) => i.code === code), [items]);

  const isOverridden = useCallback((code: string) => {
    const base = BASE_INVENTORY.find((b) => b.code === code);
    const current = items.find((i) => i.code === code);
    if (!base || !current) return false;
    return base.buy !== current.buy || base.sell !== current.sell || base.name !== current.name || base.kg !== current.kg;
  }, [items]);

  const isBase = (code: string) => BASE_INVENTORY.some((b) => b.code === code);

  return {
    items, custom, hidden, ready, error,
    addItem, removeItem, updatePrices, resetOverride, restoreHidden,
    findItem: find, isOverridden, isBase,
  };
}
