/**
 * Installs the service worker (production only) and reports when a new version
 * is waiting, so the app can offer "Update now" instead of changing under the user.
 */
let waitingWorker = null;
const listeners = new Set();
let installEvent = null;
const installListeners = new Set();

export function onUpdateReady(fn) {
  listeners.add(fn);
  if (waitingWorker) fn();
  return () => listeners.delete(fn);
}

export function applyUpdate() {
  if (!waitingWorker) return window.location.reload();
  navigator.serviceWorker.addEventListener("controllerchange", () => window.location.reload(), { once: true });
  waitingWorker.postMessage({ type: "SKIP_WAITING" });
}

export function onInstallAvailable(fn) {
  installListeners.add(fn);
  fn(Boolean(installEvent));
  return () => installListeners.delete(fn);
}

export async function promptInstall() {
  if (!installEvent) return false;
  installEvent.prompt();
  const choice = await installEvent.userChoice.catch(() => null);
  installEvent = null;
  installListeners.forEach((f) => f(false));
  return choice?.outcome === "accepted";
}

export function registerPwa() {
  if (typeof window === "undefined") return;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installEvent = e;
    installListeners.forEach((f) => f(true));
  });
  if (!("serviceWorker" in navigator) || import.meta.env.DEV) return;
  window.addEventListener("load", async () => {
    try {
      const reg = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL });
      const ready = (w) => {
        waitingWorker = w;
        listeners.forEach((f) => f());
      };
      if (reg.waiting && navigator.serviceWorker.controller) ready(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const w = reg.installing;
        w?.addEventListener("statechange", () => {
          if (w.state === "installed" && navigator.serviceWorker.controller) ready(w);
        });
      });
      // Check for a new version every 30 minutes while the app is open.
      setInterval(() => reg.update().catch(() => {}), 30 * 60e3);
    } catch {
      /* the app works without offline support */
    }
  });
}
