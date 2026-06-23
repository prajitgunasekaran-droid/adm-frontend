import { useEffect, useState } from "react";
import * as api from "./api/settingsApi";

export type LayoutBlock = {
  id: string;
  label: string; // display label override / heading text
  visible: boolean;
};

export const A4_BLOCKS: LayoutBlock[] = [
  { id: "title", label: "Bill of Supply", visible: true },
  { id: "header", label: "Seller / Buyer / Invoice Meta", visible: true },
  { id: "items", label: "Items Table", visible: true },
  { id: "billDetails", label: "Bill Details (Cash/Bank/Due)", visible: true },
  { id: "totals", label: "Totals Row", visible: true },
  { id: "amountWords", label: "Amount in Words", visible: true },
  { id: "declaration", label: "Declaration", visible: true },
  { id: "bank", label: "Company Bank Details", visible: true },
  { id: "signature", label: "Customer & Authorised Signature", visible: true },
  { id: "footer", label: "Computer Generated footer", visible: true },
];

export const THERMAL_BLOCKS: LayoutBlock[] = [
  { id: "sellerHeader", label: "Seller header (name/address/GSTIN/Ph)", visible: true },
  { id: "title", label: "BILL OF SUPPLY", visible: true },
  { id: "invoiceMeta", label: "Invoice No + Date", visible: true },
  { id: "customer", label: "Customer line", visible: true },
  { id: "items", label: "Items list", visible: true },
  { id: "totals", label: "Total + bags", visible: true },
  { id: "payments", label: "Cash / Bank / Due", visible: true },
  { id: "amountWords", label: "Amount in words", visible: true },
  { id: "bank", label: "Bank details", visible: true },
  { id: "footer", label: "Thank you footer", visible: true },
];

export type PrintSettings = {
  seller: {
    name: string;
    address: string;
    gstin: string;
    stateName: string;
    stateCode: string;
    contact: string;
  };
  bank: {
    holder: string;
    name: string;
    acNo: string;
    branchIfsc: string;
    ifsc: string;
  };
  billPrefix: string;
  a4: {
    fontScale: number;
    marginMm: number;
    align: "left" | "center" | "right";
    blocks: LayoutBlock[];
  };
  thermal: {
    widthMm: number;
    fontPx: number;
    lineHeight: number;
    marginMm: number;
    align: "left" | "center" | "right";
    boldness: number;
    charsPerLine: number;
    blocks: LayoutBlock[];
  };
};

const KEY = "adm.print.settings.v2";
const LEGACY_KEY = "adm.print.settings.v1";

export const DEFAULT_SETTINGS: PrintSettings = {
  seller: {
    name: "ADM D GUNASEKARAN AGENCIES",
    address: "256/68, ADM Maindi, Kilakadi Street,\nPerambalur Road, Perambalur – 621 212,\nTamil Nadu, India",
    gstin: "33ACUPG1444J1ZJ",
    stateName: "Tamil Nadu",
    stateCode: "33",
    contact: "+91-7373673000, 6382277174",
  },
  bank: {
    holder: "ADM D GUNASEKARAN AGENCIES (2024-25)",
    name: "KVB",
    acNo: "1646135000010070",
    branchIfsc: "THURAIYUR & KVBL0001646",
    ifsc: "KVBL0001646",
  },
  billPrefix: "ADM26X",
  a4: { fontScale: 100, marginMm: 10, align: "left", blocks: A4_BLOCKS },
  thermal: {
    widthMm: 74,
    fontPx: 13,
    lineHeight: 1.4,
    marginMm: 2,
    align: "left",
    boldness: 700,
    charsPerLine: 42,
    blocks: THERMAL_BLOCKS,
  },
};

