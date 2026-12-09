/**
 * Talks to the Swastam API.
 *  • The access token lives only in memory (never localStorage).
 *  • The long-lived session is an HttpOnly cookie the browser sends to /admin/auth only.
 *  • Every request carries X-Swastam-Admin: 1 (the server's CSRF check).
 *  • An expired access token is refreshed once, transparently.
 * Failures always throw an ApiError with a message that can be shown as-is,
 * so the UI never reports success for something that didn't happen.
 */
// Accepts the address with or without /api/v1.
export const API_URL = `${(import.meta.env.VITE_API_URL || "http://localhost:4000").trim().replace(/\/+$/, "").replace(/\/api\/v1$/, "")}/api/v1`;
export const SITE_URL = (import.meta.env.VITE_SITE_URL || "https://swastaminteriors.com").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(status, message, { code, details } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
  /** Field errors as { "hero.heading": "message" }. */
  get fieldErrors() {
    const out = {};
    for (const e of this.details?.errors || []) if (e.path && !out[e.path]) out[e.path] = e.message;
    return out;
  }
}

let accessToken = null;
let refreshing = null;
let onSignedOut = () => {};

export const setAccessToken = (t) => (accessToken = t);
export const setSignedOutHandler = (fn) => (onSignedOut = fn);

async function send(path, { method = "GET", body, form, signal, raw } = {}) {
  const headers = { "X-Swastam-Admin": "1", Accept: raw ? "*/*" : "application/json" };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(`${API_URL}/admin${path}`, { method, headers, body: payload, credentials: "include", signal, cache: "no-store" });
  } catch (err) {
    if (err?.name === "AbortError") throw err;
    throw new ApiError(0, navigator.onLine === false ? "You're offline. Reconnect to the internet and try again." : "Can't reach the Swastam server right now. Please try again in a moment.", { code: "NETWORK" });
  }
  if (raw && res.ok) return res;
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* not JSON */
  }
  if (!res.ok || !json || json.success !== true) {
    const message = json?.message || (res.status >= 500 ? "The server had a problem. Nothing was changed. Please try again." : `Request failed (${res.status}).`);
    throw new ApiError(res.status, message, { code: json?.code, details: json?.details });
  }
  return json;
}

async function refreshToken() {
  if (!refreshing) {
    refreshing = send("/auth/refresh", { method: "POST" })
      .then((r) => {
        accessToken = r.data.accessToken;
        return r.data;
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

/** Returns { data, meta, message }. */
export async function api(path, opts = {}) {
  try {
    return await send(path, opts);
  } catch (err) {
    const authPath = path.startsWith("/auth/");
    if (err instanceof ApiError && err.status === 401 && !authPath) {
      try {
        await refreshToken();
      } catch {
        accessToken = null;
        onSignedOut();
        throw new ApiError(401, "Your session has ended. Please sign in again.", { code: "SIGNED_OUT" });
      }
      return send(path, opts);
    }
    throw err;
  }
}

export const restoreSession = refreshToken;

export const get = (p, o) => api(p, o).then((r) => r.data);
export const post = (p, body) => api(p, { method: "POST", body });
export const put = (p, body) => api(p, { method: "PUT", body });
export const patch = (p, body) => api(p, { method: "PATCH", body });
export const del = (p) => api(p, { method: "DELETE" });

/** Builds a query string, skipping empty values. */
export function qs(params) {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) if (v !== undefined && v !== null && v !== "") s.set(k, String(v));
  const out = s.toString();
  return out ? `?${out}` : "";
}

/** Downloads a file (CSV export) using the signed-in session. */
export async function download(path, fallbackName) {
  const res = await api(path, { raw: true });
  const blob = await res.blob();
  const cd = res.headers.get("content-disposition") || "";
  const name = /filename="?([^";]+)"?/.exec(cd)?.[1] || fallbackName;
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
