import { useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Plus, Trash2, Pencil, IndianRupee, Search } from "lucide-react";
import { useCustomers, type Customer } from "@/lib/billing/customers";
import { customerStats } from "@/lib/billing/credit";
import type { Bill } from "@/lib/billing/types";
import { fmt, today } from "@/lib/billing/store";
import { toast } from "sonner";

export function CustomersView({ bills }: { bills: Bill[] }) {
  const cs = useCustomers();
  const [q, setQ] = useState("");

  const rows = useMemo(() => {
    const list = cs.customers.map((c) => ({ c, st: customerStats(c, bills, cs.payments) }));
    const qq = q.trim().toLowerCase();
    return qq
      ? list.filter(({ c }) =>
          c.name.toLowerCase().includes(qq) ||
          c.code.toLowerCase().includes(qq) ||
          (c.phone || "").toLowerCase().includes(qq),
        )
      : list;
  }, [cs.customers, cs.payments, bills, q]);

  const totalOutstanding = rows.reduce((s, r) => s + Math.max(0, r.st.outstanding), 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Tile label="Customers" value={String(cs.customers.length)} />
        <Tile label="Total Outstanding" value={`₹${fmt(totalOutstanding)}`} accent="destructive" />
        <Tile label="Payments Logged" value={String(cs.payments.length)} />
        <Tile label="Bills On File" value={String(bills.length)} />
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-3 items-end justify-between">
          <div className="flex-1 min-w-[220px]">
            <Label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">Search</Label>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, code, phone..." className="pl-8" />
            </div>
          </div>
          <CustomerForm onSave={(c) => {
            const res = cs.addCustomer(c);
            if (!res.ok) toast.error(res.error || "Failed"); else toast.success("Customer added");
            return res.ok;
          }} />
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/60">
              <tr>
                {["Code", "Name", "Phone", "Bills", "Sales", "Opening", "Paid", "Outstanding", ""].map((h) => (
                  <th key={h} className="px-3 py-2.5 text-left text-[11px] uppercase tracking-wider font-medium text-muted-foreground whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr><td colSpan={9} className="px-3 py-10 text-center text-muted-foreground italic">No customers yet — add one to track credit</td></tr>
              )}
              {rows.map(({ c, st }) => {
                const due = Math.max(0, st.outstanding);
                return (
                  <tr key={c.code} className={`border-t border-border/60 ${due > 0 ? "bg-destructive/5 hover:bg-destructive/10" : "hover:bg-secondary/40"}`}>
                    <td className="px-3 py-2.5 font-mono text-xs">{c.code}</td>
                    <td className="px-3 py-2.5 font-medium">{c.name}</td>
                    <td className="px-3 py-2.5 text-xs">{c.phone || "—"}</td>
                    <td className="px-3 py-2.5 tabular-nums">{st.billCount}</td>
                    <td className="px-3 py-2.5 tabular-nums">₹{fmt(st.totalSales)}</td>
                    <td className="px-3 py-2.5 tabular-nums">₹{fmt(st.opening)}</td>
                    <td className="px-3 py-2.5 tabular-nums">₹{fmt(st.totalPaidInBill + st.paidLedger)}</td>
                    <td className="px-3 py-2.5 tabular-nums">
                      {due > 0 ? <Badge variant="destructive" className="font-mono">₹{fmt(due)}</Badge> : <span className="text-success">Clear</span>}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex gap-1 justify-end">
                        <PaymentDialog customer={c} onSave={(amount, mode, note, date) => {
                          cs.addPayment({ custCode: c.code, amount, mode, note, date });
                          toast.success(`Payment ₹${fmt(amount)} recorded`);
                        }} />
                        <CustomerForm
                          initial={c}
                          onSave={(next) => { cs.updateCustomer(c.code, next); toast.success("Updated"); return true; }}
                          trigger={<Button size="icon" variant="ghost"><Pencil className="w-4 h-4" /></Button>}
                        />
                        <AlertDialog>
                          <AlertDialogTrigger asChild><Button size="icon" variant="ghost"><Trash2 className="w-4 h-4 text-destructive" /></Button></AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader><AlertDialogTitle>Delete {c.name}?</AlertDialogTitle><AlertDialogDescription>Bills linked by name will keep history. Payments for this code will remain on file.</AlertDialogDescription></AlertDialogHeader>
                            <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => cs.removeCustomer(c.code)} className="bg-destructive text-destructive-foreground">Delete</AlertDialogAction></AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {cs.payments.length > 0 && (
        <Card className="overflow-hidden">
          <div className="px-4 py-3 border-b border-border/60 font-serif text-lg">Recent Payments</div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/60">
                <tr>{["Date", "Customer", "Mode", "Amount", "Note", ""].map((h) => <th key={h} className="px-3 py-2 text-left text-[11px] uppercase font-medium text-muted-foreground">{h}</th>)}</tr>
              </thead>
              <tbody>
                {[...cs.payments].reverse().map((p) => {
                  const c = cs.customers.find((x) => x.code === p.custCode);
                  return (
                    <tr key={p.id} className="border-t border-border/60">
                      <td className="px-3 py-2">{p.date}</td>
                      <td className="px-3 py-2">{c?.name || p.custCode}</td>
                      <td className="px-3 py-2 uppercase text-xs">{p.mode}</td>
                      <td className="px-3 py-2 tabular-nums">₹{fmt(p.amount)}</td>
                      <td className="px-3 py-2 text-xs text-muted-foreground">{p.note || "—"}</td>
                      <td className="px-3 py-2 text-right">
                        <Button size="icon" variant="ghost" onClick={() => { cs.removePayment(p.id); toast.success("Payment removed"); }}>
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

function Tile({ label, value, accent }: { label: string; value: string; accent?: "destructive" | "success" }) {
  const color = accent === "destructive" ? "text-destructive" : accent === "success" ? "text-success" : "text-primary";
  return (
    <Card className="p-3">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">{label}</div>
      <div className={`font-serif text-xl mt-1 ${color}`}>{value}</div>
    </Card>
  );
}

function CustomerForm({ initial, onSave, trigger }: { initial?: Customer; onSave: (c: Customer) => boolean; trigger?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState(initial?.code || "");
  const [name, setName] = useState(initial?.name || "");
  const [phone, setPhone] = useState(initial?.phone || "");
  const [address, setAddress] = useState(initial?.address || "");
  const [opening, setOpening] = useState(String(initial?.openingBalance || ""));

  const reset = () => {
    setCode(initial?.code || ""); setName(initial?.name || "");
    setPhone(initial?.phone || ""); setAddress(initial?.address || "");
    setOpening(String(initial?.openingBalance || ""));
  };

  const submit = () => {
    if (!name.trim()) return toast.error("Name required");
    const ok = onSave({
      code: (code || name).trim().toUpperCase(),
      name: name.trim().toUpperCase(),
      phone: phone.trim() || undefined,
      address: address.trim() || undefined,
      openingBalance: Number(opening) || 0,
    });
    if (ok) { setOpen(false); if (!initial) reset(); }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (v) reset(); }}>
      <DialogTrigger asChild>
        {trigger || (<Button className="bg-primary"><Plus className="w-4 h-4 mr-1.5" /> Add Customer</Button>)}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>{initial ? "Edit Customer" : "New Customer"}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><Label className="text-xs uppercase mb-1.5 block">Code</Label><Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} disabled={!!initial} placeholder="auto from name" className="font-mono" /></div>
            <div><Label className="text-xs uppercase mb-1.5 block">Phone</Label><Input value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
          </div>
          <div><Label className="text-xs uppercase mb-1.5 block">Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div><Label className="text-xs uppercase mb-1.5 block">Address</Label><Textarea rows={3} value={address} onChange={(e) => setAddress(e.target.value)} /></div>
          <div><Label className="text-xs uppercase mb-1.5 block">Opening Outstanding (₹)</Label><Input type="number" value={opening} onChange={(e) => setOpening(e.target.value)} placeholder="0" /></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={submit}>{initial ? "Update" : "Save"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PaymentDialog({ customer, onSave }: { customer: Customer; onSave: (amount: number, mode: "cash" | "bank", note: string, date: string) => void }) {
  const [open, setOpen] = useState(false);
  const [amt, setAmt] = useState("");
  const [mode, setMode] = useState<"cash" | "bank">("cash");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(today());

  const submit = () => {
    const n = Number(amt);
    if (!n || n <= 0) return toast.error("Enter amount");
    onSave(n, mode, note.trim(), date);
    setOpen(false); setAmt(""); setNote(""); setMode("cash"); setDate(today());
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="icon" variant="ghost" title="Record Payment"><IndianRupee className="w-4 h-4 text-success" /></Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Record Payment · {customer.name}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><Label className="text-xs uppercase mb-1.5 block">Date</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
            <div>
              <Label className="text-xs uppercase mb-1.5 block">Mode</Label>
              <select value={mode} onChange={(e) => setMode(e.target.value as "cash" | "bank")} className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm">
                <option value="cash">Cash</option><option value="bank">Bank</option>
              </select>
            </div>
          </div>
          <div><Label className="text-xs uppercase mb-1.5 block">Amount (₹)</Label><Input type="number" value={amt} onChange={(e) => setAmt(e.target.value)} /></div>
          <div><Label className="text-xs uppercase mb-1.5 block">Note</Label><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="optional reference" /></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={submit}>Save Payment</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
