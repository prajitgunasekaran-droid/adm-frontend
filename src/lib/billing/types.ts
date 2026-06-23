export type BillItem = {
  code: string;
  goods: string;
  kg: number;
  qty: number;
  price: number;
  total: number;
};

export type Bill = {
  id: string;
  sNo: number;
  date: string; // ISO yyyy-mm-dd
  billNo: string;
  cust: string;
  custCode?: string;
  custPhone?: string;
  custAddress?: string;
  items: BillItem[];
  total: number;
  bank: number;
  cash: number;
};

export const billDue = (b: Bill) => Math.max(0, b.total - b.bank - b.cash);
