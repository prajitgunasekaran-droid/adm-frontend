import type { Bill } from "./types";
import type { Customer, Payment } from "./customers";

/**
 * Outstanding (Dr = customer owes us):
 *   opening + sum(bill due for this customer) - sum(payments)
 *
 * Customers are matched by:
 *  - bill.custCode === customer.code, OR
 *  - bill.cust (name) === customer.name (case-insensitive)
 */
export function customerStats(
  customer: Customer,
  bills: Bill[],
  payments: Payment[],
) {
  const name = customer.name.trim().toUpperCase();
  const code = customer.code.trim().toUpperCase();
  const mine = bills.filter(
    (b) =>
      (b.custCode && b.custCode.trim().toUpperCase() === code) ||
      b.cust.trim().toUpperCase() === name,
  );
  const totalSales = mine.reduce((s, b) => s + b.total, 0);
  const totalPaidInBill = mine.reduce((s, b) => s + b.bank + b.cash, 0);
  const billDue = mine.reduce(
    (s, b) => s + Math.max(0, b.total - b.bank - b.cash),
    0,
  );
  const pays = payments.filter((p) => p.custCode === code);
  const paidLedger = pays.reduce((s, p) => s + p.amount, 0);
  const opening = customer.openingBalance || 0;
  const outstanding = opening + billDue - paidLedger;
  return {
    bills: mine,
    payments: pays,
    totalSales,
    totalPaidInBill,
    billDue,
    paidLedger,
    opening,
    outstanding,
    billCount: mine.length,
  };
}
