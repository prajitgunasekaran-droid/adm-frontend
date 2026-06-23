import { useEffect, useMemo, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type CustomerSuggestion = {
  name: string;
  code?: string;
  phone?: string;
};

type Props = {
  value: string;
  onChange: (v: string) => void;
  /** Called when the user picks a suggestion — use it to auto-fill code + phone. */
  onPick?: (c: CustomerSuggestion) => void;
  suggestions: (string | CustomerSuggestion)[];
  placeholder?: string;
  id?: string;
};

function normalize(list: (string | CustomerSuggestion)[]): CustomerSuggestion[] {
  const map = new Map<string, CustomerSuggestion>();
  for (const s of list) {
    const c = typeof s === "string" ? { name: s } : s;
    const key = (c.code || c.name).trim().toUpperCase();
    if (!key) continue;
    const prev = map.get(key);
    map.set(key, {
      name: c.name || prev?.name || "",
      code: c.code || prev?.code,
      phone: c.phone || prev?.phone,
    });
  }
  return [...map.values()];
}

export function CustomerAutocomplete({ value, onChange, onPick, suggestions, placeholder, id }: Props) {
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const all = useMemo(() => normalize(suggestions), [suggestions]);
  const q = value.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (!q) return all.slice(0, 8);
    return all
      .filter((c) =>
        c.name.toLowerCase().includes(q) ||
        (c.code || "").toLowerCase().includes(q) ||
        (c.phone || "").toLowerCase().includes(q),
      )
      .slice(0, 10);
  }, [all, q]);

  const pick = (c: CustomerSuggestion) => {
    onChange(c.name);
    onPick?.(c);
    setOpen(false);
  };

  return (
    <div ref={wrapRef} className="relative">
      <Label htmlFor={id} className="text-xs font-medium text-muted-foreground mb-1.5 block uppercase tracking-wider">
        Customer (search by name · code · phone)
      </Label>
      <Input
        id={id}
        value={value}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setHover(0); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (!open || filtered.length === 0) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setHover((h) => Math.min(h + 1, filtered.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setHover((h) => Math.max(h - 1, 0)); }
          else if (e.key === "Enter") { e.preventDefault(); pick(filtered[hover]); }
          else if (e.key === "Escape") { setOpen(false); }
        }}
        placeholder={placeholder ?? "Type name, code or phone..."}
        autoComplete="off"
      />
      {open && filtered.length > 0 && (
        <div className="absolute z-20 mt-1 w-full rounded-md border border-border bg-popover shadow-lg max-h-72 overflow-auto">
          {filtered.map((c, i) => (
            <button
              type="button"
              key={(c.code || c.name) + i}
              onMouseDown={(e) => { e.preventDefault(); pick(c); }}
              onMouseEnter={() => setHover(i)}
              className={`block w-full text-left px-3 py-2 text-sm hover:bg-secondary ${i === hover ? "bg-secondary" : ""}`}
            >
              <div className="font-medium">{c.name || "—"}</div>
              <div className="text-[11px] text-muted-foreground flex gap-3">
                {c.code && <span>Code: <span className="font-mono">{c.code}</span></span>}
                {c.phone && <span>Ph: {c.phone}</span>}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
