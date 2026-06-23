// Local-only passcode lock. No network. Hash stored in localStorage.
import { useCallback, useEffect, useState } from "react";

const PASS_KEY = "adm_lock_pass_v1";
const SESSION_KEY = "adm_lock_session_v1";
const IDLE_MS = 30 * 60 * 1000; // 30 minutes idle auto-lock

async function sha256(text: string): Promise<string> {
  const buf = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function hasPasscode(): boolean {
  if (typeof window === "undefined") return false;
  return !!localStorage.getItem(PASS_KEY);
}

export async function setPasscode(pin: string): Promise<void> {
  const h = await sha256(pin);
  localStorage.setItem(PASS_KEY, h);
  sessionStorage.setItem(SESSION_KEY, String(Date.now()));
}

export async function verifyPasscode(pin: string): Promise<boolean> {
  const stored = localStorage.getItem(PASS_KEY);
  if (!stored) return false;
  const h = await sha256(pin);
  if (h === stored) {
    sessionStorage.setItem(SESSION_KEY, String(Date.now()));
    return true;
  }
  return false;
}

export function clearSession() {
  sessionStorage.removeItem(SESSION_KEY);
}

export function isSessionValid(): boolean {
  const t = sessionStorage.getItem(SESSION_KEY);
  if (!t) return false;
  const ts = Number(t);
  if (!ts || Date.now() - ts > IDLE_MS) {
    sessionStorage.removeItem(SESSION_KEY);
    return false;
  }
  return true;
}

export function touchSession() {
  if (sessionStorage.getItem(SESSION_KEY)) {
    sessionStorage.setItem(SESSION_KEY, String(Date.now()));
  }
}

export function resetEverything() {
  // Wipe all local data (lock + bills + customers + settings + inventory overrides)
  const keysToWipe = [
    PASS_KEY,
    "adm_bills_v1",
    "adm_ctr_v1",
    "adm_customers_v1",
    "adm_payments_v1",
    "adm_print_settings_v1",
    "adm_inventory_custom_v1",
    "adm_inventory_overrides_v1",
    "adm_inventory_hidden_v1",
    "adm_last_preview_a4",
    "adm_last_preview_thermal",
  ];
  keysToWipe.forEach((k) => localStorage.removeItem(k));
  sessionStorage.removeItem(SESSION_KEY);
}

export function useLock() {
  const [unlocked, setUnlocked] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setUnlocked(isSessionValid());
    setReady(true);

    // Auto-lock on idle
    let last = Date.now();
    const onActivity = () => {
      last = Date.now();
      touchSession();
    };
    const events = ["mousedown", "keydown", "touchstart"];
    events.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));
    const interval = setInterval(() => {
      if (Date.now() - last > IDLE_MS) {
        clearSession();
        setUnlocked(false);
      }
    }, 60_000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, onActivity));
      clearInterval(interval);
    };
  }, []);

  const lock = useCallback(() => {
    clearSession();
    setUnlocked(false);
  }, []);

  const unlock = useCallback(() => setUnlocked(true), []);

  return { ready, unlocked, lock, unlock };
}
