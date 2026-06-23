import { useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Pencil, Trash2, Printer, FileSpreadsheet, Search, Receipt, CheckCircle2, MessageCircle, Send, Archive, Undo2, X } from "lucide-react";
import type { Bill } from "@/lib/billing/types";
import { fmt } from "@/lib/billing/store";
import { exportToXlsx } from "@/lib/billing/excel";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { shareBillImageViaWhatsApp } from "@/lib/billing/whatsapp-image";
import { toast } from "sonner";

function WhatsAppShare({ bill }: { bill: Bill }) {
  const [phone, setPhone] = useState(bill.custPhone || "");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phone.trim()) {
      toast.error("Enter a WhatsApp number");
      return;
    }
    setBusy(true);
    toast.message("Preparing bill image…");
    const res = await shareBillImageViaWhatsApp(bill, phone);
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error || "Could not share");
      return;
    }
    if (res.downloadedAs) toast.success(`Saved ${res.downloadedAs} — attach it in WhatsApp`);
    else toast.success("Opened WhatsApp");
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size="icon" variant="ghost" title="Send via WhatsApp">
          <MessageCircle className="w-4 h-4 text-success" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-3" align="end">
        <form onSubmit={handleSend} className="space-y-3">
          <div>
            <div className="text-sm font-medium">Send Bill via WhatsApp</div>
            <div className="text-xs text-muted-foreground">Bill is sent as an image attachment</div>
          </div>
          <div className="flex gap-2">
            <Input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="10-digit mobile"
              className="h-9 text-sm font-mono"
              maxLength={15}
              autoFocus
              inputMode="tel"
            />
            <Button type="submit" size="sm" className="bg-success hover:bg-success/90" disabled={busy}>
              <Send className="w-3.5 h-3.5 mr-1" /> Send
            </Button>
          </div>
          <p className="text-[10px] text-muted-foreground">+91 auto-added for 10-digit numbers</p>
        </form>
      </PopoverContent>
    </Popover>
  );
}

type TrashItem = Bill & { deletedAt: number };

type Props = {
  bills: Bill[];
  trash?: TrashItem[];
  onEdit: (b: Bill) => void;
  onPrint: (b: Bill, format?: "a4" | "thermal") => void;
  onDelete: (id: string) => void;
  onMarkPaid: (id: string) => void;
  onRestore?: (id: string) => void;
  onPurge?: (id: string) => void;
  onEmptyTrash?: () => void;
};


type Preset = "all" | "today" | "week" | "month" | "custom";

function withinRange(d: string, preset: Preset, from: string, to: string) {
  if (preset === "all") return true;
  const date = new Date(d);
  const now = new Date();
  if (preset === "today") return d === now.toISOString().slice(0, 10);
  if (preset === "week") {
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    start.setHours(0, 0, 0, 0);
    return date >= start && date <= now;
  }
  if (preset === "month") {
    return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
  }
  if (preset === "custom") {
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  }
  return true;
}

