import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, PackagePlus, Pencil, Check, X, RotateCcw, Undo2, AlertTriangle } from "lucide-react";
import { useInventory, BASE_INVENTORY } from "@/lib/billing/inventory";
import { useStock } from "@/lib/billing/stock";
import { fmt } from "@/lib/billing/store";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export function InventoryView() {
  const { items, hidden, addItem, removeItem, updatePrices, resetOverride, restoreHidden, isOverridden, isBase } = useInventory();
  const { stock, minStock, moves, addMove, removeMove, setMin } = useStock();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [kg, setKg] = useState("");
  const [buy, setBuy] = useState("");
  const [sell, setSell] = useState("");

  const reset = () => { setCode(""); setName(""); setKg(""); setBuy(""); setSell(""); };

  const submit = () => {
    if (!code.trim() || !name.trim()) return toast.error("Code and product name required");
    const res = addItem({
      code: code.trim().toUpperCase(),
      name: name.trim().toUpperCase(),
      kg: Number(kg) || 0,
      buy: Number(buy) || 0,
      sell: Number(sell) || 0,
    });
    if (!res.ok) return toast.error(res.error || "Failed to add");
    toast.success(`Added ${code.toUpperCase()} to inventory`);
    reset();
    setOpen(false);
  };

  const hiddenBase = BASE_INVENTORY.filter((b) => hidden.includes(b.code));
  const lowStock = items.filter((i) => (stock[i.code] || 0) <= (minStock[i.code] ?? 0) && (minStock[i.code] ?? 0) > 0);
  const recentMoves = [...moves].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 15);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-xs uppercase tracking-wider text-muted-foreground">
          {items.length} active · {hiddenBase.length} hidden · {lowStock.length} low-stock
        </div>
        <Button size="sm" onClick={() => setOpen((o) => !o)} className="bg-primary">
          <PackagePlus className="w-4 h-4 mr-1.5" /> {open ? "Close" : "Add Product"}
        </Button>
      </div>

      {lowStock.length > 0 && (
        <Card className="p-3 border-destructive/40 bg-destructive/5">
          <div className="flex items-center gap-2 text-sm">
            <AlertTriangle className="w-4 h-4 text-destructive" />
            <span className="font-medium text-destructive">Low Stock:</span>
            <span className="text-muted-foreground">
              {lowStock.map((i) => `${i.code} (${stock[i.code] || 0})`).join(" · ")}
            </span>
          </div>
        </Card>
      )}

      {open && (
        <Card className="p-5">
          <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium mb-4 flex items-center gap-2">
            <Plus className="w-4 h-4 text-accent" /> New Inventory Code
          </div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div>
              <Label className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1 block">Code</Label>
              <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="e.g. M9" className="font-mono" />
            </div>
            <div className="col-span-2">
              <Label className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1 block">Product Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="MILKYRICH" />
            </div>
            <div>
              <Label className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1 block">Kg / Bag</Label>
              <Input type="number" value={kg} onChange={(e) => setKg(e.target.value)} placeholder="20" />
            </div>
            <div>
              <Label className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1 block">Buy ₹</Label>
              <Input type="number" value={buy} onChange={(e) => setBuy(e.target.value)} />
            </div>
            <div>
              <Label className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1 block">Sell ₹</Label>
              <Input type="number" value={sell} onChange={(e) => setSell(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-2 mt-4">
            <Button variant="outline" onClick={() => { reset(); setOpen(false); }}>Cancel</Button>
            <Button onClick={submit} className="bg-primary">Save Product</Button>
          </div>
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/60">
              <tr>
                {["Code", "Product", "Kg", "Buy", "Sell", "Margin", "Stock", "Min", "Quick In", "Actions"].map((h) => (
                  <th key={h} className="px-3 py-2.5 text-left text-[11px] uppercase tracking-wider font-medium text-muted-foreground">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <Row
                  key={i.code}
                  item={i}
                  stock={stock[i.code] || 0}
                  min={minStock[i.code] ?? 0}
                  isCustom={!isBase(i.code)}
                  isOverridden={isOverridden(i.code)}
                  onSave={(patch) => { updatePrices(i.code, patch); toast.success(`Updated ${i.code}`); }}
                  onRemove={() => { removeItem(i.code); toast.success(`Removed ${i.code}`); }}
                  onReset={() => { resetOverride(i.code); toast.success(`Reset ${i.code}`); }}
                  onMin={(v) => setMin(i.code, v)}
                  onStockIn={(qty, note) => {
                    addMove({ code: i.code, type: "in", qty, date: new Date().toISOString().slice(0, 10), refLabel: "Manual Stock In", note });
                    toast.success(`+${qty} added to ${i.code}`);
                  }}
                />
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="px-4 py-3 border-b border-border/60 font-serif text-lg">Recent Stock Movements</div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/60">
              <tr>{["Date", "Code", "Type", "Qty", "Ref", ""].map((h) => <th key={h} className="px-3 py-2 text-left text-[11px] uppercase font-medium text-muted-foreground">{h}</th>)}</tr>
            </thead>
            <tbody>
              {recentMoves.length === 0 && <tr><td colSpan={6} className="px-3 py-6 text-center text-muted-foreground italic">No movements yet</td></tr>}
              {recentMoves.map((m) => (
                <tr key={m.id} className="border-t border-border/60">
                  <td className="px-3 py-2">{m.date}</td>
                  <td className="px-3 py-2 font-mono">{m.code}</td>
                  <td className="px-3 py-2">
                    <Badge variant={m.type === "in" ? "default" : "destructive"}>{m.type === "in" ? "IN" : "OUT"}</Badge>
                  </td>
                  <td className="px-3 py-2 tabular-nums">{m.qty}</td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">{m.refLabel || m.ref || m.note || "—"}</td>
                  <td className="px-3 py-2 text-right">
                    {m.refLabel?.startsWith("Manual") && (
                      <Button size="icon" variant="ghost" onClick={() => removeMove(m.id)}>
                        <Trash2 className="w-3.5 h-3.5 text-destructive" />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {hiddenBase.length > 0 && (
        <Card className="p-4">
          <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium mb-3">Hidden Base Products</div>
          <div className="flex flex-wrap gap-2">
            {hiddenBase.map((b) => (
              <Button key={b.code} size="sm" variant="outline" onClick={() => { restoreHidden(b.code); toast.success(`Restored ${b.code}`); }}>
                <Undo2 className="w-3.5 h-3.5 mr-1.5" /> {b.code} — {b.name} ({b.kg}kg)
              </Button>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

function Row({
  item, stock, min, isCustom, isOverridden, onSave, onRemove, onReset, onMin, onStockIn,
}: {
  item: { code: string; name: string; kg: number; buy: number; sell: number };
  stock: number;
  min: number;
  isCustom: boolean;
  isOverridden: boolean;
  onSave: (patch: { buy?: number; sell?: number; name?: string; kg?: number }) => void;
  onRemove: () => void;
  onReset: () => void;
  onMin: (v: number) => void;
  onStockIn: (qty: number, note?: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [buy, setBuy] = useState(String(item.buy));
  const [sell, setSell] = useState(String(item.sell));
  const [name, setName] = useState(item.name);
  const [kg, setKg] = useState(String(item.kg));
  const [quickIn, setQuickIn] = useState("");
  const [minVal, setMinVal] = useState(String(min));
  useEffect(() => { setMinVal(String(min)); }, [min]);

  useEffect(() => {
    if (!editing) {
      setBuy(String(item.buy)); setSell(String(item.sell));
      setName(item.name); setKg(String(item.kg));
    }
  }, [item, editing]);

  const save = () => {
    const patch: { buy?: number; sell?: number; name?: string; kg?: number } = {};
    const nb = Number(buy), ns = Number(sell), nk = Number(kg);
    if (nb !== item.buy) patch.buy = nb;
    if (ns !== item.sell) patch.sell = ns;
    if (name.trim().toUpperCase() !== item.name) patch.name = name.trim().toUpperCase();
    if (nk !== item.kg) patch.kg = nk;
    if (Object.keys(patch).length === 0) { setEditing(false); return; }
    onSave(patch);
    setEditing(false);
  };

  const margin = item.sell - item.buy;

  return (
    <tr className="border-t border-border/60 hover:bg-secondary/40">
      <td className="px-3 py-2 font-mono">
        {item.code}
        {isCustom && <span className="ml-2 text-[9px] bg-accent/20 text-accent-foreground px-1.5 py-0.5 rounded uppercase">Custom</span>}
        {!isCustom && isOverridden && <span className="ml-2 text-[9px] bg-primary/15 text-primary px-1.5 py-0.5 rounded uppercase">Edited</span>}
      </td>
      <td className="px-3 py-2 font-medium">
        {editing ? <Input value={name} onChange={(e) => setName(e.target.value)} className="h-8" /> : item.name}
      </td>
      <td className="px-3 py-2 tabular-nums">
        {editing ? <Input type="number" value={kg} onChange={(e) => setKg(e.target.value)} className="h-8 w-20" /> : `${item.kg} kg`}
      </td>
      <td className="px-3 py-2 tabular-nums">
        {editing ? <Input type="number" value={buy} onChange={(e) => setBuy(e.target.value)} className="h-8 w-24" /> : `₹${fmt(item.buy)}`}
      </td>
      <td className="px-3 py-2 tabular-nums font-medium">
        {editing ? <Input type="number" value={sell} onChange={(e) => setSell(e.target.value)} className="h-8 w-24" /> : `₹${fmt(item.sell)}`}
      </td>
      <td className={`px-3 py-2 tabular-nums ${margin >= 0 ? "text-success" : "text-destructive"}`}>
        {margin >= 0 ? "+" : ""}₹{fmt(margin)}
      </td>
      <td className={`px-3 py-2 tabular-nums font-semibold ${stock <= min && min > 0 ? "text-destructive" : ""}`}>
        {stock}
      </td>
      <td className="px-3 py-2 tabular-nums">
        <Input
          type="number"
          value={minVal}
          onChange={(e) => setMinVal(e.target.value)}
          onBlur={() => { const v = Number(minVal) || 0; if (v !== min) onMin(v); }}
          className="h-8 w-16"
        />
      </td>
      <td className="px-3 py-2">
        <div className="flex gap-1">
          <Input
            type="number"
            value={quickIn}
            onChange={(e) => setQuickIn(e.target.value)}
            placeholder="0"
            className="h-8 w-16"
          />
          <Button size="sm" variant="outline" onClick={() => {
            const n = Number(quickIn) || 0;
            if (n <= 0) return;
            onStockIn(n);
            setQuickIn("");
          }}><Plus className="w-3 h-3" /></Button>
        </div>
      </td>
      <td className="px-3 py-2">

        <div className="flex gap-1 justify-end">
          {editing ? (
            <>
              <Button size="icon" variant="ghost" onClick={save} title="Save"><Check className="w-4 h-4 text-success" /></Button>
              <Button size="icon" variant="ghost" onClick={() => setEditing(false)} title="Cancel"><X className="w-4 h-4" /></Button>
            </>
          ) : (
            <>
              <Button size="icon" variant="ghost" onClick={() => setEditing(true)} title="Edit"><Pencil className="w-4 h-4" /></Button>
              {!isCustom && isOverridden && (
                <Button size="icon" variant="ghost" onClick={onReset} title="Reset to default"><RotateCcw className="w-4 h-4" /></Button>
              )}
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button size="icon" variant="ghost" title="Remove"><Trash2 className="w-4 h-4 text-destructive" /></Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Remove {item.code} — {item.name}?</AlertDialogTitle>
                    <AlertDialogDescription>
                      {isCustom ? "This custom product will be deleted." : "This base product will be hidden from the inventory. You can restore it later."}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={onRemove} className="bg-destructive text-destructive-foreground">Remove</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </>
          )}
        </div>
      </td>
    </tr>
  );
}
