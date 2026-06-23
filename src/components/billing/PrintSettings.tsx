import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Settings as SettingsIcon, RotateCcw, ChevronUp, ChevronDown, Eye, EyeOff } from "lucide-react";
import {
  DEFAULT_SETTINGS, usePrintSettings, resetSettings,
  type PrintSettings, type LayoutBlock,
} from "@/lib/billing/settings";
import { toast } from "sonner";

const ALIGNS: PrintSettings["thermal"]["align"][] = ["left", "center", "right"];

export function PrintSettingsDialog() {
  const [saved, save] = usePrintSettings();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<PrintSettings>(saved);

  const openDialog = (v: boolean) => {
    if (v) setDraft(saved);
    setOpen(v);
  };

  const onSave = () => { save(draft); toast.success("Print settings saved"); setOpen(false); };
  const onReset = () => { setDraft(DEFAULT_SETTINGS); resetSettings(); toast.success("Reset to defaults"); };

  const updS = <K extends keyof PrintSettings["seller"]>(k: K, v: PrintSettings["seller"][K]) =>
    setDraft({ ...draft, seller: { ...draft.seller, [k]: v } });
  const updB = <K extends keyof PrintSettings["bank"]>(k: K, v: PrintSettings["bank"][K]) =>
    setDraft({ ...draft, bank: { ...draft.bank, [k]: v } });
  const updA4 = <K extends keyof PrintSettings["a4"]>(k: K, v: PrintSettings["a4"][K]) =>
    setDraft({ ...draft, a4: { ...draft.a4, [k]: v } });
  const updT = <K extends keyof PrintSettings["thermal"]>(k: K, v: PrintSettings["thermal"][K]) =>
    setDraft({ ...draft, thermal: { ...draft.thermal, [k]: v } });

  return (
    <Dialog open={open} onOpenChange={openDialog}>
      <DialogTrigger asChild>
        <Button size="icon" variant="outline" title="Print Settings">
          <SettingsIcon className="w-4 h-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Print & Company Settings</DialogTitle></DialogHeader>

        <Tabs defaultValue="seller">
          <TabsList className="grid grid-cols-6 w-full">
            <TabsTrigger value="seller">Seller</TabsTrigger>
            <TabsTrigger value="bank">Bank</TabsTrigger>
            <TabsTrigger value="a4">A4</TabsTrigger>
            <TabsTrigger value="a4layout">A4 Layout</TabsTrigger>
            <TabsTrigger value="thermal">Thermal</TabsTrigger>
            <TabsTrigger value="thlayout">Thermal Layout</TabsTrigger>
          </TabsList>

          <TabsContent value="seller" className="space-y-3 mt-4">
            <Field label="Company Name"><Input value={draft.seller.name} onChange={(e) => updS("name", e.target.value)} /></Field>
            <Field label="Address (one line per row)">
              <Textarea rows={5} value={draft.seller.address} onChange={(e) => updS("address", e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="GSTIN"><Input value={draft.seller.gstin} onChange={(e) => updS("gstin", e.target.value)} /></Field>
              <Field label="Contact"><Input value={draft.seller.contact} onChange={(e) => updS("contact", e.target.value)} /></Field>
              <Field label="State Name"><Input value={draft.seller.stateName} onChange={(e) => updS("stateName", e.target.value)} /></Field>
              <Field label="State Code"><Input value={draft.seller.stateCode} onChange={(e) => updS("stateCode", e.target.value)} /></Field>
            </div>
            <Field label="Bill No Prefix">
              <Input value={draft.billPrefix} onChange={(e) => setDraft({ ...draft, billPrefix: e.target.value })} />
            </Field>
          </TabsContent>

          <TabsContent value="bank" className="space-y-3 mt-4">
            <Field label="A/c Holder"><Input value={draft.bank.holder} onChange={(e) => updB("holder", e.target.value)} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Bank Name"><Input value={draft.bank.name} onChange={(e) => updB("name", e.target.value)} /></Field>
              <Field label="A/c No"><Input value={draft.bank.acNo} onChange={(e) => updB("acNo", e.target.value)} /></Field>
              <Field label="IFSC"><Input value={draft.bank.ifsc} onChange={(e) => updB("ifsc", e.target.value)} /></Field>
              <Field label="Branch & IFS"><Input value={draft.bank.branchIfsc} onChange={(e) => updB("branchIfsc", e.target.value)} /></Field>
            </div>
          </TabsContent>

          <TabsContent value="a4" className="space-y-3 mt-4">
            <div className="grid grid-cols-3 gap-3">
              <Field label="Font Scale %">
                <Input type="number" min={70} max={140} value={draft.a4.fontScale} onChange={(e) => updA4("fontScale", Number(e.target.value) || 100)} />
              </Field>
              <Field label="Page Margin (mm)">
                <Input type="number" min={0} max={30} value={draft.a4.marginMm} onChange={(e) => updA4("marginMm", Number(e.target.value) || 0)} />
              </Field>
              <Field label="Alignment">
                <AlignSelect value={draft.a4.align} onChange={(v) => updA4("align", v)} />
              </Field>
            </div>
          </TabsContent>

          <TabsContent value="a4layout" className="mt-4">
            <BlockEditor
              blocks={draft.a4.blocks}
              onChange={(blocks) => updA4("blocks", blocks)}
            />
          </TabsContent>

          <TabsContent value="thermal" className="space-y-3 mt-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Paper Width (mm)"><Input type="number" min={48} max={110} value={draft.thermal.widthMm} onChange={(e) => updT("widthMm", Number(e.target.value) || 74)} /></Field>
              <Field label="Margin (mm)"><Input type="number" min={0} max={10} step={0.5} value={draft.thermal.marginMm} onChange={(e) => updT("marginMm", Number(e.target.value) || 0)} /></Field>
              <Field label="Font Size (px)"><Input type="number" min={9} max={20} value={draft.thermal.fontPx} onChange={(e) => updT("fontPx", Number(e.target.value) || 13)} /></Field>
              <Field label="Line Height"><Input type="number" min={1} max={2} step={0.1} value={draft.thermal.lineHeight} onChange={(e) => updT("lineHeight", Number(e.target.value) || 1.4)} /></Field>
              <Field label="Chars per line"><Input type="number" min={24} max={64} value={draft.thermal.charsPerLine} onChange={(e) => updT("charsPerLine", Number(e.target.value) || 42)} /></Field>
              <Field label="Boldness (400-900)"><Input type="number" min={400} max={900} step={100} value={draft.thermal.boldness} onChange={(e) => updT("boldness", Number(e.target.value) || 700)} /></Field>
              <Field label="Alignment"><AlignSelect value={draft.thermal.align} onChange={(v) => updT("align", v)} /></Field>
            </div>
          </TabsContent>

          <TabsContent value="thlayout" className="mt-4">
            <BlockEditor
              blocks={draft.thermal.blocks}
              onChange={(blocks) => updT("blocks", blocks)}
            />
          </TabsContent>
        </Tabs>

        <DialogFooter className="flex sm:justify-between gap-2">
          <Button variant="ghost" onClick={onReset}><RotateCcw className="w-4 h-4 mr-1.5" /> Reset Defaults</Button>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={onSave}>Save Settings</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function BlockEditor({ blocks, onChange }: { blocks: LayoutBlock[]; onChange: (b: LayoutBlock[]) => void }) {
  const move = (idx: number, dir: -1 | 1) => {
    const ni = idx + dir;
    if (ni < 0 || ni >= blocks.length) return;
    const next = [...blocks];
    [next[idx], next[ni]] = [next[ni], next[idx]];
    onChange(next);
  };
  const toggle = (idx: number) => {
    const next = blocks.map((b, i) => (i === idx ? { ...b, visible: !b.visible } : b));
    onChange(next);
  };
  const rename = (idx: number, label: string) => {
    const next = blocks.map((b, i) => (i === idx ? { ...b, label } : b));
    onChange(next);
  };
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">Reorder, hide, or rename each printed section. Changes preview in the next print.</p>
      {blocks.map((b, i) => (
        <div key={b.id} className={`flex items-center gap-2 border rounded-md p-2 ${b.visible ? "" : "opacity-50 bg-muted/40"}`}>
          <div className="flex flex-col">
            <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => move(i, -1)} disabled={i === 0}><ChevronUp className="w-3.5 h-3.5" /></Button>
            <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => move(i, 1)} disabled={i === blocks.length - 1}><ChevronDown className="w-3.5 h-3.5" /></Button>
          </div>
          <div className="text-[10px] font-mono text-muted-foreground w-20 uppercase">{b.id}</div>
          <Input value={b.label} onChange={(e) => rename(i, e.target.value)} className="flex-1 h-8" />
          <Button size="icon" variant="ghost" onClick={() => toggle(i)} title={b.visible ? "Hide" : "Show"}>
            {b.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4 text-muted-foreground" />}
          </Button>
        </div>
      ))}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <Label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">{label}</Label>
      {children}
    </div>
  );
}

function AlignSelect({ value, onChange }: { value: PrintSettings["thermal"]["align"]; onChange: (v: PrintSettings["thermal"]["align"]) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as PrintSettings["thermal"]["align"])} className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm">
      {ALIGNS.map((a) => <option key={a} value={a}>{a}</option>)}
    </select>
  );
}
