# Sales Billing Upgrade Plan

Big scope — splitting into 6 focused workstreams. Everything stays local-storage based (no Cloud) to match current architecture.

## 1. Smart Customer Auto-Recognition (NewBill)

Replace the single name-only autocomplete with a unified smart-search that works on **name / code / mobile**.

- Extend `CustomerAutocomplete` so typing in **any** of the three fields (name, code, phone) searches across all three and auto-fills the other two on pick.
- In `NewBill.tsx`, wire the customer code input and phone input through the same matcher: as user types/blurs, look up in saved customers; if exact match → auto-fill the other two fields.
- Persist every new customer used in a bill into `adm_customers_v1` automatically (so future bills recognize them) — currently customers are only saved via the Customers page.

## 2. Single WhatsApp Share (cleanup)

- Remove "Send Copy to My WhatsApp", "Copy to Me (Image)", text-only share buttons, and admin-copy logic.
- Keep **one** button per bill: **"Send via WhatsApp"** → opens phone picker (defaulting to customer phone), sends the rendered bill image via Web Share API on mobile / WhatsApp Web fallback on desktop.
- Locations cleaned: `NewBill.tsx` footer, `SalesRegister.tsx` action column. Remove `ADMIN_WHATSAPP` plumbing.

## 3. Inventory Stock Tracking

Add stock quantity tracking on top of the existing inventory catalog.

- Extend `InventoryItem` with `stock: number` and `minStock: number` (default 0 / 5).
- New storage `adm_stock_moves_v1`: `{id, code, type: 'in'|'out', qty, date, ref, note}` where `ref` is bill# or PO#.
- On bill save → auto-create `out` moves per line. On bill delete/edit → reconcile.
- In `InventoryView.tsx`: show current stock column, manual **Stock In** entry form (qty + supplier + cost), recent moves list, edit min-stock per item.
- Low-stock list: items where `stock <= minStock`.

## 4. Supplier Module (new)

New tab **"Suppliers"** alongside Customers.

- `src/lib/billing/suppliers.ts` — mirrors `customers.ts`. Fields: code, name, phone, gst, address.
- Storage: `adm_suppliers_v1`, `adm_purchases_v1` (purchase entries linked by supplier code).
- New component `SuppliersView.tsx`: list/add/edit suppliers, smart search by name/code/phone (same pattern as customers), purchase history per supplier (date, items, qty, value).
- Purchase entry form doubles as Stock In: creates a purchase record AND inventory `in` moves.

## 5. Dashboard Expansion

Rebuild `Dashboard.tsx` cards:
- Today's Sales, Monthly Sales (existing)
- Outstanding Customer Credit (sum of dues)
- Current Stock Value (Σ stock × buy price)
- Low Inventory Items (count + clickable list)
- Recent Purchases (last 5 from purchases store)
- Top Selling Products (aggregate qty across all bills, top 5)
- WhatsApp Report Status — last share timestamp per bill (track `adm_wa_sent_v1`)

## 6. Navigation

Add **Suppliers** tab to header nav in `routes/index.tsx`.

## Technical layout

```
src/lib/billing/
  customers.ts        (extend smart-find: by phone too)
  suppliers.ts        NEW
  inventory.ts        (add stock + minStock + moves API)
  stock.ts            NEW (moves storage + helpers)
  whatsapp.ts         (slim down — remove admin copy)
  whatsapp-image.ts   (keep, used by single share button)
src/components/billing/
  CustomerAutocomplete.tsx  (already supports phone — extend usage in NewBill)
  SupplierAutocomplete.tsx  NEW
  SuppliersView.tsx         NEW
  NewBill.tsx               (auto-fill on code/phone; auto-save customer; one WA btn)
  SalesRegister.tsx         (single WA btn; cleanup)
  InventoryView.tsx         (stock col, min-stock, stock-in form, moves list)
  Dashboard.tsx             (new cards)
src/routes/index.tsx        (add Suppliers tab)
```

## Out of scope / clarifications

- All data remains local to the device (matches existing lock-screen single-device design).
- No Cloud/Supabase wiring — say so if you want sync across devices instead.
- "WhatsApp Report Status" on dashboard = last-shared timestamp per bill, not a delivery receipt (WhatsApp doesn't expose that without Business API).
- Keeping the admin number `916381740067` only as default suggestion in the share popover — say if you want it fully removed.

Approve and I'll implement in this order: customers smart-search → WA cleanup → stock/suppliers → dashboard.