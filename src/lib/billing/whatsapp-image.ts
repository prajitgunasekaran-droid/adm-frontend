import html2canvas from "html2canvas";
import { createRoot } from "react-dom/client";
import { createElement } from "react";
import type { Bill } from "./types";
import { PrintBill } from "@/components/billing/PrintBill";
import { normalizePhone } from "./whatsapp";

/**
 * Capture width — wide enough to match the A4 bill's maxWidth (780px) + padding.
 * Switching to A4 format gives much larger fonts and a clearly readable invoice image.
 */
const CAPTURE_WIDTH = 820;

/**
 * Renders the A4 PrintBill off-screen and captures it as a high-resolution PNG Blob.
 *
 * Why A4 instead of thermal?
 *   Thermal uses 74 mm / 13 px fonts → blurry when shared.
 *   A4 uses 11–13 px fonts across a 780 px canvas, captured at 3× → crisp.
 */
export async function renderBillImage(bill: Bill): Promise<Blob> {
  /* ── 1. Off-screen host ── */
  const host = document.createElement("div");
  host.setAttribute("data-wa-host", "1");
  host.style.cssText = [
    "position:absolute",
    "left:-9999px",
    "top:0",
    `width:${CAPTURE_WIDTH}px`,
    "background:#fff",
    "overflow:visible",
  ].join(";");
  document.body.appendChild(host);

  /* ── 2. Scoped style: make print-only visible + force strict B&W ── */
  const styleEl = document.createElement("style");
  styleEl.setAttribute("data-wa-style", "1");
  styleEl.textContent = `
    [data-wa-host] .print-only,
    [data-wa-host] .print-page-thermal,
    [data-wa-host] .print-page-a4 { display: block !important; }

    [data-wa-host] *,
    [data-wa-host] {
      color: #000 !important;
      background: #fff !important;
      background-color: #fff !important;
      background-image: none !important;
      border-color: #000 !important;
      box-shadow: none !important;
      text-shadow: none !important;
    }

    /* Make A4 bill fill the full capture container */
    [data-wa-host] .print-page-a4 {
      max-width: ${CAPTURE_WIDTH}px !important;
      width: ${CAPTURE_WIDTH}px !important;
    }
  `;
  document.head.appendChild(styleEl);

  /* ── 3. Mount React – A4 format for a clear, detailed invoice image ── */
  const mount = document.createElement("div");
  mount.style.cssText = `background:#fff;width:${CAPTURE_WIDTH}px;`;
  host.appendChild(mount);

  const root = createRoot(mount);
  root.render(createElement(PrintBill, { bill, format: "a4" }));

  /* ── 4. Wait for render + fonts ── */
  await new Promise((r) => setTimeout(r, 800));
  try { if (document.fonts?.ready) await document.fonts.ready; } catch { /* noop */ }

  try {
    /* ── 5. Find the bill element ── */
    const billEl =
      mount.querySelector<HTMLElement>(".print-page-a4") ||
      mount.querySelector<HTMLElement>(".print-page-thermal") ||
      (mount.firstElementChild as HTMLElement) ||
      mount;

    billEl.style.setProperty("display", "block", "important");

    /* ── 6. Capture at 3× scale → ~2460 px wide — sharp on any screen ── */
    const captureW = Math.max(billEl.scrollWidth, CAPTURE_WIDTH);
    const canvas = await html2canvas(billEl, {
      backgroundColor: "#ffffff",
      scale: 3,
      useCORS: true,
      logging: false,
      width: captureW,
      height: billEl.scrollHeight || 900,
      windowWidth: CAPTURE_WIDTH,
      onclone: (_doc: Document, cloned: HTMLElement) => {
        cloned.querySelectorAll<HTMLElement>("*").forEach((el) => {
          // Strip unsupported modern color functions (oklch/lab/color-mix)
          const raw = el.getAttribute("style") || "";
          if (/oklch|oklab|lab\(|lch\(|color-mix/i.test(raw)) {
            const safe = raw
              .split(";")
              .map((s) => s.trim())
              .filter((s) => s && !/^\s*(color|background|border-color)/i.test(s))
              .join(";");
            el.setAttribute("style", safe);
          }
          // Ensure bill elements are visible in the cloned document
          if (
            el.classList.contains("print-only") ||
            el.classList.contains("print-page-thermal") ||
            el.classList.contains("print-page-a4")
          ) {
            el.style.setProperty("display", "block", "important");
          }
        });
      },
    });

    /* ── 7. Canvas → PNG Blob ── */
    const blob: Blob = await new Promise((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("canvas.toBlob returned null — canvas may be empty"))),
        "image/png",
      ),
    );

    return blob;
  } finally {
    setTimeout(() => {
      try { root.unmount(); } catch { /* noop */ }
      document.querySelectorAll("[data-wa-host]").forEach((el) => el.remove());
      document.querySelectorAll("[data-wa-style]").forEach((el) => el.remove());
    }, 300);
  }
}