function mergeBlocks(defaults: LayoutBlock[], saved?: LayoutBlock[]): LayoutBlock[] {
  if (!saved || !Array.isArray(saved)) return defaults;
  // Keep saved order, but add any new default blocks at the end.
  const known = new Set(saved.map((b) => b.id));
  const merged: LayoutBlock[] = saved
    .filter((b) => defaults.find((d) => d.id === b.id))
    .map((b) => {
      const def = defaults.find((d) => d.id === b.id)!;
      return { id: b.id, label: b.label ?? def.label, visible: b.visible !== false };
    });
  defaults.forEach((d) => { if (!known.has(d.id)) merged.push({ ...d }); });
  return merged;
}

function load(): PrintSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(KEY) || localStorage.getItem(LEGACY_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      seller: { ...DEFAULT_SETTINGS.seller, ...(parsed.seller || {}) },
      bank: { ...DEFAULT_SETTINGS.bank, ...(parsed.bank || {}) },
      a4: {
        ...DEFAULT_SETTINGS.a4,
        ...(parsed.a4 || {}),
        blocks: mergeBlocks(A4_BLOCKS, parsed.a4?.blocks),
      },
      thermal: {
        ...DEFAULT_SETTINGS.thermal,
        ...(parsed.thermal || {}),
        blocks: mergeBlocks(THERMAL_BLOCKS, parsed.thermal?.blocks),
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

let cache: PrintSettings = typeof window !== "undefined" ? load() : DEFAULT_SETTINGS;
const listeners = new Set<(s: PrintSettings) => void>();

export function getSettings(): PrintSettings { return cache; }

export function setSettings(next: PrintSettings) {
  cache = next;
  if (typeof window !== "undefined") {
    localStorage.setItem(KEY, JSON.stringify(next));
  }
  listeners.forEach((fn) => fn(cache));
  // Fire-and-forget sync to Supabase via the backend. localStorage above
  // remains the fast/synchronous source so getSettings() never blocks.
  api.saveSettings(next).catch((err) => {
    console.error("Failed to save settings to backend:", err);
  });
}

export function resetSettings() { setSettings(DEFAULT_SETTINGS); }

// One-time hydration from the backend on app start. Runs once per page load,
// merges any saved Supabase settings into the local cache and notifies
// listeners, the same way a normal setSettings() call would (minus the
// re-save to the backend, since we just loaded this from there).
let hydrated = false;
function hydrateFromBackend() {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  api.fetchSettings()
    .then((saved) => {
      if (!saved) return; // nothing saved yet on the backend — keep local/default
      const merged: PrintSettings = {
        ...DEFAULT_SETTINGS,
        ...saved,
        seller: { ...DEFAULT_SETTINGS.seller, ...(saved.seller || {}) },
        bank: { ...DEFAULT_SETTINGS.bank, ...(saved.bank || {}) },
        a4: {
          ...DEFAULT_SETTINGS.a4,
          ...(saved.a4 || {}),
          blocks: mergeBlocks(A4_BLOCKS, saved.a4?.blocks),
        },
        thermal: {
          ...DEFAULT_SETTINGS.thermal,
          ...(saved.thermal || {}),
          blocks: mergeBlocks(THERMAL_BLOCKS, saved.thermal?.blocks),
        },
      };
      cache = merged;
      localStorage.setItem(KEY, JSON.stringify(merged));
      listeners.forEach((fn) => fn(cache));
    })
    .catch((err) => {
      console.error("Failed to load settings from backend, using local cache:", err);
    });
}

export function usePrintSettings(): [PrintSettings, (s: PrintSettings) => void] {
  const [s, setS] = useState<PrintSettings>(cache);
  useEffect(() => {
    const fn = (v: PrintSettings) => setS(v);
    listeners.add(fn);
    setS(cache);
    hydrateFromBackend();
    return () => { listeners.delete(fn); };
  }, []);
  return [s, setSettings];
}

export function blockMap(blocks: LayoutBlock[]): Record<string, LayoutBlock> {
  return Object.fromEntries(blocks.map((b) => [b.id, b]));
}
