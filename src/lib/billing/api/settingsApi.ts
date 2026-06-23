// src/lib/billing/api/settingsApi.ts
import { apiGet, apiPut } from "./apiClient";
import type { PrintSettings } from "../settings";

// Backend stores the whole settings object as one JSON blob (print_settings.settings_json),
// so there's no field mapping needed here — it's the same shape in and out.

export async function fetchSettings(): Promise<PrintSettings | null> {
  return apiGet<PrintSettings | null>("/settings");
}

export async function saveSettings(settings: PrintSettings): Promise<PrintSettings> {
  return apiPut<PrintSettings>("/settings", settings);
}
