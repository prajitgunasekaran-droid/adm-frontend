import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { FilePlus, ListOrdered, Package, TrendingUp, LayoutDashboard, Users, Lock, Printer, Truck } from "lucide-react";
import logo from "@/assets/logo.jpg";
import { DEALER } from "@/lib/billing/inventory";
import { genBillNo, today, useBillingStore } from "@/lib/billing/store";
import { NewBill } from "@/components/billing/NewBill";
import { SalesRegister } from "@/components/billing/SalesRegister";
import { InventoryView } from "@/components/billing/InventoryView";
import { ProfitSummary } from "@/components/billing/ProfitSummary";
import { Dashboard } from "@/components/billing/Dashboard";
import { CustomersView } from "@/components/billing/CustomersView";
import { SuppliersView } from "@/components/billing/SuppliersView";
import { PrintBill, type PrintFormat } from "@/components/billing/PrintBill";
import { PrintSettingsDialog } from "@/components/billing/PrintSettings";
import { LockScreen } from "@/components/auth/LockScreen";
import { useLock } from "@/lib/auth/lock";
import type { Bill } from "@/lib/billing/types";

export const Route = createFileRoute("/")({
  component: Index,
  head: () => ({
    meta: [
      { title: "ADM Audit & Billing · D. Gunasekaran Agencies" },
      { name: "description", content: "Audit-ready billing for ADM D. Gunasekaran Agencies — bills, customers, outstanding, dashboard, profit summary, printable invoices." },
    ],
  }),
});

type Tab = "dashboard" | "new" | "register" | "customers" | "suppliers" | "profit" | "inventory";