/**
 * Shares the bill as a clear A4 invoice image via WhatsApp.
 *
 * Why we open WhatsApp BEFORE the async image generation:
 *   Browsers only allow window.open() while a user-gesture event is active.
 *   Once we hit the first `await` (renderBillImage takes ~1 s), that context
 *   is gone and the popup gets silently blocked.  Opening the window
 *   synchronously at the top of this function — before any await — keeps us
 *   inside the gesture window.
 *
 * Paths:
 *   A) Mobile with Web Share API → native share sheet (user picks WhatsApp).
 *   B) Desktop / unsupported     → WhatsApp opens immediately in a new tab,
 *                                   then image downloads so user can attach it.
 */
export async function shareBillImageViaWhatsApp(
  bill: Bill,
  phoneRaw?: string,
): Promise<{ ok: boolean; error?: string; downloadedAs?: string }> {
  try {
    const phone    = normalizePhone(phoneRaw);
    const filename = `Invoice-${bill.billNo || bill.id}.png`;
    const shareTitle = `Invoice ${bill.billNo}`;
    const shareText  = `Invoice ${bill.billNo} — ${bill.cust}`;

    /* Build WhatsApp URL */
    const isMobile = /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent);
    const msgText  = encodeURIComponent(
      `Invoice ${bill.billNo} for ${bill.cust} — please find the attached invoice image.`,
    );
    const waUrl = isMobile
      ? phone ? `https://wa.me/${phone}?text=${msgText}` : `https://wa.me/?text=${msgText}`
      : phone
        ? `https://web.whatsapp.com/send?phone=${phone}&text=${msgText}`
        : `https://web.whatsapp.com/send?text=${msgText}`;

    /* ── Detect Web Share API capability (no async needed) ── */
    const dummyFile = new File([new Uint8Array(1)], filename, { type: "image/png" });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    const canWebShare =
      typeof navigator.share === "function" && nav.canShare?.({ files: [dummyFile] }) === true;

    /* ── CRITICAL: Open WhatsApp NOW — synchronously, before any await ── */
    // On desktop paths, window.open must be called while the click-event
    // gesture is still active; after `await renderBillImage` it is not.
    let waWindow: Window | null = null;
    if (!canWebShare && typeof window !== "undefined") {
      waWindow = window.open(waUrl, "_blank", "noopener,noreferrer");
    }

    /* ── Generate bill image (async — user gesture already handled above) ── */
    const blob = await renderBillImage(bill);
    const file = new File([blob], filename, { type: "image/png" });

    // Persist share log for dashboard stats
    try {
      const prev = JSON.parse(localStorage.getItem("adm_wa_log_v1") || "[]");
      prev.push({ billNo: bill.billNo, cust: bill.cust, at: Date.now() });
      localStorage.setItem("adm_wa_log_v1", JSON.stringify(prev.slice(-50)));
    } catch { /* noop */ }

    /* ── Path A: Web Share API (Android / iOS Chrome, Safari 15+) ── */
    if (canWebShare) {
      try {
        await navigator.share({ files: [file], title: shareTitle, text: shareText });
        return { ok: true };
      } catch (e: unknown) {
        if ((e as { name?: string })?.name === "AbortError") return { ok: true };
        // share failed → fall through to download path
      }
    }

    /* ── Path B: Download image (WhatsApp tab already opened above) ── */
    const objUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href   = objUrl;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 6000);

    // If the initial window.open was popup-blocked, try once more as last resort
    if (!waWindow) {
      window.open(waUrl, "_blank", "noopener,noreferrer");
    }

    return { ok: true, downloadedAs: filename };
  } catch (e: unknown) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Could not generate bill image",
    };
  }
}
