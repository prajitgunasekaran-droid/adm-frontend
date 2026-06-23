// src/lib/billing/api/suppliersApi.ts
import { apiGet, apiPost, apiPut, apiDelete } from "./apiClient";
import type { Supplier, Purchase, PurchaseLine } from "../suppliers";

// Backend columns: code, name, phone, gst, address, notes
type SupplierRow = {
  code: string;
  name: string;
  phone: string | null;
  gst: string | null;
  address: string | null;
  notes: string | null;
};

type PurchaseLineRow = {
  inv_code: string;
  name: string;
  qty: string | number;
  cost: string | number;
  total: string | number;
};

type PurchaseRow = {
  id: string;
  purchase_date: string;
  supplier_code: string;
  invoice_no: string | null;
  total: string | number;
  note: string | null;
  lines?: PurchaseLineRow[];
};

function supplierFromRow(row: SupplierRow): Supplier {
  return {
    code: row.code,
    name: row.name,
    phone: row.phone ?? undefined,
    gst: row.gst ?? undefined,
    address: row.address ?? undefined,
    notes: row.notes ?? undefined,
  };
}

function supplierToBody(s: Partial<Supplier>) {
  return {
    code: s.code,
    name: s.name,
    phone: s.phone,
    gst: s.gst,
    address: s.address,
    notes: s.notes,
  };
}

function lineFromRow(row: PurchaseLineRow): PurchaseLine {
  return {
    code: row.inv_code,
    name: row.name,
    qty: Number(row.qty),
    cost: Number(row.cost),
    total: Number(row.total),
  };
}

function purchaseFromRow(row: PurchaseRow): Purchase {
  return {
    id: row.id,
    date: row.purchase_date,
    supplierCode: row.supplier_code,
    invoiceNo: row.invoice_no ?? undefined,
    lines: (row.lines || []).map(lineFromRow),
    total: Number(row.total),
    note: row.note ?? undefined,
  };
}

export async function fetchSuppliers(): Promise<Supplier[]> {
  const rows = await apiGet<SupplierRow[]>("/suppliers");
  return rows.map(supplierFromRow);
}

export async function createSupplier(s: Supplier): Promise<Supplier> {
  const row = await apiPost<SupplierRow>("/suppliers", supplierToBody(s));
  return supplierFromRow(row);
}

export async function updateSupplier(code: string, patch: Partial<Supplier>): Promise<Supplier> {
  const row = await apiPut<SupplierRow>(`/suppliers/${encodeURIComponent(code)}`, supplierToBody(patch));
  return supplierFromRow(row);
}

export async function deleteSupplier(code: string): Promise<void> {
  await apiDelete(`/suppliers/${encodeURIComponent(code)}`);
}

export async function restoreSupplier(code: string): Promise<void> {
  await apiPost(`/suppliers/${encodeURIComponent(code)}/restore`);
}

export async function purgeSupplier(code: string): Promise<void> {
  await apiDelete(`/suppliers/${encodeURIComponent(code)}/permanent`);
}

export async function fetchPurchases(): Promise<Purchase[]> {
  const rows = await apiGet<PurchaseRow[]>("/suppliers/purchases/all");
  return rows.map(purchaseFromRow);
}

export async function createPurchase(p: Omit<Purchase, "id">): Promise<Purchase> {
  // NOTE: the backend creates the matching "in" stock moves automatically,
  // inside the same DB transaction as the purchase insert (see
  // suppliersController.js createPurchase). The frontend does not need to
  // — and must not — write its own stock moves for this; that would create
  // duplicates that exist only in localStorage and never reach Supabase.
  const row = await apiPost<PurchaseRow>("/suppliers/purchases", {
    date: p.date,
    supplier_code: p.supplierCode,
    invoice_no: p.invoiceNo,
    total: p.total,
    note: p.note,
    lines: p.lines.map((l) => ({ code: l.code, name: l.name, qty: l.qty, cost: l.cost, total: l.total })),
  });
  return purchaseFromRow(row);
}

export async function deletePurchase(id: string): Promise<void> {
  await apiDelete(`/suppliers/purchases/${encodeURIComponent(id)}`);
}
