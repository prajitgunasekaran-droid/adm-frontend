import type { Bill } from "@/lib/billing/types";
import { fmt } from "@/lib/billing/store";
import { getSettings, blockMap, type LayoutBlock } from "@/lib/billing/settings";

const DEFAULT_HSN = "23099010";

const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
function twoDigits(n: number): string {
  if (n < 20) return ones[n];
  return tens[Math.floor(n / 10)] + (n % 10 ? " " + ones[n % 10] : "");
}
function threeDigits(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  return (h ? ones[h] + " Hundred" + (r ? " " : "") : "") + (r ? twoDigits(r) : "");
}
function inWords(num: number): string {
  num = Math.round(num);
  if (num === 0) return "Zero";
  const crore = Math.floor(num / 10000000); num %= 10000000;
  const lakh = Math.floor(num / 100000); num %= 100000;
  const thousand = Math.floor(num / 1000); num %= 1000;
  const rest = num;
  let s = "";
  if (crore) s += twoDigits(crore) + " Crore ";
  if (lakh) s += twoDigits(lakh) + " Lakh ";
  if (thousand) s += twoDigits(thousand) + " Thousand ";
  if (rest) s += threeDigits(rest);
  return s.trim();
}

export type PrintFormat = "a4" | "thermal";

export function PrintBill({ bill, format = "a4" }: { bill: Bill; format?: PrintFormat }) {
  const settings = getSettings();
  if (format === "thermal") return <ThermalBill bill={bill} settings={settings} />;
  return <A4Bill bill={bill} settings={settings} />;
}

type S = ReturnType<typeof getSettings>;

function orderedBlocks(blocks: LayoutBlock[]) {
  return blocks.filter((b) => b.visible);
}

