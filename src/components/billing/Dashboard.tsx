import { useMemo } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { Bill } from "@/lib/billing/types";
import { useCustomers } from "@/lib/billing/customers";
import { useSuppliers } from "@/lib/billing/suppliers";
import { useStock } from "@/lib/billing/stock";
import { customerStats } from "@/lib/billing/credit";
import { fmt, today } from "@/lib/billing/store";
import { useInventory } from "@/lib/billing/inventory";
import { Crown, AlertTriangle, Package, Truck, MessageCircle } from "lucide-react";

export function Dashboard({ bills }: { bills: Bill[] }) {
  const { customers, payments } = useCustomers();
  const { items: inventory } = useInventory();
  const { stock, minStock, moves } = useStock();
  const { suppliers, purchases } = useSuppliers();
  const buyMap = useMemo(() => {
    const m = new Map<string, number>();
    inventory.forEach((i) => m.set(i.code, i.buy));
    return m;
  }, [inventory]);

  const stats = useMemo(() => {
    const t = today();
    const now = new Date();
    const month = now.getMonth(), year = now.getFullYear();
    let dayTotal = 0, monthTotal = 0, yearTotal = 0;
    let dayBills = 0, monthBills = 0, yearBills = 0;
    bills.forEach((b) => {
      const d = new Date(b.date);
      if (b.date === t) { dayTotal += b.total; dayBills++; }
      if (d.getMonth() === month && d.getFullYear() === year) { monthTotal += b.total; monthBills++; }
      if (d.getFullYear() === year) { yearTotal += b.total; yearBills++; }
    });
    return { dayTotal, monthTotal, yearTotal, dayBills, monthBills, yearBills };
  }, [bills]);

  const topGoods = useMemo(() => {
    const m = new Map<string, { code: string; name: string; kg: number; qty: number; revenue: number }>();
    bills.forEach((b) => b.items.forEach((it) => {
      const cur = m.get(it.code) || { code: it.code, name: it.goods, kg: it.kg, qty: 0, revenue: 0 };
      cur.qty += it.qty;
      cur.revenue += it.total;
      m.set(it.code, cur);
    }));
    return [...m.values()].sort((a, b) => b.qty - a.qty).slice(0, 10);
  }, [bills]);

  const topCustomers = useMemo(() => {
    // Group bills by customer key (custCode if present else name uppercase)
    const m = new Map<string, { key: string; name: string; phone?: string; code?: string; bills: number; revenue: number; due: number }>();
    bills.forEach((b) => {
      const key = (b.custCode || b.cust).trim().toUpperCase();
      const cust = customers.find((c) =>
        (b.custCode && c.code === b.custCode.toUpperCase()) ||
        c.name.trim().toUpperCase() === b.cust.trim().toUpperCase(),
      );
      const cur = m.get(key) || { key, name: b.cust, phone: cust?.phone || b.custPhone, code: cust?.code || b.custCode, bills: 0, revenue: 0, due: 0 };
      cur.bills++;
      cur.revenue += b.total;
      cur.due += Math.max(0, b.total - b.bank - b.cash);
      m.set(key, cur);
    });
    return [...m.values()].sort((a, b) => b.bills - a.bills).slice(0, 10);
  }, [bills, customers]);

  const highValue = useMemo(() => {
    const m = new Map<string, { key: string; name: string; code?: string; phone?: string; turnover: number; profit: number; bills: number }>();
    bills.forEach((b) => {
      const key = (b.custCode || b.cust).trim().toUpperCase();
      const cust = customers.find((c) =>
        (b.custCode && c.code === b.custCode.toUpperCase()) ||
        c.name.trim().toUpperCase() === b.cust.trim().toUpperCase(),
      );
      const cur = m.get(key) || { key, name: b.cust, code: cust?.code || b.custCode, phone: cust?.phone || b.custPhone, turnover: 0, profit: 0, bills: 0 };
      cur.bills++;
      cur.turnover += b.total;
      b.items.forEach((it) => {
        const buy = buyMap.get(it.code) ?? 0;
        if (buy > 0) cur.profit += (it.price - buy) * it.qty;
      });
      m.set(key, cur);
    });
    // Rank by combined score (profit weighted 2x + turnover) — both matter
    return [...m.values()]
      .map((r) => ({ ...r, score: r.profit * 2 + r.turnover }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
  }, [bills, customers, buyMap]);

  const outstandingRows = useMemo(() => {
    return customers
      .map((c) => ({ c, st: customerStats(c, bills, payments) }))
      .filter((r) => r.st.outstanding > 0)
      .sort((a, b) => b.st.outstanding - a.st.outstanding)
      .slice(0, 10);
  }, [customers, bills, payments]);

  const totalOutstanding = outstandingRows.reduce((s, r) => s + r.st.outstanding, 0);
  const totalProfit = highValue.reduce((s, r) => s + r.profit, 0);

  // Stock value
  const stockValue = inventory.reduce((s, i) => s + (stock[i.code] || 0) * i.buy, 0);
  const lowStockItems = inventory.filter((i) => (minStock[i.code] ?? 0) > 0 && (stock[i.code] || 0) <= (minStock[i.code] ?? 0));

  // Recent purchases (last 5)
  const recentPurchases = [...purchases].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 5);

  // WhatsApp share log
  const waLog: { billNo: string; cust: string; at: number }[] = (() => {
    try { return JSON.parse(localStorage.getItem("adm_wa_log_v1") || "[]"); } catch { return []; }
  })();
  const recentWa = waLog.slice(-5).reverse();

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Tile label="Today's Sales" value={`₹${fmt(stats.dayTotal)}`} sub={`${stats.dayBills} bill${stats.dayBills !== 1 ? "s" : ""}`} />
        <Tile label="This Month" value={`₹${fmt(stats.monthTotal)}`} sub={`${stats.monthBills} bills`} />
        <Tile label="Outstanding Credit" value={`₹${fmt(totalOutstanding)}`} accent="destructive" sub={`${outstandingRows.length} customer${outstandingRows.length !== 1 ? "s" : ""}`} />
        <Tile label="Current Stock Value" value={`₹${fmt(stockValue)}`} sub={`${inventory.length} SKUs · ${moves.length} moves`} />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="overflow-hidden">
          <div className="px-4 py-3 border-b border-border/60 flex items-center gap-2 bg-destructive/5">
            <AlertTriangle className="w-4 h-4 text-destructive" />
            <div className="font-serif text-lg">Low Inventory</div>
            <span className="ml-auto text-xs text-muted-foreground">{lowStockItems.length} item{lowStockItems.length !== 1 ? "s" : ""}</span>
          </div>
          <div className="p-3 space-y-1.5 text-sm max-h-56 overflow-auto">
            {lowStockItems.length === 0 && <div className="text-xs italic text-muted-foreground">All stocked above min levels</div>}
            {lowStockItems.map((i) => (
              <div key={i.code} className="flex justify-between border-b border-border/40 py-1">
                <span><span className="font-mono text-xs mr-2">{i.code}</span>{i.name}</span>
                <Badge variant="destructive">{stock[i.code] || 0} / min {minStock[i.code]}</Badge>
              </div>
            ))}
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="px-4 py-3 border-b border-border/60 flex items-center gap-2">
            <Truck className="w-4 h-4 text-primary" />
            <div className="font-serif text-lg">Recent Purchases</div>
          </div>
          <div className="p-3 space-y-1.5 text-sm max-h-56 overflow-auto">
            {recentPurchases.length === 0 && <div className="text-xs italic text-muted-foreground">No purchases yet</div>}
            {recentPurchases.map((p) => {
              const sup = suppliers.find((s) => s.code === p.supplierCode);
              return (
                <div key={p.id} className="flex justify-between border-b border-border/40 py-1">
                  <span>{p.date} · {sup?.name || p.supplierCode}</span>
                  <span className="font-mono">₹{fmt(p.total)}</span>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="px-4 py-3 border-b border-border/60 flex items-center gap-2">
            <MessageCircle className="w-4 h-4 text-success" />
            <div className="font-serif text-lg">WhatsApp Reports</div>
          </div>
          <div className="p-3 space-y-1.5 text-sm max-h-56 overflow-auto">
            {recentWa.length === 0 && <div className="text-xs italic text-muted-foreground">No bills shared yet</div>}
            {recentWa.map((w, i) => (
              <div key={i} className="flex justify-between border-b border-border/40 py-1">
                <span><span className="font-mono text-xs mr-2">{w.billNo}</span>{w.cust}</span>
                <span className="text-xs text-muted-foreground">{new Date(w.at).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="px-4 py-3 border-b border-border/60 flex items-center gap-2">
          <Package className="w-4 h-4 text-primary" />
          <div className="font-serif text-lg">Top Selling Products</div>
          <span className="ml-auto text-xs text-muted-foreground">aggregated qty across all bills</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/60">
              <tr>{["#", "Code", "Product", "Bags Sold", "Revenue"].map((h) => <th key={h} className="px-3 py-2 text-left text-[11px] uppercase font-medium text-muted-foreground">{h}</th>)}</tr>
            </thead>
            <tbody>
              {topGoods.length === 0 && <tr><td colSpan={5} className="px-3 py-6 text-center text-muted-foreground italic">No sales yet</td></tr>}
              {topGoods.slice(0, 5).map((g, i) => (
                <tr key={g.code} className="border-t border-border/60">
                  <td className="px-3 py-2 text-xs text-muted-foreground">{i + 1}</td>
                  <td className="px-3 py-2 font-mono text-xs">{g.code}</td>
                  <td className="px-3 py-2">{g.name} <span className="text-xs text-muted-foreground">{g.kg}kg</span></td>
                  <td className="px-3 py-2 tabular-nums font-semibold">{g.qty}</td>
                  <td className="px-3 py-2 tabular-nums">₹{fmt(g.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>


      <Card className="overflow-hidden border-accent/40">
        <div className="px-4 py-3 border-b border-border/60 flex items-center justify-between bg-accent/10">
          <div className="font-serif text-lg flex items-center gap-2"><Crown className="w-4 h-4 text-accent" /> High Value Customers</div>
          <span className="text-xs text-muted-foreground">ranked by profit + turnover · total profit ₹{fmt(totalProfit)}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/60">
              <tr>{["#", "Customer", "Code", "Phone", "Bills", "Turnover", "Profit"].map((h) => <th key={h} className="px-3 py-2 text-left text-[11px] uppercase font-medium text-muted-foreground">{h}</th>)}</tr>
            </thead>
            <tbody>
              {highValue.length === 0 && <tr><td colSpan={7} className="px-3 py-8 text-center text-muted-foreground italic">No sales yet</td></tr>}
              {highValue.map((c, i) => (
                <tr key={c.key} className={`border-t border-border/60 ${i < 3 ? "bg-accent/5" : ""}`}>
                  <td className="px-3 py-2 text-xs">{i < 3 ? <Crown className="w-3.5 h-3.5 text-accent inline" /> : <span className="text-muted-foreground">{i + 1}</span>}</td>
                  <td className="px-3 py-2 font-medium">{c.name}</td>
                  <td className="px-3 py-2 font-mono text-xs">{c.code || "—"}</td>
                  <td className="px-3 py-2 text-xs">{c.phone || "—"}</td>
                  <td className="px-3 py-2 tabular-nums">{c.bills}</td>
                  <td className="px-3 py-2 tabular-nums">₹{fmt(c.turnover)}</td>
                  <td className="px-3 py-2 tabular-nums font-semibold text-success">₹{fmt(c.profit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid lg:grid-cols-2 gap-4">
        <Card className="overflow-hidden">
          <div className="px-4 py-3 border-b border-border/60 flex items-center justify-between">
            <div className="font-serif text-lg">Top Selling Goods</div>
            <span className="text-xs text-muted-foreground">by quantity</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/60">
                <tr>{["#", "Code", "Product", "Bags", "Revenue"].map((h) => <th key={h} className="px-3 py-2 text-left text-[11px] uppercase font-medium text-muted-foreground">{h}</th>)}</tr>
              </thead>
              <tbody>
                {topGoods.length === 0 && <tr><td colSpan={5} className="px-3 py-8 text-center text-muted-foreground italic">No sales yet</td></tr>}
                {topGoods.map((g, i) => (
                  <tr key={g.code} className="border-t border-border/60">
                    <td className="px-3 py-2 text-xs text-muted-foreground">{i + 1}</td>
                    <td className="px-3 py-2 font-mono text-xs">{g.code}</td>
                    <td className="px-3 py-2">{g.name} <span className="text-xs text-muted-foreground">{g.kg}kg</span></td>
                    <td className="px-3 py-2 tabular-nums">{g.qty}</td>
                    <td className="px-3 py-2 tabular-nums">₹{fmt(g.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="px-4 py-3 border-b border-border/60 flex items-center justify-between">
            <div className="font-serif text-lg">Repeated Customers</div>
            <span className="text-xs text-muted-foreground">by bill count</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/60">
                <tr>{["#", "Customer", "Code", "Phone", "Bills", "Revenue", "Due"].map((h) => <th key={h} className="px-3 py-2 text-left text-[11px] uppercase font-medium text-muted-foreground">{h}</th>)}</tr>
              </thead>
              <tbody>
                {topCustomers.length === 0 && <tr><td colSpan={7} className="px-3 py-8 text-center text-muted-foreground italic">No bills yet</td></tr>}
                {topCustomers.map((c, i) => (
                  <tr key={c.key} className="border-t border-border/60">
                    <td className="px-3 py-2 text-xs text-muted-foreground">{i + 1}</td>
                    <td className="px-3 py-2 font-medium">{c.name}</td>
                    <td className="px-3 py-2 font-mono text-xs">{c.code || "—"}</td>
                    <td className="px-3 py-2 text-xs">{c.phone || "—"}</td>
                    <td className="px-3 py-2 tabular-nums">{c.bills}</td>
                    <td className="px-3 py-2 tabular-nums">₹{fmt(c.revenue)}</td>
                    <td className="px-3 py-2 tabular-nums">{c.due > 0 ? <Badge variant="destructive">₹{fmt(c.due)}</Badge> : <span className="text-success text-xs">Paid</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="px-4 py-3 border-b border-border/60 flex items-center justify-between">
          <div className="font-serif text-lg">Outstanding (Creditors)</div>
          <span className="text-xs text-muted-foreground">incl. opening balance & payment ledger</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/60">
              <tr>{["Code", "Customer", "Phone", "Bills", "Sales", "Opening", "Paid", "Outstanding"].map((h) => <th key={h} className="px-3 py-2 text-left text-[11px] uppercase font-medium text-muted-foreground">{h}</th>)}</tr>
            </thead>
            <tbody>
              {outstandingRows.length === 0 && <tr><td colSpan={8} className="px-3 py-8 text-center text-muted-foreground italic">All clear — no outstanding balances</td></tr>}
              {outstandingRows.map(({ c, st }) => (
                <tr key={c.code} className="border-t border-border/60 bg-destructive/5">
                  <td className="px-3 py-2 font-mono text-xs">{c.code}</td>
                  <td className="px-3 py-2 font-medium">{c.name}</td>
                  <td className="px-3 py-2 text-xs">{c.phone || "—"}</td>
                  <td className="px-3 py-2 tabular-nums">{st.billCount}</td>
                  <td className="px-3 py-2 tabular-nums">₹{fmt(st.totalSales)}</td>
                  <td className="px-3 py-2 tabular-nums">₹{fmt(st.opening)}</td>
                  <td className="px-3 py-2 tabular-nums">₹{fmt(st.totalPaidInBill + st.paidLedger)}</td>
                  <td className="px-3 py-2 tabular-nums"><Badge variant="destructive">₹{fmt(st.outstanding)}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function Tile({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: "destructive" | "success" }) {
  const color = accent === "destructive" ? "text-destructive" : accent === "success" ? "text-success" : "text-primary";
  return (
    <Card className="p-3">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">{label}</div>
      <div className={`font-serif text-xl mt-1 ${color}`}>{value}</div>
      {sub && <div className="text-[10px] text-muted-foreground mt-0.5">{sub}</div>}
    </Card>
  );
}
