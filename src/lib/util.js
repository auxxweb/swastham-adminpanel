import { SITE_URL } from "./api.js";

const dtf = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });
const dttf = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export const fmtDate = (d) => (d ? dtf.format(new Date(d)) : "—");
export const fmtDateTime = (d) => (d ? dttf.format(new Date(d)) : "—");

export function timeAgo(d) {
  if (!d) return "";
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr${h === 1 ? "" : "s"} ago`;
  const days = Math.round(h / 24);
  if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`;
  return fmtDate(d);
}

/** For <input type="datetime-local">. */
export function toLocalInput(d) {
  if (!d) return "";
  const x = new Date(d);
  const pad = (n) => String(n).padStart(2, "0");
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}T${pad(x.getHours())}:${pad(x.getMinutes())}`;
}

export const slugify = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);

export const fmtBytes = (n) => (!n ? "" : n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

/** A displayable URL for any image reference: uploaded media or one of the website's built-in images. */
export function imageSrc(ref, width = 480) {
  if (!ref) return null;
  if (typeof ref === "string") return `${SITE_URL}/images/projects/${ref}-${width}.jpg`;
  if (ref.missing) return null;
  if (ref.url) {
    if (/^https:\/\/res\.cloudinary\.com\//.test(ref.url) && ref.type !== "video") return ref.url.replace(/\/upload\/(?:[a-z]_[^/]*\/)*/, `/upload/f_auto,q_auto,c_limit,w_${width}/`);
    return ref.url;
  }
  if (ref.local) return `${SITE_URL}/images/projects/${ref.local}-${width}.jpg`;
  return null;
}

/** Website address for a piece of content (mirrors the server's publicPath). */
export function publicPath(resource, d = {}) {
  switch (resource) {
    case "pages": {
      if (d.system && d.key) return { privacy: "/privacy/", terms: "/terms/" }[d.key] || `/${d.key}/`;
      return d.slug ? `/${d.slug}/` : "/";
    }
    case "projects":
      return d.slug ? `/projects/${d.collectionSlug || "all"}/${d.slug}/` : "/projects/";
    case "project-collections":
      return d.slug ? `/projects/${d.slug}/` : "/projects/";
    case "services":
      return d.slug ? `/services/${d.slug}/` : "/services/";
    case "blogs":
      return d.slug ? `/blogs/${d.slug}/` : "/blogs/";
    case "blog-categories":
      return "/blogs/";
    case "manufacturing":
      return "/manufacturing/";
    case "gallery":
    case "gallery-categories":
      return "/gallery/";
    case "testimonials":
      return "/testimonials/";
    case "faqs":
      return "/faq/";
    case "settings":
    case "forms":
      return "/contact/";
    default:
      return "/";
  }
}

export const deepClone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
export const sameJson = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
export const newKey = () => Math.random().toString(36).slice(2, 10);

/** Read/write a nested value by dotted path ("hero.primary.label"). */
export function getIn(obj, path) {
  return path.split(".").reduce((o, k) => (o == null ? o : o[k]), obj);
}
