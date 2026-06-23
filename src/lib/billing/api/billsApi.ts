// src/lib/billing/api/billsApi.ts
import { apiGet, apiPost, apiPut, apiDelete } from "./apiClient";
import type { Bill, BillItem } from "../types";

type BillItemRow = {
  inv_code: string;
  goods: string;
  kg: string | number;
  qty: string | number;
  price: string | number;
  total: string | number;
};

type BillRow = {
  id: string;
  s_no: number;
  bill_date: string;
  bill_no: string;
  cust_name: string;
  cust_code: string | null;
  cust_phone: string | null;
  cust_address: string | null;
  total: string | number;
  bank: string | number;
  cash: string | number;
  items?: BillItemRow[];
};

function itemFromRow(row: BillItemRow): BillItem {
  return {
    code: row.inv_code,
    goods: row.goods,
    kg: Number(row.kg),
    qty: Number(row.qty),
    price: Number(row.price),
    total: Number(row.total),
  };
}

function itemToBody(it: BillItem) {
  return { code: it.code, goods: it.goods, kg: it.kg, qty: it.qty, price: it.price, total: it.total };
}

function fromRow(row: BillRow): Bill {
  return {
    id: row.id,
    sNo: row.s_no,
    date: row.bill_date,
    billNo: row.bill_no,
    cust: row.cust_name,
    custCode: row.cust_code ?? undefined,
    custPhone: row.cust_phone ?? undefined,
    custAddress: row.cust_address ?? undefined,
    items: (row.items || []).map(itemFromRow),
    total: Number(row.total),
    bank: Number(row.bank),
    cash: Number(row.cash),
  };
}

function toBody(b: Partial<Bill>) {
  return {
    date: b.date,
    bill_no: b.billNo,
    cust_name: b.cust,
    cust_code: b.custCode,
    cust_phone: b.custPhone,
    cust_address: b.custAddress,
    total: b.total,
    bank: b.bank,
    cash: b.cash,
    items: b.items?.map(itemToBody),
  };
}

export async function fetchBills(): Promise<Bill[]> {
  const rows = await apiGet<BillRow[]>("/bills");
  return rows.map(fromRow);
}

export async function fetchBin(): Promise<(Bill & { deletedAt: number })[]> {
  const rows = await apiGet<(BillRow & { deleted_at: string })[]>("/bills/bin");
  return rows.map((r) => ({ ...fromRow(r), deletedAt: new Date(r.deleted_at).getTime() }));
}

export async function createBill(b: Omit<Bill, "sNo" | "id">): Promise<Bill> {
  // NOTE: the backend automatically creates the matching "out" stock moves
  // for every item in this bill, inside the same DB transaction as the bill
  // insert (see billsController.js insertStockOutMoves). The frontend must
  // not also write stock moves for this — see stock.ts deprecation notes.
  const row = await apiPost<BillRow>("/bills", toBody(b));
  return fromRow(row);
}

export async function updateBill(id: string, patch: Partial<Bill>): Promise<Bill> {
  const row = await apiPut<BillRow>(`/bills/${encodeURIComponent(id)}`, toBody(patch));
  return fromRow(row);
}

export async function deleteBill(id: string): Promise<void> {
  await apiDelete(`/bills/${encodeURIComponent(id)}`);
}

export async function restoreBill(id: string): Promise<void> {
  await apiPost(`/bills/${encodeURIComponent(id)}/restore`);
}

export async function purgeBill(id: string): Promise<void> {
  await apiDelete(`/bills/${encodeURIComponent(id)}/permanent`);
}
