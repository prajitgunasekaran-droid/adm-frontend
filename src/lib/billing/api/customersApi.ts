// src/lib/billing/api/customersApi.ts
import { apiGet, apiPost, apiPut, apiDelete } from "./apiClient";
import type { Customer, Payment } from "../customers";

// ── Backend <-> frontend field mapping ───────────────────────
// Backend (Postgres columns): code, name, phone, address, opening_balance, notes
// Frontend (Customer type):   code, name, phone, address, openingBalance,  notes

type CustomerRow = {
  code: string;
  name: string;
  phone: string | null;
  address: string | null;
  opening_balance: string | number | null;
  notes: string | null;
};

type PaymentRow = {
  id: string;
  cust_code: string;
  pay_date: string;
  amount: string | number;
  mode: "cash" | "bank";
  note: string | null;
};

function fromRow(row: CustomerRow): Customer {
  return {
    code: row.code,
    name: row.name,
    phone: row.phone ?? undefined,
    address: row.address ?? undefined,
    openingBalance: row.opening_balance != null ? Number(row.opening_balance) : undefined,
    notes: row.notes ?? undefined,
  };
}

function toBody(c: Partial<Customer>) {
  return {
    code: c.code,
    name: c.name,
    phone: c.phone,
    address: c.address,
    opening_balance: c.openingBalance,
    notes: c.notes,
  };
}

function paymentFromRow(row: PaymentRow): Payment {
  return {
    id: row.id,
    custCode: row.cust_code,
    date: row.pay_date,
    amount: Number(row.amount),
    mode: row.mode,
    note: row.note ?? undefined,
  };
}

export async function fetchCustomers(): Promise<Customer[]> {
  const rows = await apiGet<CustomerRow[]>("/customers");
  return rows.map(fromRow);
}

export async function createCustomer(c: Customer): Promise<Customer> {
  const row = await apiPost<CustomerRow>("/customers", toBody(c));
  return fromRow(row);
}

export async function updateCustomer(code: string, patch: Partial<Customer>): Promise<Customer> {
  const row = await apiPut<CustomerRow>(`/customers/${encodeURIComponent(code)}`, toBody(patch));
  return fromRow(row);
}

export async function deleteCustomer(code: string): Promise<void> {
  await apiDelete(`/customers/${encodeURIComponent(code)}`);
}

export async function restoreCustomer(code: string): Promise<void> {
  await apiPost(`/customers/${encodeURIComponent(code)}/restore`);
}

export async function purgeCustomer(code: string): Promise<void> {
  await apiDelete(`/customers/${encodeURIComponent(code)}/permanent`);
}

export async function fetchPayments(code: string): Promise<Payment[]> {
  const rows = await apiGet<PaymentRow[]>(`/customers/${encodeURIComponent(code)}/payments`);
  return rows.map(paymentFromRow);
}

export async function fetchAllPayments(customers: Customer[]): Promise<Payment[]> {
  // Backend only exposes payments per-customer, so gather them in parallel.
  const lists = await Promise.all(customers.map((c) => fetchPayments(c.code)));
  return lists.flat();
}

export async function addPayment(p: Omit<Payment, "id">): Promise<Payment> {
  const row = await apiPost<PaymentRow>(`/customers/${encodeURIComponent(p.custCode)}/payments`, {
    date: p.date,
    amount: p.amount,
    mode: p.mode,
    note: p.note,
  });
  return paymentFromRow(row);
}

export async function deletePayment(id: string): Promise<void> {
  await apiDelete(`/customers/payments/${encodeURIComponent(id)}`);
}