/* ═══════════════════════════════════════════════
   A4 Bill — unchanged (only color values cleaned)
═══════════════════════════════════════════════ */
function A4Bill({ bill, settings }: { bill: Bill; settings: S }) {
  const SELLER = settings.seller;
  const BANK = settings.bank;
  const sellerAddress = SELLER.address.split("\n");
  const scale = (settings.a4.fontScale || 100) / 100;
  const fs = (px: number) => Math.round(px * scale);
  const td: React.CSSProperties = { border: "1px solid #000", padding: "3px 6px", fontSize: fs(11), verticalAlign: "top" };
  const th: React.CSSProperties = { ...td, fontWeight: 700, textAlign: "center", background: "#fff" };
  const label: React.CSSProperties = { fontSize: fs(9), color: "#333" };

  const due = Math.max(0, bill.total - bill.bank - bill.cash);
  const totalQty = bill.items.reduce((s, i) => s + i.qty, 0);
  const now = new Date();
  const printedAt = `${now.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "2-digit" })} at ${now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false })}`;
  const dateFmt = (() => {
    const d = new Date(bill.date);
    return `${String(d.getDate()).padStart(2, "0")}-${d.toLocaleString("en-GB", { month: "short" })}-${String(d.getFullYear()).slice(2)}`;
  })();
  const bm = blockMap(settings.a4.blocks);
  const lbl = (id: string, fallback: string) => bm[id]?.label || fallback;

  const pageStyle = `@page { size: A4; margin: ${settings.a4.marginMm}mm; }`;

  const renderTitle = () => (
    <div key="title" style={{ position: "relative", textAlign: "center", marginBottom: 6 }}>
      <div style={{ position: "absolute", right: 0, top: 0, fontSize: fs(10), fontStyle: "italic" }}>Printed on {printedAt}</div>
      <div style={{ fontSize: fs(16), fontWeight: 700 }}>{lbl("title", "Bill of Supply")}</div>
      <div style={{ fontSize: fs(11) }}>ADM BILL</div>
    </div>
  );

  const renderHeader = () => (
    <table key="header" style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed", textAlign: "left" }}>
      <tbody>
        <tr>
          <td style={{ ...td, width: "52%" }} rowSpan={7}>
            <div style={{ fontWeight: 700, fontSize: fs(12) }}>{SELLER.name}</div>
            {sellerAddress.map((l, i) => <div key={i} style={{ fontSize: fs(11) }}>{l}</div>)}
            <div style={{ fontSize: fs(11), marginTop: 2 }}>GSTIN/UIN: {SELLER.gstin}</div>
            <div style={{ fontSize: fs(11) }}>State Name : {SELLER.stateName}, Code : {SELLER.stateCode}</div>
            <div style={{ fontSize: fs(11) }}>Contact : {SELLER.contact}</div>
            <div style={{ borderTop: "1px solid #000", margin: "6px 0" }} />
            <div style={{ fontSize: fs(11), fontWeight: 700 }}>Buyer (Bill to)</div>
            <div style={{ fontSize: fs(12), fontWeight: 700 }}>{bill.cust}</div>
            {bill.custCode && <div style={{ fontSize: fs(10) }}>Code: <strong>{bill.custCode}</strong></div>}
            {bill.custPhone && <div style={{ fontSize: fs(10) }}>Ph: {bill.custPhone}</div>}
            {bill.custAddress && <div style={{ fontSize: fs(10), whiteSpace: "pre-wrap" }}>{bill.custAddress}</div>}
            <div style={{ fontSize: fs(11) }}>State Name : {SELLER.stateName}, Code : {SELLER.stateCode}</div>
          </td>
          <td style={{ ...td, width: "24%" }}><div style={label}>Invoice No.</div><div style={{ fontWeight: 700 }}>{bill.billNo || "-"}</div></td>
          <td style={{ ...td, width: "24%" }}><div style={label}>Dated</div><div style={{ fontWeight: 700 }}>{dateFmt}</div></td>
        </tr>
        <tr><td style={td}><div style={label}>Mode/Terms of Payment</div><div>7 Days</div></td><td style={td}><div style={label}>Reference No. & Date.</div><div>&nbsp;</div></td></tr>
        <tr><td style={td}><div style={label}>Buyer's Order No.</div><div>&nbsp;</div></td><td style={td}><div style={label}>Dated</div><div>&nbsp;</div></td></tr>
        <tr><td style={td}><div style={label}>Dispatched through</div><div>&nbsp;</div></td><td style={td}><div style={label}>Destination</div><div>&nbsp;</div></td></tr>
        <tr><td style={td} colSpan={2}><div style={label}>Terms of Delivery</div><div style={{ minHeight: 18 }}>&nbsp;</div></td></tr>
      </tbody>
    </table>
  );

  const renderItems = () => (
    <table key="items" style={{ width: "100%", borderCollapse: "collapse", borderTop: "none", tableLayout: "fixed", textAlign: "left" }}>
      <thead>
        <tr>
          <th style={{ ...th, width: "5%" }}>Sl<br />No.</th>
          <th style={{ ...th, width: "38%" }}>Description of Goods</th>
          <th style={{ ...th, width: "11%" }}>HSN/SAC</th>
          <th style={{ ...th, width: "12%" }}>Quantity</th>
          <th style={{ ...th, width: "12%" }}>Rate</th>
          <th style={{ ...th, width: "6%" }}>per</th>
          <th style={{ ...th, width: "16%" }}>Amount</th>
        </tr>
      </thead>
      <tbody>
        {bill.items.map((it, i) => (
          <tr key={i}>
            <td style={{ ...td, textAlign: "center" }}>{i + 1}</td>
            <td style={{ ...td, fontWeight: 700 }}>{it.goods} {it.kg ? `${it.kg}KG` : ""} <span style={{ fontWeight: 400, color: "#333" }}>({it.code})</span></td>
            <td style={{ ...td, textAlign: "center" }}>{DEFAULT_HSN}</td>
            <td style={{ ...td, textAlign: "right" }}>{it.qty.toFixed(2)} BAG</td>
            <td style={{ ...td, textAlign: "right" }}>{fmt(it.price)}.00</td>
            <td style={{ ...td, textAlign: "center" }}>BAG</td>
            <td style={{ ...td, textAlign: "right", fontWeight: 700 }}>{fmt(it.total)}.00</td>
          </tr>
        ))}
        {bm.billDetails?.visible && (
          <tr>
            <td style={{ ...td, borderRight: "none" }}></td>
            <td style={{ ...td, borderLeft: "none" }} colSpan={6}>
              <div style={{ fontStyle: "italic", textDecoration: "underline", fontWeight: 700 }}>{lbl("billDetails", "Bill Details:")}</div>
              {bill.cash > 0 && <div style={{ paddingLeft: 12, fontSize: fs(11) }}>Cash Received <span style={{ float: "right", marginRight: 8 }}>{fmt(bill.cash)}.00 <i>Cr</i></span></div>}
              {bill.bank > 0 && <div style={{ paddingLeft: 12, fontSize: fs(11) }}>Bank Received <span style={{ float: "right", marginRight: 8 }}>{fmt(bill.bank)}.00 <i>Cr</i></span></div>}
              {due > 0 && <div style={{ paddingLeft: 12, fontSize: fs(11) }}>On Account (Outstanding) <span style={{ float: "right", marginRight: 8 }}>{fmt(due)}.00 <i>Dr</i></span></div>}
              {bill.cash === 0 && bill.bank === 0 && due === 0 && <div style={{ paddingLeft: 12, fontSize: fs(11), color: "#333" }}>—</div>}
            </td>
          </tr>
        )}
        <tr><td style={{ ...td, height: 40 }} colSpan={7}>&nbsp;</td></tr>
        {bm.totals?.visible && (
          <tr>
            <td style={{ ...td, textAlign: "right", fontWeight: 700 }} colSpan={3}>{lbl("totals", "Total")}</td>
            <td style={{ ...td, textAlign: "right", fontWeight: 700 }}>{totalQty.toFixed(2)} BAG</td>
            <td style={td} colSpan={2}></td>
            <td style={{ ...td, textAlign: "right", fontWeight: 700 }}>₹ {fmt(bill.total)}.00</td>
          </tr>
        )}
      </tbody>
    </table>
  );

  const renderAmountWords = () => (
    <table key="amountWords" style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed", textAlign: "left" }}>
      <tbody>
        <tr>
          <td style={td}>
            <div style={label}>{lbl("amountWords", "Amount Chargeable (in words)")}</div>
            <div style={{ fontWeight: 700 }}>INR {inWords(bill.total)} Only</div>
          </td>
          <td style={{ ...td, width: "30%", textAlign: "right", fontStyle: "italic", fontSize: fs(10) }}>E. & O.E</td>
        </tr>
      </tbody>
    </table>
  );

  const renderDeclarationAndBank = () => {
    const decl = bm.declaration?.visible;
    const bnk = bm.bank?.visible;
    if (!decl && !bnk) return null;
    return (
      <table key="decbank" style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed", textAlign: "left" }}>
        <tbody>
          <tr>
            {decl ? (
              <td style={td}>
                <div style={{ fontWeight: 700, textDecoration: "underline", fontSize: fs(11) }}>{lbl("declaration", "Declaration")}</div>
                <div style={{ fontSize: fs(10) }}>We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.</div>
              </td>
            ) : <td style={td}>&nbsp;</td>}
            {bnk ? (
              <td style={td}>
                <div style={{ fontWeight: 700, fontSize: fs(11) }}>{lbl("bank", "Company's Bank Details")}</div>
                <div style={{ fontSize: fs(10) }}>A/c Holder's Name : {BANK.holder}</div>
                <div style={{ fontSize: fs(10) }}>Bank Name : {BANK.name}</div>
                <div style={{ fontSize: fs(10) }}>A/c No. : {BANK.acNo}</div>
                <div style={{ fontSize: fs(10) }}>Branch & IFS Code : {BANK.branchIfsc}</div>
              </td>
            ) : <td style={td}>&nbsp;</td>}
          </tr>
        </tbody>
      </table>
    );
  };

  const renderSignature = () => (
    <table key="signature" style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed", textAlign: "left" }}>
      <tbody>
        <tr>
          <td style={{ ...td, height: 50 }}>
            <div style={{ fontSize: fs(10) }}>{lbl("signature", "Customer's Seal and Signature")}</div>
          </td>
          <td style={{ ...td, textAlign: "right" }}>
            <div style={{ fontSize: fs(10) }}>for <strong>{SELLER.name}</strong></div>
            <div style={{ marginTop: 30, fontSize: fs(10) }}>Authorised Signatory</div>
          </td>
        </tr>
      </tbody>
    </table>
  );

  const renderFooter = () => (
    <div key="footer" style={{ textAlign: "center", fontSize: fs(10), fontStyle: "italic", marginTop: 6 }}>
      {lbl("footer", "This is a Computer Generated Invoice")}
    </div>
  );

  const renderers: Record<string, () => React.ReactNode> = {
    title: renderTitle,
    header: renderHeader,
    items: renderItems,
    billDetails: () => null,
    totals: () => null,
    amountWords: renderAmountWords,
    declaration: renderDeclarationAndBank,
    bank: () => null,
    signature: renderSignature,
    footer: renderFooter,
  };

  return (
    <>
      <style>{pageStyle}</style>
      <div
        className="print-only print-page-a4"
        style={{
          padding: 20,
          fontFamily: "Arial, Helvetica, sans-serif",
          color: "#000",
          background: "#fff",
          maxWidth: 780,
          margin: "0 auto",
          textAlign: settings.a4.align,
        }}
      >
        {orderedBlocks(settings.a4.blocks).map((b) => renderers[b.id]?.())}
      </div>
    </>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   Thermal Bill — pure black & white, html2canvas-safe inline styles.
   No oklch / lab / color-mix. No textShadow with mm units (canvas bug).
   whiteSpace: "pre-wrap" so height is computed correctly off-screen.
═══════════════════════════════════════════════════════════════════ */
function ThermalBill({ bill, settings }: { bill: Bill; settings: S }) {
  const SELLER = settings.seller;
  const BANK = settings.bank;
  const t = settings.thermal;
  const due = Math.max(0, bill.total - bill.bank - bill.cash);
  const totalQty = bill.items.reduce((s, i) => s + i.qty, 0);
  const dateFmt = (() => {
    const d = new Date(bill.date);
    return `${String(d.getDate()).padStart(2, "0")}-${d.toLocaleString("en-GB", { month: "short" })}-${String(d.getFullYear()).slice(2)}`;
  })();

  const W = Math.max(20, Math.floor(t.charsPerLine));
  const line = (ch = "-") => ch.repeat(W);
  const row = (l: string, r: string) => {
    const space = Math.max(1, W - l.length - r.length);
    return l + " ".repeat(space) + r;
  };
  const bm = blockMap(t.blocks);
  const lbl = (id: string, fallback: string) => bm[id]?.label || fallback;

  const pageStyle = `@page { size: ${t.widthMm}mm auto; margin: ${t.marginMm}mm 0; }`;

  // Shared safe inline style for every thermal element
  const base: React.CSSProperties = {
    color: "#000",
    background: "#fff",
  };

  const renderers: Record<string, () => React.ReactNode> = {
    sellerHeader: () => (
      <div key="sh" style={base}>
        <div style={{ ...base, textAlign: "center", fontWeight: 900, fontSize: t.fontPx + 2, whiteSpace: "normal", wordBreak: "break-word" }}>{SELLER.name}</div>
        <div style={{ ...base, textAlign: "center", fontSize: t.fontPx - 1, whiteSpace: "normal", wordBreak: "break-word", overflowWrap: "break-word" }}>
          {SELLER.address.split("\n").map((l, i) => (
            <div key={i} style={{ ...base, whiteSpace: "normal", wordBreak: "break-word" }}>{l}</div>
          ))}
        </div>
        <div style={{ ...base, textAlign: "center", fontSize: t.fontPx - 1 }}>GSTIN: {SELLER.gstin}</div>
        <div style={{ ...base, textAlign: "center", fontSize: t.fontPx - 1 }}>Ph: {SELLER.contact}</div>
        <div style={base}>{line("=")}</div>
      </div>
    ),
    title: () => (
      <div key="t" style={base}>
        <div style={{ ...base, textAlign: "center", fontWeight: 900, fontSize: t.fontPx + 1 }}>{lbl("title", "BILL OF SUPPLY")}</div>
        <div style={base}>{line("=")}</div>
      </div>
    ),
    invoiceMeta: () => (
      <div key="im" style={{ ...base, fontSize: t.fontPx + 1, fontWeight: 900 }}>{row(`Inv: ${bill.billNo || "-"}`, dateFmt)}</div>
    ),
    customer: () => (
      <div key="c" style={base}>
        <div style={base}>Customer: {bill.cust}</div>
        {bill.custCode && <div style={{ ...base, fontSize: t.fontPx - 1 }}>Code: {bill.custCode}</div>}
        {bill.custPhone && <div style={{ ...base, fontSize: t.fontPx - 1 }}>Ph: {bill.custPhone}</div>}
        <div style={base}>{line()}</div>
      </div>
    ),
    items: () => (
      <div key="it" style={base}>
        <div style={{ ...base, fontWeight: 900 }}>{row("Item  Qty x Rate", "Amount")}</div>
        <div style={base}>{line()}</div>
        {bill.items.map((it, i) => (
          <div key={i} style={base}>
            <div style={base}>{it.goods} {it.kg ? `${it.kg}KG` : ""} ({it.code})</div>
            <div style={base}>{row(`  ${it.qty} x ${fmt(it.price)}`, fmt(it.total))}</div>
          </div>
        ))}
        <div style={base}>{line()}</div>
      </div>
    ),
    totals: () => (
      <div key="tot" style={base}>
        <div style={{ ...base, fontWeight: 900, fontSize: t.fontPx + 1 }}>{row(`Bags: ${totalQty}`, `TOTAL Rs.${fmt(bill.total)}`)}</div>
        <div style={base}>{line()}</div>
      </div>
    ),
    payments: () => (
      <div key="pay" style={base}>
        {bill.cash > 0 && <div style={base}>{row("Cash Received", `Rs.${fmt(bill.cash)}`)}</div>}
        {bill.bank > 0 && <div style={base}>{row("Bank Received", `Rs.${fmt(bill.bank)}`)}</div>}
        {due > 0 && <div style={{ ...base, fontWeight: 900 }}>{row("On Account (Due)", `Rs.${fmt(due)}`)}</div>}
        <div style={base}>{line()}</div>
      </div>
    ),
    amountWords: () => (
      <div key="aw" style={base}>
        <div style={{ ...base, fontSize: t.fontPx - 1 }}>{lbl("amountWords", "Amt in words:")}</div>
        <div style={{ ...base, fontSize: t.fontPx - 1, fontWeight: 900, whiteSpace: "pre-wrap" }}>INR {inWords(bill.total)} Only</div>
        <div style={base}>{line()}</div>
      </div>
    ),
    bank: () => (
      <div key="bk" style={base}>
        <div style={{ ...base, fontSize: t.fontPx - 2 }}>Bank: {BANK.name} A/c {BANK.acNo}</div>
        <div style={{ ...base, fontSize: t.fontPx - 2 }}>IFSC: {BANK.ifsc || BANK.branchIfsc}</div>
        <div style={base}>{line("=")}</div>
      </div>
    ),
    footer: () => (
      <div key="ft" style={base}>
        <div style={{ ...base, textAlign: "center", fontSize: t.fontPx - 1 }}>{lbl("footer", "Thank you, Visit again!")}</div>
        <div style={{ ...base, textAlign: "center", fontSize: t.fontPx - 2, marginTop: 4 }}>** Computer Generated Bill **</div>
        <div style={{ height: 30 }} />
      </div>
    ),
  };

  return (
    <>
      <style>{pageStyle}</style>
      <div
        className="print-only print-page-thermal thermal-crisp"
        style={{
          /* Layout */
          width: `${t.widthMm}mm`,
          minWidth: "280px",       /* fallback for off-screen capture */
          margin: "0 auto",
          padding: `${t.marginMm}mm 4px`,
          /* Typography */
          fontFamily: "'Courier New', Courier, monospace",
          fontSize: t.fontPx,
          lineHeight: t.lineHeight,
          fontWeight: t.boldness,
          textAlign: t.align,
          /* Strict B&W — no modern color functions */
          color: "#000",
          background: "#fff",
          backgroundColor: "#fff",
          /* Wrap correctly off-screen */
          whiteSpace: "pre-wrap",
          overflowWrap: "break-word",
          /* Print fidelity */
          WebkitPrintColorAdjust: "exact",
          printColorAdjust: "exact",
        } as React.CSSProperties}
      >
        {orderedBlocks(t.blocks).map((b) => renderers[b.id]?.())}
      </div>
    </>
  );
}
