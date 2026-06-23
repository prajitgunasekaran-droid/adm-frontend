import { Card } from "@/components/ui/card";
import type { Bill } from "@/lib/billing/types";
import { findItem } from "@/lib/billing/inventory";
import { fmt } from "@/lib/billing/store";

export function ProfitSummary({ bills }: { bills: Bill[] }) {
  let revenue = 0;
  let cost = 0;
  let bags = 0;
  let kgTotal = 0;
  const byProduct = new Map<string, { name: string; qty: number; revenue: number; cost: number }>();

  bills.forEach((b) =>
    b.items.forEach((it) => {
      const inv = findItem(it.code);
      const buy = inv?.buy ?? 0;
      revenue += it.total;
      cost += buy * it.qty;
      bags += it.qty;
      kgTotal += it.kg * it.qty;
      const cur = byProduct.get(it.code) ?? { name: it.goods, qty: 0, revenue: 0, cost: 0 };
      cur.qty += it.qty;
      cur.revenue += it.total;
      cur.cost += buy * it.qty;
      byProduct.set(it.code, cur);
    }),
  );

  const tons = kgTotal / 1000;
  const profit = revenue - cost;
  const perTon = tons > 0 ? profit / tons : 0;

  const tile = (label: string, value: string, tone?: "good" | "bad") => (
    <Card className="p-4">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">{label}</div>
      <div className={`font-serif text-2xl mt-1 ${tone === "good" ? "text-success" : tone === "bad" ? "text-destructive" : "text-primary"}`}>{value}</div>
    </Card>
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
        {tile("Total Revenue", `₹${fmt(revenue)}`)}
        {tile("Purchase Cost", `₹${fmt(cost)}`)}
        {tile("Gross Profit", `₹${fmt(profit)}`, profit >= 0 ? "good" : "bad")}
        {tile("Tons Sold", tons.toFixed(2))}
        {tile("Profit / Ton", `₹${fmt(perTon)}`, perTon >= 0 ? "good" : "bad")}
      </div>

      <Card className="overflow-hidden">
        <div className="px-4 py-3 border-b border-border/60 flex items-center justify-between">
          <div className="font-serif text-lg">Product-wise Profitability</div>
          <div className="text-xs text-muted-foreground">{bags} bags · {tons.toFixed(2)} tons</div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/60">
              <tr>
                {["Code", "Product", "Bags Sold", "Revenue", "Cost", "Profit", "Margin %"].map((h) => (
                  <th key={h} className="px-4 py-2.5 text-left text-[11px] uppercase tracking-wider font-medium text-muted-foreground">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...byProduct.entries()].length === 0 && (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-muted-foreground italic">No sales recorded yet</td></tr>
              )}
              {[...byProduct.entries()]
                .sort((a, b) => (b[1].revenue - b[1].cost) - (a[1].revenue - a[1].cost))
                .map(([code, p]) => {
                  const pf = p.revenue - p.cost;
                  const margin = p.revenue > 0 ? (pf / p.revenue) * 100 : 0;
                  return (
                    <tr key={code} className="border-t border-border/60 hover:bg-secondary/50">
                      <td className="px-4 py-2.5 font-mono">{code}</td>
                      <td className="px-4 py-2.5 font-medium">{p.name}</td>
                      <td className="px-4 py-2.5 tabular-nums">{p.qty}</td>
                      <td className="px-4 py-2.5 tabular-nums">₹{fmt(p.revenue)}</td>
                      <td className="px-4 py-2.5 tabular-nums">₹{fmt(p.cost)}</td>
                      <td className={`px-4 py-2.5 tabular-nums font-medium ${pf >= 0 ? "text-success" : "text-destructive"}`}>₹{fmt(pf)}</td>
                      <td className="px-4 py-2.5 tabular-nums">{margin.toFixed(1)}%</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
