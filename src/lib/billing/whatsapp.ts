import type { Bill } from "./types";
import { fmt } from "./store";
import { getSettings } from "./settings";

export const ADMIN_WHATSAPP = "916381740067";

export function formatWhatsAppMessage(bill: Bill): string {
  const settings = getSettings();
  const SELLER = settings.seller;
  const BANK = settings.bank;
  const due = Math.max(0, bill.total - bill.bank - bill.cash);
  const paid = bill.bank + bill.cash;
  const status = due <= 0 ? "FULLY PAID" : paid > 0 ? "PARTIALLY PAID" : "UNPAID";

  let msg = `*INVOICE / BILL OF SUPPLY*\n`;
  msg += `*${SELLER.name}*\n`;
  if (SELLER.address) {
    SELLER.address.split("\n").forEach((line) => {
      if (line.trim()) msg += `${line.trim()}\n`;
    });
  }
  if (SELLER.gstin) msg += `GSTIN: ${SELLER.gstin}\n`;
  if (SELLER.contact) msg += `Ph: ${SELLER.contact}\n`;
  msg += `--------------------------------\n`;
  msg += `*Invoice No:* ${bill.billNo}\n`;
  msg += `*Date:* ${bill.date}\n`;
  msg += `*Customer:* ${bill.cust}\n`;
  if (bill.custCode) msg += `*Code:* ${bill.custCode}\n`;
  if (bill.custPhone) msg += `*Phone:* ${bill.custPhone}\n`;
  msg += `--------------------------------\n`;
  msg += `*Items:*\n`;
  bill.items.forEach((item, i) => {
    msg += `${i + 1}. ${item.goods} (${item.code})\n`;
    msg += `   Qty: ${item.qty} Bag × ₹${fmt(item.price)} = *₹${fmt(item.total)}*\n`;
  });
  msg += `--------------------------------\n`;
  msg += `*Total Amount:* ₹${fmt(bill.total)}\n`;
  if (bill.bank > 0) msg += `Paid (Bank): ₹${fmt(bill.bank)}\n`;
  if (bill.cash > 0) msg += `Paid (Cash): ₹${fmt(bill.cash)}\n`;
  if (due > 0) msg += `*Outstanding Due:* *₹${fmt(due)}*\n`;
  msg += `*Payment Status:* *${status}*\n`;

  if (due > 0 && BANK.acNo) {
    msg += `--------------------------------\n`;
    msg += `*Bank Details for Payment:*\n`;
    msg += `A/c Holder: ${BANK.holder}\n`;
    msg += `Bank: ${BANK.name}\n`;
    msg += `A/c No: ${BANK.acNo}\n`;
    msg += `IFSC: ${BANK.ifsc || BANK.branchIfsc}\n`;
  }
  msg += `--------------------------------\n`;
  msg += `Thank you for your business!`;
  return msg;
}

/** Normalize to digits; auto-prefix 91 for 10-digit Indian numbers. Returns null if invalid. */
export function normalizePhone(raw?: string): string | null {
  if (!raw) return null;
  let digits = raw.replace(/\D/g, "").replace(/^0+/, "");
  if (!digits) return null;
  if (digits.length === 10) digits = "91" + digits;
  if (digits.length < 10 || digits.length > 15) return null;
  return digits;
}

function isMobile(): boolean {
  if (typeof navigator === "undefined") return false;
  return /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent);
}

/**
 * Open WhatsApp with prefilled invoice text. Tries wa.me first, falls back to api.whatsapp.com.
 * Returns true if a window was opened.
 */
export function openWhatsApp(bill: Bill, phoneRaw?: string): { ok: boolean; error?: string; fallbackUrl?: string } {
  const phone = normalizePhone(phoneRaw);
  if (phoneRaw && !phone) {
    return { ok: false, error: "Invalid phone number. Enter at least 10 digits." };
  }
  const text = encodeURIComponent(formatWhatsAppMessage(bill));
  const base = isMobile() ? "https://wa.me" : "https://web.whatsapp.com/send";
  const primary = isMobile()
    ? (phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`)
    : (phone ? `https://web.whatsapp.com/send?phone=${phone}&text=${text}` : `https://web.whatsapp.com/send?text=${text}`);
  const fallback = phone
    ? `https://api.whatsapp.com/send?phone=${phone}&text=${text}`
    : `https://api.whatsapp.com/send?text=${text}`;

  if (typeof window === "undefined") return { ok: false, error: "Not in browser", fallbackUrl: fallback };
  try {
    const w = window.open(primary, "_blank", "noopener,noreferrer");
    if (!w) {
      // Popup blocked — provide fallback link
      return { ok: false, error: "Popup blocked. Use fallback link.", fallbackUrl: fallback };
    }
    return { ok: true };
  } catch {
    try {
      window.location.href = fallback;
      return { ok: true };
    } catch {
      return { ok: false, error: "Could not open WhatsApp.", fallbackUrl: fallback };
    }
  }
}

export function sendToAdmin(bill: Bill) {
  return openWhatsApp(bill, ADMIN_WHATSAPP);
}
