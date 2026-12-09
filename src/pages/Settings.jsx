import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Icon from "../components/Icon.jsx";
import { Badge, Button, ErrorBox, Field, IconButton, PageHeader, Spinner } from "../components/ui.jsx";
import { get, post, put } from "../lib/api.js";
import { useAuth } from "../lib/auth.jsx";
import { useLoad } from "../lib/hooks.js";
import { move } from "../lib/reorder.js";
import { useToast } from "../lib/toast.jsx";
import { resetCrmCache } from "./Leads.jsx";

export default function Settings() {
  const { can } = useAuth();
  return (
    <div className="settings">
      <PageHeader title="Settings" description="Your account, the website connection and how leads are organised." />
      <ChangePasswordCard />
      {(can("settings") || can("content")) && <SystemCard />}
      {can("settings") && <LeadStagesCard />}
      {(can("settings") || can("content")) && (
        <section className="card">
          <h2>Website settings</h2>
          <ul className="link-list">
            {can("settings") && (
              <li>
                <Link to="/content/settings">Contact details, social links, logo and company information</Link>
              </li>
            )}
            {can("settings") && (
              <li>
                <Link to="/content/forms">Enquiry form fields and lead notification emails</Link>
              </li>
            )}
            {can("content") && (
              <li>
                <Link to="/content/seo">Search engines (SEO) and indexing</Link>
              </li>
            )}
            {can("content") && (
              <li>
                <Link to="/content/navigation">Header, footer and mobile menus</Link>
              </li>
            )}
          </ul>
        </section>
      )}
    </div>
  );
}