function Index() {
  const lock = useLock();
  const {
    bills, trash, ctr, ready,
    addBill, updateBill, deleteBill,
    restoreBill, purgeBill, emptyTrash,
  } = useBillingStore();
  const [tab, setTab] = useState<Tab>("dashboard");
  const [editing, setEditing] = useState<Bill | null>(null);
  const [printing, setPrinting] = useState<{ bill: Bill; format: PrintFormat } | null>(null);
  const [previewing, setPreviewing] = useState<{ bill: Bill; format: PrintFormat } | null>(null);

  // NOTE: stock "out" moves for bills are now created automatically by the
  // backend (billsController.js insertStockOutMoves), inside the same DB
  // transaction as the bill itself — no manual addOutMoves/removeMovesByRef
  // wrapping needed here anymore. addBill/updateBill/deleteBill/restoreBill
  // from useBillingStore() already talk to the backend directly.


  const customers = useMemo(() => {
    const set = new Set<string>();
    bills.forEach((b) => b.cust && set.add(b.cust));
    return [...set].sort();
  }, [bills]);

  // Auto-print directly; preview once per day per format
  const handlePrint = (b: Bill, format: PrintFormat = "a4") => {
    const key = `adm_last_preview_${format}`;
    const last = typeof window !== "undefined" ? localStorage.getItem(key) : null;
    if (last !== today()) {
      // First print of the day → show in-app preview for visual check
      setPreviewing({ bill: b, format });
      return;
    }
    doPrint(b, format);
  };

  const doPrint = (b: Bill, format: PrintFormat) => {
    setPrinting({ bill: b, format });
    setTimeout(() => {
      window.print();
      setTimeout(() => setPrinting(null), 500);
    }, 80);
  };

  const confirmPreviewAndPrint = () => {
    if (!previewing) return;
    const { bill: b, format } = previewing;
    localStorage.setItem(`adm_last_preview_${format}`, today());
    setPreviewing(null);
    setTimeout(() => doPrint(b, format), 50);
  };

  const tabs: { k: Tab; icon: typeof FilePlus; label: string }[] = [
    { k: "dashboard", icon: LayoutDashboard, label: "Dashboard" },
    { k: "new", icon: FilePlus, label: editing ? "Edit Bill" : "New Bill" },
    { k: "register", icon: ListOrdered, label: "Sales Register" },
    { k: "customers", icon: Users, label: "Customers" },
    { k: "suppliers", icon: Truck, label: "Suppliers" },
    { k: "profit", icon: TrendingUp, label: "Profit Summary" },
    { k: "inventory", icon: Package, label: "Inventory" },
  ];

  if (!lock.ready) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Loading…</div>;
  }

  if (!lock.unlocked) {
    return (
      <>
        <Toaster richColors position="top-center" />
        <LockScreen onUnlock={lock.unlock} />
      </>
    );
  }

  return (
    <>
      <Toaster richColors position="top-center" />
      {printing && <PrintBill bill={printing.bill} format={printing.format} />}

      <Dialog open={!!previewing} onOpenChange={(o) => !o && setPreviewing(null)}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-auto">
          <DialogHeader>
            <DialogTitle>Daily Preview — {previewing?.format === "thermal" ? "Thermal Receipt" : "A4 Invoice"}</DialogTitle>
          </DialogHeader>
          <div className="text-xs text-muted-foreground -mt-2">
            First print of the day. After you confirm, the rest of today's bills will print directly without this preview.
          </div>
          <div className="border border-border rounded-md bg-white p-3 my-2 overflow-auto">
            {previewing && (
              <div className="preview-wrapper" style={{ transform: previewing.format === "thermal" ? "scale(1.5)" : "scale(0.85)", transformOrigin: "top center" }}>
                <div style={{ display: "block" }} className="force-show-print">
                  <PreviewInner bill={previewing.bill} format={previewing.format} />
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreviewing(null)}>Cancel</Button>
            <Button onClick={confirmPreviewAndPrint} className="bg-primary"><Printer className="w-4 h-4 mr-2" /> Print Now</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="no-print min-h-screen">
        <header className="border-b border-border/60 bg-card/80 backdrop-blur">
          <div className="max-w-7xl mx-auto px-5 py-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <img src={logo} alt="ADM" className="w-14 h-14 rounded-md object-contain border border-border/60 bg-cream" />
              <div>
                <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{DEALER.corporate}</div>
                <h1 className="font-serif text-2xl text-primary leading-tight">{DEALER.name}</h1>
                <div className="text-xs text-muted-foreground">Audit-ready billing · {DEALER.state} · ID {DEALER.cid}</div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Bill Prefix</div>
                <div className="font-mono text-lg text-primary">{genBillNo(ctr)}</div>
                <div className="text-xs text-muted-foreground">{bills.length} bill{bills.length !== 1 ? "s" : ""} recorded</div>
              </div>
              <PrintSettingsDialog />
              <Button size="sm" variant="outline" onClick={lock.lock} title="Lock device">
                <Lock className="w-4 h-4 mr-1.5" /> Lock
              </Button>
            </div>
          </div>

          <nav className="max-w-7xl mx-auto px-5 pb-3 flex flex-wrap gap-1">
            {tabs.map(({ k, icon: Icon, label }) => (
              <Button
                key={k}
                size="sm"
                variant={tab === k ? "default" : "ghost"}
                onClick={() => { setTab(k); if (k !== "new") setEditing(null); }}
                className={tab === k ? "bg-primary text-primary-foreground" : ""}
              >
                <Icon className="w-4 h-4 mr-1.5" />
                {label}
              </Button>
            ))}
          </nav>
        </header>

        <main className="max-w-7xl mx-auto px-5 py-6">
          {!ready ? (
            <div className="text-center text-muted-foreground py-20">Loading register…</div>
          ) : (
            <>
              {tab === "dashboard" && <Dashboard bills={bills} />}
              {tab === "new" && (
                <NewBill
                  ctr={ctr}
                  customers={customers}
                  allBills={bills}
                  initial={editing ?? undefined}
                  onSave={addBill}
                  onUpdate={updateBill}
                  onAfterSave={() => { setEditing(null); setTab("register"); }}
                  onPrint={(b, f) => { setEditing(null); setTab("register"); handlePrint(b, f); }}
                  onCancelEdit={() => { setEditing(null); setTab("register"); }}
                />
              )}
              {tab === "register" && (
                <SalesRegister
                  bills={bills}
                  trash={trash}
                  onEdit={(b) => { setEditing(b); setTab("new"); }}
                  onPrint={handlePrint}
                  onDelete={deleteBill}
                  onRestore={restoreBill}
                  onPurge={purgeBill}
                  onEmptyTrash={emptyTrash}
                  onMarkPaid={(id) => {
                    const b = bills.find((x) => x.id === id);
                    if (!b) return;
                    const due = Math.max(0, b.total - b.bank - b.cash);
                    updateBill(id, { bank: b.bank + due });
                  }}
                />

              )}
              {tab === "customers" && <CustomersView bills={bills} />}
              {tab === "suppliers" && <SuppliersView />}
              {tab === "profit" && <ProfitSummary bills={bills} />}
              {tab === "inventory" && <InventoryView />}
            </>
          )}
        </main>

        <footer className="max-w-7xl mx-auto px-5 py-8 text-center text-xs text-muted-foreground border-t border-border/60 mt-6">
          ADM Audit Console · Data is stored locally on this device · Export to Excel for backup
        </footer>
      </div>
    </>
  );
}

// Renders the bill preview on-screen (overrides the .print-only display:none rule via inline style)
function PreviewInner({ bill, format }: { bill: Bill; format: PrintFormat }) {
  return (
    <div style={{ display: "block" }}>
      <style>{`.preview-wrapper .print-only { display: block !important; }`}</style>
      <PrintBill bill={bill} format={format} />
    </div>
  );
}
