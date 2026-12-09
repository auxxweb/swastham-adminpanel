import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";
import { defineConfig, loadEnv } from "vite";

/**
 * Production-only extras:
 *  • a Content-Security-Policy that only allows this app, the API and the website (for preview)
 *  • a unique build id in the service worker so installed apps pick up new versions
 */
function studioBuild(env) {
  const origin = (u) => {
    try {
      return new URL(u).origin;
    } catch {
      return "";
    }
  };
  const api = origin(env.VITE_API_URL);
  const site = origin(env.VITE_SITE_URL || "https://swastaminteriors.com");
  return {
    name: "swastam-studio-build",
    apply: "build",
    transformIndexHtml(html) {
      const csp = [
        "default-src 'self'",
        `connect-src 'self' ${api}`.trim(),
        // Images: this app, uploaded media (API / Cloudinary) and the website's built-in images.
        `img-src 'self' data: blob: https://res.cloudinary.com ${api} ${site}`.trim(),
        `media-src 'self' blob: https://res.cloudinary.com ${api}`.trim(),
        `frame-src ${site}`,
        "style-src 'self' 'unsafe-inline'",
        "font-src 'self' data:",
        "script-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join("; ");
      return html.replace("<!--CSP-->", `<meta http-equiv="Content-Security-Policy" content="${csp}" />`);
    },
    closeBundle() {
      const sw = path.resolve("dist/sw.js");
      if (fs.existsSync(sw)) fs.writeFileSync(sw, fs.readFileSync(sw, "utf8").replace("__BUILD_ID__", Date.now().toString(36)));
      // Static hosts like GitHub Pages serve 404.html for unknown paths: make it the app,
      // so deep links (e.g. /leads/123) open the studio instead of an error page.
      const index = path.resolve("dist/index.html");
      if (fs.existsSync(index)) fs.copyFileSync(index, path.resolve("dist/404.html"));
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  // BASE_PATH: "/" on its own domain (default), "swastham-adminpanel" for a GitHub Pages project site.
  const base = `/${(process.env.BASE_PATH || "/").replace(/^\/+|\/+$/g, "")}/`.replace(/^\/\/$/, "/");
  return {
    base,
    plugins: [react(), studioBuild(env)],
    // Preferred ports; if taken, Vite moves to the next free one.
    server: { port: 5174, strictPort: false },
    preview: { port: 4174, strictPort: false },
    build: { target: "es2020", sourcemap: false },
  };
});