function ChangePasswordCard() {
  const { changePassword, user, signOut } = useAuth();
  const toast = useToast();
  const [v, setV] = useState({ current: "", next: "", confirm: "" });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (v.next !== v.confirm) return setErrors({ confirm: "The two new passwords don't match." });
    setBusy(true);
    setErrors({});
    try {
      toast.success(await changePassword(v.current, v.next));
      setV({ current: "", next: "", confirm: "" });
    } catch (err) {
      setErrors({ ...err.fieldErrors, form: Object.keys(err.fieldErrors || {}).length ? null : err.message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card">
      <header className="card__head">
        <h2>Your account</h2>
        <Button size="sm" variant="ghost" icon="logout" onClick={signOut}>
          Sign out
        </Button>
      </header>
      <p className="muted">
        {user?.name} · {user?.email} · {user?.roleLabel}
      </p>
      <form onSubmit={submit} className="form-grid" noValidate>
        <ErrorBox>{errors.form}</ErrorBox>
        <Field id="cp-cur" label="Current password" error={errors.currentPassword}>
          <input id="cp-cur" type="password" className="input" autoComplete="current-password" value={v.current} onChange={(e) => setV((x) => ({ ...x, current: e.target.value }))} />
        </Field>
        <span />
        <Field id="cp-new" label="New password" error={errors.newPassword} help="At least 10 characters with a letter and a number.">
          <input id="cp-new" type="password" className="input" autoComplete="new-password" value={v.next} onChange={(e) => setV((x) => ({ ...x, next: e.target.value }))} />
        </Field>
        <Field id="cp-conf" label="New password again" error={errors.confirm}>
          <input id="cp-conf" type="password" className="input" autoComplete="new-password" value={v.confirm} onChange={(e) => setV((x) => ({ ...x, confirm: e.target.value }))} />
        </Field>
        <div className="span-2">
          <Button type="submit" variant="primary" busy={busy} disabled={!v.current || !v.next}>
            Change password
          </Button>
          <p className="muted small">Changing your password signs you out on your other devices.</p>
        </div>
      </form>
    </section>
  );
}

function Status({ ok, children }) {
  return (
    <li className="status-item">
      <Icon name={ok ? "check" : "alert"} className={ok ? "ok-text" : "warn-text"} />
      <span>{children}</span>
    </li>
  );
}

function SystemCard() {
  const sys = useLoad(() => get("/system"), []);
  const { can } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const rebuild = async () => {
    setBusy(true);
    try {
      const r = await post("/system/rebuild");
      if (r.data.triggered) toast.success(r.message);
      else toast.info(r.message);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  const s = sys.data;
  return (
    <section className="card">
      <header className="card__head">
        <h2>Connection status</h2>
        {can("content") && (
          <Button size="sm" icon="refresh" busy={busy} onClick={rebuild}>
            Refresh website copies
          </Button>
        )}
      </header>
      <ErrorBox onRetry={sys.reload}>{sys.error}</ErrorBox>
      {!s ? (
        sys.loading && <Spinner />
      ) : (
        <ul className="status-list">
          <Status ok={s.database === "connected"}>Database: {s.database}</Status>
          <Status ok={s.media.cloudinaryConfigured}>
            Media storage: {s.media.cloudinaryConfigured ? "Cloudinary" : `on the server (${s.media.driver}) — set up Cloudinary for production`}
          </Status>
          <Status ok={s.email.configured}>
            Email notifications: {s.email.configured ? `on${s.email.leadRecipients != null ? ` · ${s.email.leadRecipients} lead recipient${s.email.leadRecipients === 1 ? "" : "s"}` : ""}` : "not set up (notifications appear here in the app only)"}
          </Status>
          <Status ok={s.deployHook}>Automatic website rebuild: {s.deployHook ? "on" : "not set up — content still updates on the website within about a minute"}</Status>
          <Status ok>
            Google Sheet copy of leads: {s.legacySheet ? "on" : "off"} · Website: {s.siteUrl} · <Badge>{s.environment}</Badge>
          </Status>
        </ul>
      )}
    </section>
  );
}

function LeadStagesCard() {
  const toast = useToast();
  const [list, setList] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    get("/leads/statuses")
      .then((d) => setList(d.statuses))
      .catch((err) => setError(err.message));
  }, []);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await put("/leads/statuses", { statuses: list });
      setList(r.data.statuses);
      resetCrmCache();
      toast.success(r.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const set = (i, k, v) => setList((l) => l.map((s, j) => (j === i ? { ...s, [k]: v } : s)));
  return (
    <section className="card">
      <header className="card__head">
        <h2>Lead stages</h2>
      </header>
      <p className="muted small">Rename stages or add your own. Built-in stages (New, Converted, Not Interested, Closed) can't be removed, and stages with leads in them can't be removed.</p>
      <ErrorBox>{error}</ErrorBox>
      {!list ? (
        !error && <Spinner />
      ) : (
        <>
          <ol className="ordered">
            {list.map((s, i) => (
              <li key={s.key || `n${i}`} className="ordered__row">
                <input type="color" value={s.color || "#8a8580"} onChange={(e) => set(i, "color", e.target.value)} aria-label={`Colour for ${s.label}`} />
                <input className="input input--sm grow" value={s.label} maxLength={40} onChange={(e) => set(i, "label", e.target.value)} aria-label="Stage name" />
                <label className="choice small">
                  <input type="checkbox" checked={Boolean(s.closed)} onChange={(e) => set(i, "closed", e.target.checked)} /> Closed
                </label>
                <span className="row-actions">
                  <IconButton icon="up" label="Move up" disabled={i === 0} onClick={() => setList(move(list, i, i - 1))} />
                  <IconButton icon="down" label="Move down" disabled={i === list.length - 1} onClick={() => setList(move(list, i, i + 1))} />
                  <IconButton icon="trash" label={`Remove ${s.label}`} onClick={() => setList(list.filter((_, j) => j !== i))} />
                </span>
              </li>
            ))}
          </ol>
          <div className="btn-row">
            <Button size="sm" icon="plus" onClick={() => setList([...list, { label: "New stage", color: "#8a8580", closed: false }])}>
              Add stage
            </Button>
            <Button variant="primary" busy={busy} onClick={save}>
              Save stages
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
