// src/lib/billing/api/stockApi.ts
import { apiGet, apiPost, apiPut, apiDelete } from "./apiClient";
import type { StockMove, MinStockMap } from "../stock";

// Backend columns: id, inv_code, move_type, qty, move_date, ref_id, ref_label, note, cost
type StockMoveRow = {
  id: string;
  inv_code: string;
  move_type: "in" | "out";
  qty: string | number;
  move_date: string;
  ref_id: string | null;
  ref_label: string | null;
  note: string | null;
  cost: string | number | null;
};

function fromRow(row: StockMoveRow): StockMove {
  return {
    id: row.id,
    code: row.inv_code,
    type: row.move_type,
    qty: Number(row.qty),
    date: row.move_date,
    ref: row.ref_id ?? undefined,
    refLabel: row.ref_label ?? undefined,
    note: row.note ?? undefined,
    cost: row.cost != null ? Number(row.cost) : undefined,
  };
}

export async function fetchStockMoves(): Promise<StockMove[]> {
  const rows = await apiGet<StockMoveRow[]>("/stock/moves");
  return rows.map(fromRow);
}

export async function createMove(m: Omit<StockMove, "id">): Promise<StockMove> {
  const row = await apiPost<StockMoveRow>("/stock/moves", {
    code: m.code,
    type: m.type,
    qty: m.qty,
    date: m.date,
    refLabel: m.refLabel,
    note: m.note,
    cost: m.cost,
  });
  return fromRow(row);
}

export async function deleteMove(id: string): Promise<void> {
  await apiDelete(`/stock/moves/${encodeURIComponent(id)}`);
}

export async function fetchMinStock(): Promise<MinStockMap> {
  return apiGet<MinStockMap>("/stock/min");
}

export async function setMinStock(code: string, value: number): Promise<void> {
  // Backend's PUT /stock/min expects a map of { code: qty, ... } and upserts
  // each entry — sending just the one changed code is fine, it won't
  // clobber other codes since the controller loops over req.body entries.
  await apiPut("/stock/min", { [code]: value });
}
