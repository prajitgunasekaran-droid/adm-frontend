import { useEffect, useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, Trash2, FileCheck, Printer, Receipt, AlertCircle, MessageCircle } from "lucide-react";
import { shareBillImageViaWhatsApp } from "@/lib/billing/whatsapp-image";
import { useInventory } from "@/lib/billing/inventory";
import type { Bill, BillItem } from "@/lib/billing/types";
import { fmt, genBillNo, today } from "@/lib/billing/store";
import { CustomerAutocomplete, type CustomerSuggestion } from "./CustomerAutocomplete";
import { useCustomers } from "@/lib/billing/customers";
import { customerStats } from "@/lib/billing/credit";
import { toast } from "sonner";

type Props = {
  ctr: number;
  customers: string[];
  allBills: Bill[];
  initial?: Bill;
  onSave: (b: Omit<Bill, "sNo" | "id">) => Bill;
  onUpdate?: (id: string, patch: Partial<Bill>) => void;
  onAfterSave?: (b: Bill) => void;
  onPrint?: (b: Bill, format: "a4" | "thermal") => void;
  onCancelEdit?: () => void;
};

const emptyItem = (): BillItem => ({ code: "", goods: "", kg: 0, qty: 0, price: 0, total: 0 });

export function NewBill({ ctr, customers, allBills, initial, onSave, onUpdate, onAfterSave, onPrint, onCancelEdit }: Props) {
  const { items: INVENTORY, findItem } = useInventory();
  const cs = useCustomers();
  const editing = !!initial;
  const [date, setDate] = useState(initial?.date ?? today());
  const [billNo, setBillNo] = useState(initial?.billNo ?? genBillNo(ctr));
  const [cust, setCust] = useState(initial?.cust ?? "");
  const [custCode, setCustCode] = useState(initial?.custCode ?? "");
  const [custPhone, setCustPhone] = useState(initial?.custPhone ?? "");
  const [items, setItems] = useState<BillItem[]>(initial?.items?.length ? initial.items : [emptyItem()]);
  const [bank, setBank] = useState<string>(initial ? String(initial.bank) : "");
  const [cash, setCash] = useState<string>(initial ? String(initial.cash) : "");

  const total = useMemo(() => items.reduce((s, i) => s + (i.total || 0), 0), [items]);
  const due = Math.max(0, total - (Number(bank) || 0) - (Number(cash) || 0));

  // Auto-fill any of the three customer fields when another one matches a saved customer
  useEffect(() => {
    if (!cs.ready) return;
    let match = cs.findByName(cust);
    if (!match && custCode) match = cs.findByCode(custCode);
    if (!match && custPhone) match = cs.findByPhone(custPhone);
    if (!match) return;
    if (!cust && match.name) setCust(match.name);
    if (!custCode && match.code) setCustCode(match.code);
    if (!custPhone && match.phone) setCustPhone(match.phone);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cust, custCode, custPhone, cs.ready]);

  const existingOutstanding = useMemo(() => {
    if (!cust) return 0;
    const c = cs.findByName(cust) || (custCode ? cs.findByCode(custCode) : undefined);
    if (!c) return 0;
    const st = customerStats(c, allBills.filter((b) => !initial || b.id !== initial.id), cs.payments);
    return st.outstanding;
  }, [cust, custCode, cs, allBills, initial]);

  const updateItem = (idx: number, patch: Partial<BillItem>) => {
    setItems((arr) =>
      arr.map((it, i) => {
        if (i !== idx) return it;
        const next = { ...it, ...patch };
        next.total = (Number(next.qty) || 0) * (Number(next.price) || 0);
        return next;
      }),
    );
  };

  const selectCode = (idx: number, code: string) => {
    const inv = findItem(code);
    if (!inv) { updateItem(idx, { code, goods: "", kg: 0, price: 0 }); return; }
    setItems((arr) =>
      arr.map((it, i) => {
        if (i !== idx) return it;
        const qty = Number(it.qty) || 0;
        return { code, goods: inv.name, kg: inv.kg, qty, price: inv.sell, total: qty * inv.sell };
      }),
    );
  };

  const addItem = () => setItems((a) => [...a, emptyItem()]);
  const removeItem = (i: number) => setItems((a) => (a.length === 1 ? a : a.filter((_, j) => j !== i)));

  const submit = (action?: "a4" | "thermal" | "whatsapp") => {
    if (!cust.trim()) return toast.error("Enter customer name");
    if (!billNo.trim()) return toast.error("Enter Sale Bill No");
    const validItems = items.filter((i) => i.code && i.qty > 0);
    if (validItems.length === 0) return toast.error("Add at least one item with quantity");
    const payload: Omit<Bill, "sNo" | "id"> = {
      date,
      billNo: billNo.trim(),
      cust: cust.trim().toUpperCase(),
      custCode: custCode.trim().toUpperCase() || undefined,
      custPhone: custPhone.trim() || undefined,
      items: validItems,
      total,
      bank: Number(bank) || 0,
      cash: Number(cash) || 0,
    };
    let result: Bill;
    if (editing && initial && onUpdate) {
      onUpdate(initial.id, payload);
      toast.success(`Bill ${billNo} updated`);
      result = { ...initial, ...payload };
    } else {
      result = onSave(payload);
      toast.success(`Bill ${result.billNo} recorded`);
    }
    // Auto-save customer to master so future bills auto-recognize them
    cs.upsertFromBill({ name: payload.cust, code: payload.custCode, phone: payload.custPhone });

    if (action === "a4" || action === "thermal") {
      if (onPrint) onPrint(result, action);
    } else if (action === "whatsapp") {
      if (!custPhone.trim()) {
        toast.error("Enter customer phone number to share via WhatsApp");
      } else {
        toast.message("Opening WhatsApp & generating invoice image…");
        shareBillImageViaWhatsApp(result, custPhone).then((r) => {
          if (!r.ok) toast.error(r.error || "Could not generate invoice image");
          else if (r.downloadedAs)
            toast.success(`Invoice image downloaded (${r.downloadedAs}) — attach it in the WhatsApp window that opened`);
          else toast.success("Invoice shared via WhatsApp ✓");
        });
      }
      onAfterSave?.(result);
    } else {
      onAfterSave?.(result);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium mb-4 flex items-center gap-2">
          <FileCheck className="w-4 h-4 text-accent" /> Bill Details
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">Date</Label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">
              Sale Bill No
              <span className="ml-1 text-[10px] bg-muted text-muted-foreground px-1.5 py-0.5 rounded">Auto + Manual</span>
            </Label>
            <div className="flex gap-2">
              <Input value={billNo} onChange={(e) => setBillNo(e.target.value)} className="font-mono" placeholder="ADM0001..." list="bill-no-suggestions" />
              <Button type="button" variant="outline" size="sm" onClick={() => setBillNo(genBillNo(ctr))} title="Generate next bill number">
                Auto
              </Button>
            </div>
            <datalist id="bill-no-suggestions">
              <option value={genBillNo(ctr)} />
              {allBills.slice(-5).map((b) => <option key={b.id} value={b.billNo} />)}
            </datalist>
          </div>

          <div className="md:col-span-2">
            <CustomerAutocomplete
              value={cust}
              onChange={setCust}
              onPick={(c) => {
                setCust(c.name);
                if (c.code) setCustCode(c.code);
                if (c.phone) setCustPhone(c.phone);
              }}
              suggestions={[
                ...cs.customers.map((c) => ({ name: c.name, code: c.code, phone: c.phone })),
                ...customers.map((n) => ({ name: n })),
              ] as CustomerSuggestion[]}
            />
          </div>
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">
              Customer Code <span className="text-[10px] text-muted-foreground/70">(optional)</span>
            </Label>
            <Input value={custCode} onChange={(e) => setCustCode(e.target.value.toUpperCase())} placeholder="auto from master" className="font-mono" />
          </div>
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">
              Phone <span className="text-[10px] text-muted-foreground/70">(optional)</span>
            </Label>
            <Input value={custPhone} onChange={(e) => setCustPhone(e.target.value)} placeholder="auto from master" />
          </div>
        </div>
        {existingOutstanding > 0 && (
          <div className="mt-4 flex items-center gap-2 p-3 rounded-md border border-destructive/40 bg-destructive/5">
            <AlertCircle className="w-4 h-4 text-destructive" />
            <span className="text-sm">
              Previous outstanding for <strong>{cust}</strong>: <strong className="text-destructive">₹{fmt(existingOutstanding)}</strong>
            </span>
          </div>
        )}
      </Card>

      <Card className="p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">Line Items</div>
          <Button size="sm" variant="outline" onClick={addItem}><Plus className="w-4 h-4 mr-1" /> Add Item</Button>
        </div>
        <div className="space-y-3">
          {items.map((it, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-end p-3 rounded-md bg-muted/40 border border-border/60">
              <div className="col-span-12 sm:col-span-3">
                <Label className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1 block">Code</Label>
                <select value={it.code} onChange={(e) => selectCode(idx, e.target.value)} className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm">
                  <option value="">Select...</option>
                  {INVENTORY.map((i) => (
                    <option key={i.code} value={i.code}>{i.code} — {i.name} ({i.kg}kg)</option>
                  ))}
                </select>
              </div>
              <div className="col-span-6 sm:col-span-3">
                <Label className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1 block">Goods</Label>
                <Input value={it.goods} readOnly className="bg-muted/60" />
              </div>
              <div className="col-span-3 sm:col-span-1">
                <Label className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1 block">Kg</Label>
                <Input value={it.kg || ""} readOnly className="bg-muted/60" />
              </div>
              <div className="col-span-3 sm:col-span-1">
                <Label className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1 block">Qty</Label>
                <Input type="number" min={0} value={it.qty || ""} onChange={(e) => updateItem(idx, { qty: Number(e.target.value) })} />
              </div>
              <div className="col-span-6 sm:col-span-2">
                <Label className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1 block">Price ₹</Label>
                <Input type="number" value={it.price || ""} onChange={(e) => updateItem(idx, { price: Number(e.target.value) })} />
              </div>
              <div className="col-span-5 sm:col-span-1 text-right">
                <Label className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1 block">Total</Label>
                <div className="text-sm font-semibold font-mono h-9 flex items-center justify-end">₹{fmt(it.total)}</div>
              </div>
              <div className="col-span-1 flex justify-end">
                <Button size="icon" variant="ghost" onClick={() => removeItem(idx)} disabled={items.length === 1}>
                  <Trash2 className="w-4 h-4 text-destructive" />
                </Button>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4 flex justify-end items-center gap-3 pt-3 border-t border-border/60">
          <span className="text-xs uppercase tracking-wider text-muted-foreground">Subtotal</span>
          <span className="font-serif text-2xl text-primary">₹{fmt(total)}</span>
        </div>
      </Card>

      <Card className="p-5">
        <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium mb-4">Payment</div>
        <div className="grid md:grid-cols-3 gap-4">
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">Bank Paid (₹)</Label>
            <Input type="number" value={bank} onChange={(e) => setBank(e.target.value)} placeholder="0" />
          </div>
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">Cash Paid (₹)</Label>
            <Input type="number" value={cash} onChange={(e) => setCash(e.target.value)} placeholder="0" />
          </div>
          <div className={`rounded-md p-3 border ${due > 0 ? "border-destructive/40 bg-destructive/5" : "border-success/40 bg-success/5"}`}>
            <div className="text-xs uppercase tracking-wider text-muted-foreground">Balance Due</div>
            <div className={`text-xl font-serif ${due > 0 ? "text-destructive" : "text-success"}`}>₹{fmt(due)}</div>
          </div>
        </div>
      </Card>

      <div className="flex flex-wrap gap-2 justify-end">
        {editing && onCancelEdit && (<Button variant="outline" onClick={onCancelEdit}>Cancel</Button>)}
        <Button variant="outline" onClick={() => submit("a4")}><Printer className="w-4 h-4 mr-2" /> Save & Print A4</Button>
        <Button variant="outline" onClick={() => submit("thermal")}><Receipt className="w-4 h-4 mr-2" /> Save & Print Thermal</Button>
        <Button variant="outline" onClick={() => submit("whatsapp")} className="border-success/40 text-success hover:bg-success/10">
          <MessageCircle className="w-4 h-4 mr-2" /> Send via WhatsApp
        </Button>
        <Button onClick={() => submit()} className="bg-primary">{editing ? "Update Bill" : "Record Bill"}</Button>
      </div>
    </div>
  );
}
