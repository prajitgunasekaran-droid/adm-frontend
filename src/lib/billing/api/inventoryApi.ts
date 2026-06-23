// src/lib/billing/api/inventoryApi.ts
import { apiGet, apiPost, apiPut, apiPatch, apiDelete } from "./apiClient";
import type { InventoryItem } from "../inventory";

// Backend columns: code, name, kg, buy_price, sell_price, is_base, is_hidden
type InventoryRow = {
  code: string;
  name: string;
  kg: string | number;
  buy_price: string | number;
  sell_price: string | number;
  is_base: boolean;
  is_hidden: boolean;
};

function fromRow(row: InventoryRow): InventoryItem {
  return {
    code: row.code,
    name: row.name,
    kg: Number(row.kg),
    buy: Number(row.buy_price),
    sell: Number(row.sell_price),
    custom: !row.is_base,
  };
}

function toBody(it: Partial<InventoryItem>) {
  return {
    code: it.code,
    name: it.name,
    kg: it.kg,
    buy_price: it.buy,
    sell_price: it.sell,
  };
}

export async function fetchInventory(): Promise<InventoryItem[]> {
  const rows = await apiGet<InventoryRow[]>("/inventory");
  return rows.map(fromRow);
}

export async function createInventory(it: InventoryItem): Promise<InventoryItem> {
  const row = await apiPost<InventoryRow>("/inventory", toBody(it));
  return fromRow(row);
}

export async function updateInventory(code: string, patch: Partial<InventoryItem>): Promise<InventoryItem> {
  const row = await apiPut<InventoryRow>(`/inventory/${encodeURIComponent(code)}`, toBody(patch));
  return fromRow(row);
}

export async function hideInventory(code: string): Promise<void> {
  await apiPatch(`/inventory/${encodeURIComponent(code)}/hide`);
}

export async function showInventory(code: string): Promise<void> {
  await apiPatch(`/inventory/${encodeURIComponent(code)}/show`);
}

export async function deleteInventory(code: string): Promise<void> {
  await apiDelete(`/inventory/${encodeURIComponent(code)}`);
}

export async function restoreInventory(code: string): Promise<void> {
  await apiPost(`/inventory/${encodeURIComponent(code)}/restore`);
}

export async function purgeInventory(code: string): Promise<void> {
  await apiDelete(`/inventory/${encodeURIComponent(code)}/permanent`);
}
