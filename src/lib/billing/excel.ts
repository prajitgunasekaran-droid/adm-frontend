import * as XLSX from "xlsx";
import type { Bill } from "./types";

export function exportToXlsx(bills: Bill[], filename = "ADM-SALES-Register.xlsx") {
  const rows: (string | number)[][] = [
    [
      "S.NO",
      "DATE",
      "SALE BILL NO",
      "CUSTOMER NAME",
      "CODE",
      "GOODS NAME",
      "KG",
      "QTY",
      "PRICE",
      "TOTAL",
      "BANK PAID",
      "CASH PAID",
      "DUE",
    ],
  ];
  bills.forEach((b) => {
    const due = Math.max(0, b.total - b.bank - b.cash);
    if (b.items.length === 0) {
      rows.push([b.sNo, b.date, b.billNo, b.cust, "", "", "", "", "", b.total, b.bank, b.cash, due]);
      return;
    }
    b.items.forEach((it, idx) => {
      rows.push([
        idx === 0 ? b.sNo : "",
        idx === 0 ? b.date : "",
        idx === 0 ? b.billNo : "",
        idx === 0 ? b.cust : "",
        it.code,
        it.goods,
        it.kg,
        it.qty,
        it.price,
        it.total,
        idx === 0 ? b.bank : "",
        idx === 0 ? b.cash : "",
        idx === 0 ? due : "",
      ]);
    });
  });
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = [
    { wch: 6 }, { wch: 12 }, { wch: 14 }, { wch: 28 }, { wch: 8 },
    { wch: 22 }, { wch: 6 }, { wch: 6 }, { wch: 10 }, { wch: 12 },
    { wch: 12 }, { wch: 12 }, { wch: 12 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "SALES");
  XLSX.writeFile(wb, filename);
}
