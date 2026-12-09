import { useCallback, useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { api, post } from "../lib/api.js";
import { useAuth } from "../lib/auth.jsx";
import { useOnline } from "../lib/hooks.js";
import { applyUpdate, onInstallAvailable, onUpdateReady, promptInstall } from "../lib/pwa.js";
import { timeAgo } from "../lib/util.js";
import Icon from "./Icon.jsx";
import { IconButton } from "./ui.jsx";

// Resources edited with "settings" permission; everything else needs "content".
const SETTINGS_RESOURCES = new Set(["settings", "forms"]);

export const NAV = [
  { label: "Dashboard", to: "/", icon: "dashboard", perm: "dashboard", end: true },
  {
    group: "Website",
    items: [
      { label: "Homepage", to: "/content/homepage", icon: "home", resource: "homepage" },
      { label: "Pages", to: "/content/pages", icon: "page", resource: "pages" },
      { label: "Navigation", to: "/content/navigation", icon: "nav", resource: "navigation" },
      { label: "Contact & site details", to: "/content/settings", icon: "globe", resource: "settings" },
      { label: "Search engines", to: "/content/seo", icon: "search", resource: "seo" },
    ],
  },
  {
    group: "Portfolio",
    items: [
      { label: "Projects", to: "/content/projects", icon: "folder", resource: "projects", also: ["/content/project-collections"] },
      { label: "Services", to: "/content/services", icon: "services", resource: "services" },
      { label: "Manufacturing", to: "/content/manufacturing", icon: "factory", resource: "manufacturing" },
      { label: "Gallery", to: "/content/gallery", icon: "grid", resource: "gallery", also: ["/content/gallery-categories"] },
      { label: "Journal", to: "/content/blogs", icon: "book", resource: "blogs", also: ["/content/blog-categories"] },
      { label: "Testimonials", to: "/content/testimonials", icon: "quote", resource: "testimonials" },
      { label: "Questions & answers", to: "/content/faqs", icon: "help", resource: "faqs" },
    ],
  },
  {
    group: "Enquiries",
    items: [
      { label: "Leads", to: "/leads", icon: "inbox", perm: "leads" },
      { label: "Enquiry form", to: "/content/forms", icon: "form", resource: "forms" },
    ],
  },
  { group: "Library", items: [{ label: "Media library", to: "/media", icon: "image", perm: "media" }] },
  {
    group: "Administration",
    items: [
      { label: "Users", to: "/users", icon: "users", perm: "users" },
      { label: "Activity log", to: "/activity", icon: "activity", perm: "activity" },
      { label: "Settings", to: "/settings", icon: "settings" },
    ],
  },
];

export function visibleItem(item, can) {
  if (item.perm) return can(item.perm);
  if (item.resource) return can(SETTINGS_RESOURCES.has(item.resource) ? "settings" : "content");
  return true;
}

function NavItem({ item, onNavigate }) {
  const { pathname } = useLocation();
  const alsoActive = item.also?.some((p) => pathname.startsWith(p));
  return (
    <NavLink to={item.to} end={item.end} onClick={onNavigate} className={({ isActive }) => `nav-link ${isActive || alsoActive ? "is-active" : ""}`}>
      <Icon name={item.icon} />
      <span>{item.label}</span>
    </NavLink>
  );
}

function Sidebar({ open, onClose }) {
  const { user, can, signOut } = useAuth();
  const [installable, setInstallable] = useState(false);
  useEffect(() => onInstallAvailable(setInstallable), []);
  return (
    <>
      <aside className={`sidebar ${open ? "is-open" : ""}`} aria-label="Main menu">
        <Link to="/" className="brand" onClick={onClose}>
          <img src={`${import.meta.env.BASE_URL}icons/icon.svg`} alt="" width="34" height="34" />
          <span>
            <strong>Swastam</strong> Studio
          </span>
        </Link>
        <nav className="nav">
          {NAV.map((entry) =>
            entry.group ? (
              (() => {
                const items = entry.items.filter((i) => visibleItem(i, can));
                if (!items.length) return null;
                return (
                  <div className="nav-group" key={entry.group}>
                    <p className="nav-group__label">{entry.group}</p>
                    {items.map((i) => (
                      <NavItem key={i.to} item={i} onNavigate={onClose} />
                    ))}
                  </div>
                );
              })()
            ) : visibleItem(entry, can) ? (
              <NavItem key={entry.to} item={entry} onNavigate={onClose} />
            ) : null
          )}
        </nav>
        <div className="sidebar__foot">
          {installable && (
            <button type="button" className="nav-link" onClick={() => promptInstall()}>
              <Icon name="install" />
              <span>Install app</span>
            </button>
          )}
          <div className="me">
            <span className="avatar" aria-hidden>
              {user?.name?.[0] || "?"}
            </span>
            <span className="me__text">
              <strong>{user?.name}</strong>
              <small>{user?.roleLabel}</small>
            </span>
            <IconButton icon="logout" label="Sign out" onClick={signOut} />
          </div>
        </div>
      </aside>
      {open && <div className="scrim" onClick={onClose} aria-hidden />}
    </>
  );
}

function Notifications() {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState({ items: [], unread: 0, error: null });
  const navigate = useNavigate();
  const ref = useRef(null);

  const load = useCallback(async () => {
    try {
      const r = await api("/notifications?limit=30");
      setState({ items: r.data, unread: r.meta?.unread || 0, error: null });
    } catch (err) {
      setState((s) => ({ ...s, error: err.message }));
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(() => document.visibilityState === "visible" && navigator.onLine && load(), 60e3);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => !ref.current?.contains(e.target) && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const markAll = async () => {
    try {
      await post("/notifications/read", {});
      load();
    } catch (err) {
      setState((s) => ({ ...s, error: err.message }));
    }
  };

  const openItem = async (n) => {
    setOpen(false);
    if (!n.read) post("/notifications/read", { ids: [n.id] }).then(load, () => {});
    if (n.link && n.link.startsWith("/")) navigate(n.link);
  };

  return (
    <div className="notif" ref={ref}>
      <button type="button" className="icon-btn notif__btn" aria-label={`Notifications${state.unread ? `, ${state.unread} unread` : ""}`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon name="bell" />
        {state.unread > 0 && <span className="notif__dot">{state.unread > 99 ? "99+" : state.unread}</span>}
      </button>
      {open && (
        <div className="notif__panel" role="dialog" aria-label="Notifications">
          <header>
            <strong>Notifications</strong>
            {state.unread > 0 && (
              <button type="button" className="link-btn" onClick={markAll}>
                Mark all as read
              </button>
            )}
          </header>
          {state.error && <p className="notif__error">{state.error}</p>}
          {!state.items.length && !state.error && <p className="notif__empty">Nothing new.</p>}
          <ul>
            {state.items.map((n) => (
              <li key={n.id}>
                <button type="button" className={`notif__item ${n.read ? "" : "is-unread"}`} onClick={() => openItem(n)}>
                  <strong>{n.title}</strong>
                  {n.body && <span>{n.body}</span>}
                  <small>{timeAgo(n.createdAt)}</small>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Banners() {
  const online = useOnline();
  const [update, setUpdate] = useState(false);
  useEffect(() => onUpdateReady(() => setUpdate(true)), []);
  return (
    <>
      {!online && (
        <div className="banner banner--warn" role="status">
          <Icon name="alert" /> You're offline. You can keep typing — changes are kept on this device, but nothing can be saved or published until you reconnect.
        </div>
      )}
      {update && (
        <div className="banner banner--info" role="status">
          <Icon name="refresh" /> A new version of Swastam Studio is ready.
          <button type="button" className="link-btn" onClick={applyUpdate}>
            Update now
          </button>
        </div>
      )}
    </>
  );
}

export default function Layout() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const { can } = useAuth();
  useEffect(() => setOpen(false), [pathname]);
  return (
    <div className="shell">
      <Sidebar open={open} onClose={() => setOpen(false)} />
      <div className="main">
        <header className="topbar">
          <IconButton icon="menu" label="Open menu" className="topbar__menu" onClick={() => setOpen(true)} />
          <Link to="/" className="topbar__brand">
            Swastam <em>Studio</em>
          </Link>
          <div className="topbar__right">
            <a className="btn btn--ghost btn--sm" href={import.meta.env.VITE_SITE_URL || "https://swastaminteriors.com"} target="_blank" rel="noopener noreferrer">
              <Icon name="external" size={16} />
              <span className="hide-sm">View website</span>
            </a>
            <Notifications />
          </div>
        </header>
        <Banners />
        <main className="content" id="main">
          <Outlet />
        </main>
        <nav className="bottom-nav" aria-label="Quick menu">
          {can("dashboard") && (
            <NavLink to="/" end>
              <Icon name="dashboard" />
              <span>Home</span>
            </NavLink>
          )}
          {can("leads") && (
            <NavLink to="/leads">
              <Icon name="inbox" />
              <span>Leads</span>
            </NavLink>
          )}
          {can("content") && (
            <NavLink to="/content/projects">
              <Icon name="folder" />
              <span>Projects</span>
            </NavLink>
          )}
          {can("media") && (
            <NavLink to="/media">
              <Icon name="image" />
              <span>Media</span>
            </NavLink>
          )}
          <button type="button" onClick={() => setOpen(true)}>
            <Icon name="menu" />
            <span>More</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
