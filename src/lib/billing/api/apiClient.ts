// src/lib/billing/api/apiClient.ts
//
// Thin wrapper around fetch() for talking to the AuditTrail Pro backend.
//
// AUTH: the backend requires a JWT. Since the frontend's lock screen only
// uses a local PIN (not a real login), this client logs in automatically
// using a fixed username/password and caches the token. The token is
// refreshed automatically on expiry (401 response) or if missing.
//
// SECURITY NOTE: these credentials live in the frontend bundle and can be
// read by anyone who opens devtools or views the built JS. This is only
// appropriate for an app that stays on a local/private network. If this
// app is ever deployed publicly, this approach needs to be replaced.

const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:4000/api";

// Change these to match a real account on your backend (see database/setup.js
// for the seeded default, or your own admin user if you changed it).
const AUTH_USERNAME = import.meta.env.VITE_API_USERNAME || "superadmin";
const AUTH_PASSWORD = import.meta.env.VITE_API_PASSWORD || "Admin@1234";

const TOKEN_KEY = "adm_auth_token";

export class ApiError extends Error {
  status: number;
  body: unknown;
  constructor(message: string, status: number, body?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

type ApiEnvelope<T> = {
  success: boolean;
  message: string;
  data: T;
  errors?: unknown[];
};

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}
function setToken(token: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(TOKEN_KEY, token);
}
function clearToken() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(TOKEN_KEY);
}

// Avoid firing multiple concurrent logins if several requests 401 at once.
let loginPromise: Promise<string> | null = null;

async function login(): Promise<string> {
  if (loginPromise) return loginPromise;

  loginPromise = (async () => {
    const res = await fetch(`${BASE_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: AUTH_USERNAME, password: AUTH_PASSWORD }),
    });

    if (!res.ok) {
      throw new ApiError("Auto-login to backend failed. Check credentials.", res.status);
    }

    const json: ApiEnvelope<{ token: string; accessToken?: string }> = await res.json();
    // Backend may return the token under different keys depending on
    // authController.js — try the common ones.
    const data: any = json.data;
    const token = data?.token || data?.accessToken || data?.access_token;
    if (!token) {
      throw new ApiError("Login succeeded but no token was returned by the backend.", 500);
    }

    setToken(token);
    return token;
  })();

  try {
    return await loginPromise;
  } finally {
    loginPromise = null;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  _retry = false,
): Promise<T> {
  const url = path.startsWith("http") ? path : `${BASE_URL}${path}`;
  let token = getToken();
  if (!token) {
    token = await login();
  }

  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...(options.headers || {}),
      },
    });
  } catch (err) {
    throw new ApiError(
      `Could not reach the server at ${BASE_URL}. Is the backend running?`,
      0,
    );
  }

  // Token missing/expired/invalid — log in again once, then retry the request.
  if (res.status === 401 && !_retry) {
    clearToken();
    await login();
    return apiFetch<T>(path, options, true);
  }

  if (res.status === 204) return undefined as T;

  let json: ApiEnvelope<T> | undefined;
  try {
    json = await res.json();
  } catch {
    // Non-JSON response body
  }

  if (!res.ok) {
    const message = json?.message || `Request failed (${res.status})`;
    throw new ApiError(message, res.status, json);
  }

  return (json?.data ?? (undefined as T)) as T;
}

export const apiGet = <T>(path: string) => apiFetch<T>(path, { method: "GET" });

export const apiPost = <T>(path: string, body?: unknown) =>
  apiFetch<T>(path, { method: "POST", body: body !== undefined ? JSON.stringify(body) : undefined });

export const apiPut = <T>(path: string, body?: unknown) =>
  apiFetch<T>(path, { method: "PUT", body: body !== undefined ? JSON.stringify(body) : undefined });

export const apiPatch = <T>(path: string, body?: unknown) =>
  apiFetch<T>(path, { method: "PATCH", body: body !== undefined ? JSON.stringify(body) : undefined });

export const apiDelete = <T>(path: string) => apiFetch<T>(path, { method: "DELETE" });
