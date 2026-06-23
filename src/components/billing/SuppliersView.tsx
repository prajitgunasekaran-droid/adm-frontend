import { Fragment, useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, Trash2, Search, Truck, PackagePlus, ChevronDown, ChevronRight } from "lucide-react";
import { useSuppliers, type Supplier, type PurchaseLine } from "@/lib/billing/suppliers";
import { useInventory } from "@/lib/billing/inventory";
import { fmt, today } from "@/lib/billing/store";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export function SuppliersView() {
  const { suppliers, purchases, addSupplier, updateSupplier, removeSupplier, addPurchase, removePurchase } = useSuppliers();
  const { items: inventory } = useInventory();
  const [q, setQ] = useState("");
  const [openSupplier, setOpenSupplier] = useState(false);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [openPurchase, setOpenPurchase] = useState(false);
  const [expand, setExpand] = useState<string | null>(null);

  // Supplier form
  const [sCode, setSCode] = useState("");
  const [sName, setSName] = useState("");
  const [sPhone, setSPhone] = useState("");
  const [sGst, setSGst] = useState("");
  const [sAddr, setSAddr] = useState("");

  const resetSupplierForm = () => {
    setSCode(""); setSName(""); setSPhone(""); setSGst(""); setSAddr(""); setEditingCode(null);
  };

  const startEdit = (s: Supplier) => {
    setEditingCode(s.code);
    setSCode(s.code); setSName(s.name); setSPhone(s.phone || "");
    setSGst(s.gst || ""); setSAddr(s.address || "");
    setOpenSupplier(true);
  };

  const submitSupplier = () => {
    if (!sName.trim() && !sCode.trim()) return toast.error("Name or code required");
    if (editingCode) {
      updateSupplier(editingCode, {
        name: sName.trim().toUpperCase(),
        phone: sPhone.trim() || undefined,
        gst: sGst.trim() || undefined,
        address: sAddr.trim() || undefined,
      });
      toast.success("Supplier updated");
    } else {
      const r = addSupplier({
        code: (sCode || sName).trim().toUpperCase(),
        name: sName.trim().toUpperCase(),
        phone: sPhone.trim() || undefined,
        gst: sGst.trim() || undefined,
        address: sAddr.trim() || undefined,
      });
      if (!r.ok) return toast.error(r.error || "Could not add");
      toast.success("Supplier added");
    }
    resetSupplierForm();
    setOpenSupplier(false);
  };

  // Smart search: name / code / phone
  const filtered = useMemo(() => {
    const n = q.trim().toUpperCase();
    if (!n) return suppliers;
    const digits = n.replace(/\D/g, "");
    return suppliers.filter((s) =>
      s.code.includes(n) ||
      s.name.toUpperCase().includes(n) ||
      (digits && (s.phone || "").replace(/\D/g, "").includes(digits)),
    );
  }, [suppliers, q]);

  // Purchase form
  const [pSup, setPSup] = useState("");
  const [pDate, setPDate] = useState(today());
  const [pInv, setPInv] = useState("");
  const [pLines, setPLines] = useState<PurchaseLine[]>([{ code: "", name: "", qty: 0, cost: 0, total: 0 }]);

  const pTotal = useMemo(() => pLines.reduce((s, l) => s + l.total, 0), [pLines]);

  const updateLine = (idx: number, patch: Partial<PurchaseLine>) => {
    setPLines((arr) => arr.map((l, i) => {
      if (i !== idx) return l;
      const next = { ...l, ...patch };
      next.total = (Number(next.qty) || 0) * (Number(next.cost) || 0);
      return next;
    }));
  };

  const pickLineItem = (idx: number, code: string) => {
    const inv = inventory.find((i) => i.code === code);
    if (!inv) { updateLine(idx, { code, name: "", cost: 0 }); return; }
    setPLines((arr) => arr.map((l, i) => i === idx ? {
      code, name: inv.name, qty: l.qty, cost: l.cost || inv.buy, total: (l.qty || 0) * (l.cost || inv.buy),
    } : l));
  };

  const submitPurchase = () => {
    if (!pSup) return toast.error("Pick a supplier");
    const valid = pLines.filter((l) => l.code && l.qty > 0);
    if (valid.length === 0) return toast.error("Add at least one item");
    addPurchase({
      date: pDate,
      supplierCode: pSup,
      invoiceNo: pInv.trim() || undefined,
      lines: valid,
      total: pTotal,
    });
    toast.success("Purchase recorded · stock updated");
    setPLines([{ code: "", name: "", qty: 0, cost: 0, total: 0 }]);
    setPInv("");
    setOpenPurchase(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, code or mobile…" className="pl-8" />
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => { resetSupplierForm(); setOpenSupplier((o) => !o); }}>
            <Plus className="w-4 h-4 mr-1.5" /> {openSupplier ? "Close" : "Add Supplier"}
          </Button>
          <Button size="sm" onClick={() => setOpenPurchase((o) => !o)} className="bg-primary">
            <PackagePlus className="w-4 h-4 mr-1.5" /> {openPurchase ? "Close" : "New Purchase / Stock In"}
          </Button>
        </div>
      </div>

      {openSupplier && (
        <Card className="p-5">
          <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium mb-4 flex items-center gap-2">
            <Truck className="w-4 h-4 text-accent" /> {editingCode ? `Edit ${editingCode}` : "New Supplier"}
          </div>
          <div className="grid md:grid-cols-3 gap-3">
            <div>
              <Label className="text-[10px] uppercase text-muted-foreground mb-1 block">Code</Label>
              <Input value={sCode} onChange={(e) => setSCode(e.target.value.toUpperCase())} disabled={!!editingCode} className="font-mono" />
            </div>
            <div className="md:col-span-2">
              <Label className="text-[10px] uppercase text-muted-foreground mb-1 block">Name</Label>
              <Input value={sName} onChange={(e) => setSName(e.target.value)} />
            </div>
            <div>
              <Label className="text-[10px] uppercase text-muted-foreground mb-1 block">Mobile</Label>
              <Input value={sPhone} onChange={(e) => setSPhone(e.target.value)} inputMode="tel" />
            </div>
            <div>
              <Label className="text-[10px] uppercase text-muted-foreground mb-1 block">GSTIN</Label>
              <Input value={sGst} onChange={(e) => setSGst(e.target.value.toUpperCase())} className="font-mono" />
            </div>
            <div>
              <Label className="text-[10px] uppercase text-muted-foreground mb-1 block">Address</Label>
              <Input value={sAddr} onChange={(e) => setSAddr(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-2 mt-4">
            <Button variant="outline" onClick={() => { resetSupplierForm(); setOpenSupplier(false); }}>Cancel</Button>
            <Button onClick={submitSupplier} className="bg-primary">Save</Button>
          </div>
        </Card>
      )}

      {openPurchase && (
        <Card className="p-5">
          <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium mb-4 flex items-center gap-2">
            <PackagePlus className="w-4 h-4 text-accent" /> New Purchase (auto Stock-In)
          </div>
          <div className="grid md:grid-cols-3 gap-3 mb-3">
            <div>
              <Label className="text-[10px] uppercase text-muted-foreground mb-1 block">Date</Label>
              <Input type="date" value={pDate} onChange={(e) => setPDate(e.target.value)} />
            </div>
            <div>
              <Label className="text-[10px] uppercase text-muted-foreground mb-1 block">Supplier</Label>
              <select value={pSup} onChange={(e) => setPSup(e.target.value)} className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm">
                <option value="">Select…</option>
                {suppliers.map((s) => <option key={s.code} value={s.code}>{s.code} — {s.name}</option>)}
              </select>
            </div>
            <div>
              <Label className="text-[10px] uppercase text-muted-foreground mb-1 block">Invoice No</Label>
              <Input value={pInv} onChange={(e) => setPInv(e.target.value)} placeholder="optional" />
            </div>
          </div>
          <div className="space-y-2">
            {pLines.map((l, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-end p-2 rounded-md bg-muted/40 border border-border/60">
                <div className="col-span-12 sm:col-span-4">
                  <Label className="text-[10px] uppercase text-muted-foreground mb-1 block">Item</Label>
                  <select value={l.code} onChange={(e) => pickLineItem(idx, e.target.value)} className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm">
                    <option value="">Select…</option>
                    {inventory.map((i) => <option key={i.code} value={i.code}>{i.code} — {i.name} ({i.kg}kg)</option>)}
                  </select>
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <Label className="text-[10px] uppercase text-muted-foreground mb-1 block">Qty</Label>
                  <Input type="number" min={0} value={l.qty || ""} onChange={(e) => updateLine(idx, { qty: Number(e.target.value) })} />
                </div>
                <div className="col-span-4 sm:col-span-3">
                  <Label className="text-[10px] uppercase text-muted-foreground mb-1 block">Cost ₹/bag</Label>
                  <Input type="number" value={l.cost || ""} onChange={(e) => updateLine(idx, { cost: Number(e.target.value) })} />
                </div>
                <div className="col-span-3 sm:col-span-2 text-right">
                  <Label className="text-[10px] uppercase text-muted-foreground mb-1 block">Total</Label>
                  <div className="text-sm font-mono h-9 flex items-center justify-end">₹{fmt(l.total)}</div>
                </div>
                <div className="col-span-1 flex justify-end">
                  <Button size="icon" variant="ghost" onClick={() => setPLines((a) => a.length === 1 ? a : a.filter((_, j) => j !== idx))} disabled={pLines.length === 1}>
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                </div>
              </div>
            ))}
            <Button size="sm" variant="outline" onClick={() => setPLines((a) => [...a, { code: "", name: "", qty: 0, cost: 0, total: 0 }])}>
              <Plus className="w-4 h-4 mr-1" /> Add Line
            </Button>
          </div>
          <div className="flex justify-end items-center gap-3 mt-4 pt-3 border-t border-border/60">
            <span className="text-xs uppercase text-muted-foreground">Total</span>
            <span className="font-serif text-2xl text-primary">₹{fmt(pTotal)}</span>
            <Button onClick={submitPurchase} className="bg-primary ml-3">Record Purchase</Button>
          </div>
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/60">
              <tr>{["", "Code", "Name", "Phone", "GSTIN", "Purchases", "Total Value", ""].map((h) => (
                <th key={h} className="px-3 py-2.5 text-left text-[11px] uppercase tracking-wider font-medium text-muted-foreground">{h}</th>
              ))}</tr>
            </thead>
            <tbody>
              {filtered.length === 0 && <tr><td colSpan={8} className="px-3 py-10 text-center text-muted-foreground italic">No suppliers</td></tr>}
              {filtered.map((s) => {
                const sp = purchases.filter((p) => p.supplierCode === s.code);
                const totVal = sp.reduce((a, p) => a + p.total, 0);
                const opened = expand === s.code;
                return (
                  <>
                    <tr key={s.code} className="border-t border-border/60 hover:bg-secondary/40">
                      <td className="px-3 py-2.5 w-8">
                        <Button size="icon" variant="ghost" onClick={() => setExpand(opened ? null : s.code)}>
                          {opened ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </Button>
                      </td>
                      <td className="px-3 py-2.5 font-mono">{s.code}</td>
                      <td className="px-3 py-2.5 font-medium">{s.name}</td>
                      <td className="px-3 py-2.5 text-xs">{s.phone || "—"}</td>
                      <td className="px-3 py-2.5 font-mono text-xs">{s.gst || "—"}</td>
                      <td className="px-3 py-2.5 tabular-nums">{sp.length}</td>
                      <td className="px-3 py-2.5 tabular-nums">₹{fmt(totVal)}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex gap-1 justify-end">
                          <Button size="sm" variant="ghost" onClick={() => startEdit(s)}>Edit</Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button size="icon" variant="ghost"><Trash2 className="w-4 h-4 text-destructive" /></Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Delete {s.name}?</AlertDialogTitle>
                                <AlertDialogDescription>Purchase history is kept but supplier card is removed.</AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={() => { removeSupplier(s.code); toast.success("Removed"); }} className="bg-destructive text-destructive-foreground">Delete</AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </td>
                    </tr>
                    {opened && (
                      <tr key={s.code + "-x"} className="bg-muted/30">
                        <td colSpan={8} className="px-3 py-3">
                          {s.address && <div className="text-xs text-muted-foreground mb-2">Addr: {s.address}</div>}
                          {sp.length === 0 ? (
                            <div className="text-xs italic text-muted-foreground">No purchases yet</div>
                          ) : (
                            <table className="w-full text-xs">
                              <thead><tr className="text-muted-foreground">{["Date", "Invoice", "Items", "Total", ""].map((h) => <th key={h} className="text-left py-1">{h}</th>)}</tr></thead>
                              <tbody>
                                {sp.map((p) => (
                                  <tr key={p.id} className="border-t border-border/60">
                                    <td className="py-1">{p.date}</td>
                                    <td className="py-1 font-mono">{p.invoiceNo || "—"}</td>
                                    <td className="py-1">{p.lines.map((l) => `${l.code}×${l.qty}`).join(", ")}</td>
                                    <td className="py-1 tabular-nums">₹{fmt(p.total)}</td>
                                    <td className="py-1 text-right">
                                      <Button size="icon" variant="ghost" onClick={() => { removePurchase(p.id); toast.success("Purchase removed · stock reverted"); }}>
                                        <Trash2 className="w-3.5 h-3.5 text-destructive" />
                                      </Button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                        </td>
                      </tr>
                    )}
                  </>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