export function SalesRegister({ bills, trash = [], onEdit, onPrint, onDelete, onMarkPaid, onRestore, onPurge, onEmptyTrash }: Props) {
  const [q, setQ] = useState("");
  const [preset, setPreset] = useState<Preset>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [showTrash, setShowTrash] = useState(false);

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    const list = bills.filter((b) => {
      if (!withinRange(b.date, preset, from, to)) return false;
      if (query && !b.cust.toLowerCase().includes(query) && !b.billNo.toLowerCase().includes(query)) return false;
      return true;
    });
    // Newest first — by date desc, then by sNo desc (latest entry on top)
    return [...list].sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return b.sNo - a.sNo;
    });
  }, [bills, q, preset, from, to]);


  const totSales = filtered.reduce((s, b) => s + b.total, 0);
  const totBank = filtered.reduce((s, b) => s + b.bank, 0);
  const totCash = filtered.reduce((s, b) => s + b.cash, 0);
  const totDue = filtered.reduce((s, b) => s + Math.max(0, b.total - b.bank - b.cash), 0);
  const totBags = filtered.reduce((s, b) => s + b.items.reduce((a, i) => a + i.qty, 0), 0);
  const totTons = filtered.reduce((s, b) => s + b.items.reduce((a, i) => a + (i.qty * i.kg) / 1000, 0), 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <SummaryCard label="Total Sales" value={`₹${fmt(totSales)}`} />
        <SummaryCard label="Bank Received" value={`₹${fmt(totBank)}`} />
        <SummaryCard label="Cash Received" value={`₹${fmt(totCash)}`} />
        <SummaryCard label="Outstanding Dues" value={`₹${fmt(totDue)}`} accent={totDue > 0 ? "destructive" : "success"} />
        <SummaryCard label="Total Bags" value={fmt(totBags)} />
        <SummaryCard label="Total Tons" value={totTons.toFixed(2)} />
      </div>

      <Card className="p-4">
        <div className="grid md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4">
            <Label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">Search</Label>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Customer name or bill no..." className="pl-8" />
            </div>
          </div>
          <div className="md:col-span-3">
            <Label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">Date Range</Label>
            <select value={preset} onChange={(e) => setPreset(e.target.value as Preset)} className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm">
              <option value="all">All time</option>
              <option value="today">Today</option>
              <option value="week">Last 7 days</option>
              <option value="month">This month</option>
              <option value="custom">Custom range</option>
            </select>
          </div>
          {preset === "custom" && (
            <>
              <div className="md:col-span-2">
                <Label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">From</Label>
                <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </div>
              <div className="md:col-span-2">
                <Label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">To</Label>
                <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </div>
            </>
          )}
          <div className={`md:col-span-${preset === "custom" ? 1 : 5} flex justify-end`}>
            <Button variant="outline" onClick={() => exportToXlsx(filtered)}>
              <FileSpreadsheet className="w-4 h-4 mr-2" /> Export Excel
            </Button>
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/60">
              <tr className="text-left">
                {["S.No", "Date", "Bill No", "Customer", "Items", "Bags", "Total", "Bank", "Cash", "Due", ""].map((h) => (
                  <th key={h} className="px-3 py-2.5 text-[11px] uppercase tracking-wider font-medium text-muted-foreground whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={11} className="px-3 py-10 text-center text-muted-foreground italic">No bills match your filters</td></tr>
              )}
              {filtered.map((b) => {
                const due = Math.max(0, b.total - b.bank - b.cash);
                const bags = b.items.reduce((a, i) => a + i.qty, 0);
                return (
                  <tr key={b.id} className={`border-t border-border/60 ${due > 0 ? "bg-destructive/5 hover:bg-destructive/10" : "hover:bg-secondary/50"}`}>
                    <td className="px-3 py-2.5 font-mono text-xs">{b.sNo}</td>
                    <td className="px-3 py-2.5">{b.date}</td>
                    <td className="px-3 py-2.5 font-mono text-xs">{b.billNo}</td>
                    <td className="px-3 py-2.5 font-medium">{b.cust}</td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground">
                      {b.items.map((i) => `${i.code}×${i.qty}`).join(", ")}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{bags}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums font-medium">₹{fmt(b.total)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">₹{fmt(b.bank)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">₹{fmt(b.cash)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {due > 0 ? (
                        <Badge variant="destructive" className="font-mono">₹{fmt(due)}</Badge>
                      ) : (
                        <span className="text-success">Paid</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex gap-1 justify-end">
                        <Button size="icon" variant="ghost" onClick={() => onPrint(b, "a4")} title="Print A4">
                          <Printer className="w-4 h-4" />
                        </Button>
                        <Button size="icon" variant="ghost" onClick={() => onPrint(b, "thermal")} title="Print Thermal (80mm)">
                          <Receipt className="w-4 h-4" />
                        </Button>
                        <WhatsAppShare bill={b} />
                        <Button size="icon" variant="ghost" onClick={() => onEdit(b)} title="Edit">
                          <Pencil className="w-4 h-4" />
                        </Button>
                        {due > 0 && (
                          <Button size="icon" variant="ghost" onClick={() => onMarkPaid(b.id)} title="Mark as Paid">
                            <CheckCircle2 className="w-4 h-4 text-success" />
                          </Button>
                        )}
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button size="icon" variant="ghost" title="Delete">
                              <Trash2 className="w-4 h-4 text-destructive" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete bill {b.billNo}?</AlertDialogTitle>
                              <AlertDialogDescription>This action cannot be undone. Sales register will be re-numbered.</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => onDelete(b.id)} className="bg-destructive text-destructive-foreground">Delete</AlertDialogAction>
                            </AlertDialogFooter>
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

      <Card className="overflow-hidden">
        <button
          type="button"
          onClick={() => setShowTrash((v) => !v)}
          className="w-full px-4 py-3 border-b border-border/60 flex items-center justify-between hover:bg-muted/40"
        >
          <div className="flex items-center gap-2">
            <Archive className="w-4 h-4 text-muted-foreground" />
            <span className="font-serif text-base">Recycle Bin</span>
            <Badge variant="secondary">{trash.length}</Badge>
          </div>
          <span className="text-xs text-muted-foreground">{showTrash ? "Hide" : "Show"}</span>
        </button>
        {showTrash && (
          <div className="p-3">
            {trash.length === 0 ? (
              <div className="text-xs italic text-muted-foreground py-4 text-center">No deleted bills</div>
            ) : (
              <>
                <div className="flex justify-end mb-2">
                  {onEmptyTrash && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button size="sm" variant="outline" className="text-destructive">
                          <Trash2 className="w-3.5 h-3.5 mr-1" /> Empty bin
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Empty recycle bin?</AlertDialogTitle>
                          <AlertDialogDescription>All {trash.length} deleted bill(s) will be permanently removed.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction onClick={onEmptyTrash} className="bg-destructive text-destructive-foreground">Empty bin</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/60">
                      <tr>{["Deleted", "Date", "Bill No", "Customer", "Total", ""].map((h) => (
                        <th key={h} className="px-3 py-2 text-left text-[11px] uppercase font-medium text-muted-foreground">{h}</th>
                      ))}</tr>
                    </thead>
                    <tbody>
                      {[...trash].sort((a, b) => b.deletedAt - a.deletedAt).map((b) => (
                        <tr key={b.id} className="border-t border-border/60">
                          <td className="px-3 py-2 text-xs text-muted-foreground">{new Date(b.deletedAt).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}</td>
                          <td className="px-3 py-2">{b.date}</td>
                          <td className="px-3 py-2 font-mono text-xs">{b.billNo}</td>
                          <td className="px-3 py-2">{b.cust}</td>
                          <td className="px-3 py-2 tabular-nums">₹{fmt(b.total)}</td>
                          <td className="px-3 py-2 text-right">
                            <div className="flex gap-1 justify-end">
                              {onRestore && (
                                <Button size="sm" variant="outline" onClick={() => onRestore(b.id)} title="Restore">
                                  <Undo2 className="w-3.5 h-3.5 mr-1" /> Restore
                                </Button>
                              )}
                              {onPurge && (
                                <Button size="icon" variant="ghost" onClick={() => onPurge(b.id)} title="Delete permanently">
                                  <X className="w-4 h-4 text-destructive" />
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}


function SummaryCard({ label, value, accent }: { label: string; value: string; accent?: "destructive" | "success" }) {
  const color = accent === "destructive" ? "text-destructive" : accent === "success" ? "text-success" : "text-primary";
  return (
    <Card className="p-3">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">{label}</div>
      <div className={`font-serif text-xl mt-1 ${color}`}>{value}</div>
    </Card>
  );
}
