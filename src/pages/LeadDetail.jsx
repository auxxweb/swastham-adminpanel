import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Icon from "../components/Icon.jsx";
import { Button, ErrorBox, Field, Spinner, useConfirm } from "../components/ui.jsx";
import { api, del, get, patch, post } from "../lib/api.js";
import { useAuth } from "../lib/auth.jsx";
import { useToast } from "../lib/toast.jsx";
import { fmtDateTime, timeAgo, toLocalInput } from "../lib/util.js";
import { StageBadge, useCrm, waLink } from "./Leads.jsx";

const EDITABLE = [
  ["name", "Name"],
  ["phone", "Phone"],
  ["email", "Email"],
  ["location", "Location"],
  ["projectType", "Project type"],
  ["propertyType", "Property type"],
  ["area", "Area"],
  ["budget", "Budget"],
];
const CONTACT_TYPES = [
  ["call", "Phone call"],
  ["whatsapp", "WhatsApp"],
  ["email", "Email"],
  ["meeting", "Meeting / site visit"],
  ["other", "Other"],
];

export default function LeadDetail() {
  const { id } = useParams();
  const crm = useCrm();
  const toast = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const { user, can } = useAuth();
  const [state, setState] = useState({ data: null, error: null });
  const [busy, setBusy] = useState(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({});
  const [formErrors, setFormErrors] = useState({});
  const [note, setNote] = useState("");
  const [contact, setContact] = useState({ type: "call", summary: "" });

  const load = () =>
    get(`/leads/${id}`)
      .then((data) => setState({ data, error: null }))
      .catch((err) => setState({ data: null, error: err.message }));
  useEffect(() => {
    load();
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (key, fn, success) => {
    setBusy(key);
    try {
      const r = await fn();
      if (r?.data?.lead) setState({ data: r.data, error: null });
      toast.success(success || r.message);
      return true;
    } catch (err) {
      toast.error(err.message);
      if (err.fieldErrors) setFormErrors(err.fieldErrors);
      return false;
    } finally {
      setBusy(null);
    }
  };

  if (state.error) return <ErrorBox onRetry={load}>{state.error}</ErrorBox>;
  if (!state.data) return <Spinner />;
  const { lead, notes, activities } = state.data;

  const update = (body, key = "update") => run(key, () => patch(`/leads/${id}`, body));

  return (
    <div className="lead-detail">
      <Link to="/leads" className="back-link">
        <Icon name="chevronLeft" size={16} /> Leads
      </Link>
      <header className="page-head">
        <div>
          <h1>{lead.name}</h1>
          <p className="page-head__desc">
            {lead.leadNumber} · received {fmtDateTime(lead.createdAt)} · {crm?.sources.find((s) => s.key === lead.source)?.label || lead.source}
            {lead.sourcePage && ` · from ${lead.sourcePage}`}
          </p>
        </div>
        <div className="page-head__actions">
          <a className="btn btn--default" href={`tel:${lead.phone}`}>
            <Icon name="phone" size={16} /> <span>Call</span>
          </a>
          <a className="btn btn--default" href={waLink(lead.phone)} target="_blank" rel="noopener noreferrer">
            <Icon name="chat" size={16} /> <span>WhatsApp</span>
          </a>
          {lead.email && (
            <a className="btn btn--default" href={`mailto:${lead.email}`}>
              <Icon name="mail" size={16} /> <span>Email</span>
            </a>
          )}
        </div>
      </header>

      <div className="lead-grid">
        <div className="lead-main">
          <section className="card">
            <div className="form-grid">
              <Field id="ld-stage" label="Stage">
                <select id="ld-stage" className="input" value={lead.status} disabled={busy === "status"} onChange={(e) => update({ status: e.target.value }, "status")}>
                  {crm?.statuses.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field id="ld-assign" label="Assigned to">
                <select id="ld-assign" className="input" value={lead.assignedTo || ""} disabled={busy === "assign"} onChange={(e) => update({ assignedTo: e.target.value || null }, "assign")}>
                  <option value="">Not assigned</option>
                  {crm?.users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                      {u.id === user?.id ? " (me)" : ""}
                    </option>
                  ))}
                </select>
              </Field>
              <Field id="ld-follow" label="Follow up on" help={lead.followUpAt ? `You'll get a reminder ${timeAgo(lead.followUpAt).includes("ago") ? "— this is overdue" : "when it's due"}.` : "Set a date to get a reminder."}>
                <div className="input-row">
                  <input id="ld-follow" type="datetime-local" className="input" defaultValue={toLocalInput(lead.followUpAt)} key={lead.followUpAt || "none"} onBlur={(e) => {
                    const v = e.target.value ? new Date(e.target.value).toISOString() : null;
                    if ((v || null) !== (lead.followUpAt ? new Date(lead.followUpAt).toISOString() : null)) update({ followUpAt: v }, "follow");
                  }} />
                  {lead.followUpAt && (
                    <Button size="sm" variant="ghost" onClick={() => update({ followUpAt: null }, "follow")}>
                      Clear
                    </Button>
                  )}
                </div>
              </Field>
            </div>
            <p className="muted small">
              Current stage: <StageBadge status={lead.status} statuses={crm?.statuses} />
              {lead.lastContactedAt && ` · last contacted ${timeAgo(lead.lastContactedAt)}`}
            </p>
          </section>

          <section className="card">
            <header className="card__head">
              <h2>Enquiry details</h2>
              {!editing ? (
                <Button size="sm" onClick={() => (setForm(Object.fromEntries([...EDITABLE.map(([k]) => [k, lead[k] || ""]), ["message", lead.message || ""]])), setFormErrors({}), setEditing(true))}>
                  Edit
                </Button>
              ) : null}
            </header>
            {editing ? (
              <form
                className="form-grid"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (await update(form, "edit")) setEditing(false);
                }}
              >
                {EDITABLE.map(([k, label]) => (
                  <Field key={k} id={`ld-${k}`} label={label} error={formErrors[k === "phone" ? "phoneNumber" : k] || formErrors[k]}>
                    <input id={`ld-${k}`} className="input" value={form[k]} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))} />
                  </Field>
                ))}
                <Field id="ld-message" label="Message" className="span-2">
                  <textarea id="ld-message" className="input" rows={4} value={form.message} onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))} />
                </Field>
                <div className="btn-row span-2">
                  <Button onClick={() => setEditing(false)}>Cancel</Button>
                  <Button variant="primary" type="submit" busy={busy === "edit"}>
                    Save details
                  </Button>
                </div>
              </form>
            ) : (
              <dl className="details">
                {EDITABLE.map(([k, label]) => (
                  <div key={k}>
                    <dt>{label}</dt>
                    <dd>{lead[k] || <span className="muted">—</span>}</dd>
                  </div>
                ))}
                <div className="span-2">
                  <dt>Message</dt>
                  <dd className="pre">{lead.message || <span className="muted">—</span>}</dd>
                </div>
                {lead.utm?.source && (
                  <div className="span-2">
                    <dt>Campaign</dt>
                    <dd>{[lead.utm.source, lead.utm.medium, lead.utm.campaign].filter(Boolean).join(" / ")}</dd>
                  </div>
                )}
              </dl>
            )}
          </section>

          <section className="card">
            <header className="card__head">
              <h2>Notes</h2>
            </header>
            <form
              className="note-form"
              onSubmit={async (e) => {
                e.preventDefault();
                if (await run("note", () => post(`/leads/${id}/notes`, { text: note }))) setNote("");
              }}
            >
              <textarea className="input" rows={3} placeholder="Write a note for the team (e.g. what they want, what was promised)…" value={note} onChange={(e) => setNote(e.target.value)} aria-label="New note" />
              <Button variant="primary" type="submit" busy={busy === "note"} disabled={!note.trim()}>
                Add note
              </Button>
            </form>
            <ul className="notes">
              {notes.map((n) => (
                <li key={n.id}>
                  <p className="pre">{n.text}</p>
                  <span className="muted small">
                    {n.userName} · {fmtDateTime(n.createdAt)}
                  </span>
                  {(n.user === user?.id || user?.role === "superadmin") && (
                    <button
                      type="button"
                      className="link-btn small"
                      onClick={async () => {
                        if (await confirm({ title: "Delete this note?", message: "This can't be undone.", confirm: "Delete", danger: true })) run("delnote", () => del(`/leads/${id}/notes/${n.id}`));
                      }}
                    >
                      Delete
                    </button>
                  )}
                </li>
              ))}
              {!notes.length && <li className="muted">No notes yet.</li>}
            </ul>
          </section>
        </div>

        <aside className="lead-side">
          <section className="card">
            <h2>Log a contact</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (await run("contact", () => post(`/leads/${id}/activities`, contact))) setContact({ type: contact.type, summary: "" });
              }}
            >
              <Field id="lc-type" label="How">
                <select id="lc-type" className="input" value={contact.type} onChange={(e) => setContact((c) => ({ ...c, type: e.target.value }))}>
                  {CONTACT_TYPES.map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </Field>
              <Field id="lc-summary" label="What happened (optional)">
                <input id="lc-summary" className="input" value={contact.summary} onChange={(e) => setContact((c) => ({ ...c, summary: e.target.value }))} placeholder="e.g. Called, will visit site on Saturday" />
              </Field>
              <Button type="submit" busy={busy === "contact"}>
                Log contact
              </Button>
            </form>
          </section>

          <section className="card">
            <h2>History</h2>
            <ul className="timeline">
              {activities.map((a) => (
                <li key={a.id}>
                  {a.summary}
                  <span className="muted small">
                    {" "}
                    · {a.userName || "System"} · {timeAgo(a.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {can("users") && (
            <Button
              variant="danger-ghost"
              icon="trash"
              busy={busy === "delete"}
              onClick={async () => {
                if (!(await confirm({ title: `Delete lead ${lead.leadNumber}?`, message: "It will be removed from the lead list and reports.", confirm: "Delete lead", danger: true }))) return;
                setBusy("delete");
                try {
                  const r = await api(`/leads/${id}`, { method: "DELETE" });
                  toast.success(r.message);
                  navigate("/leads", { replace: true });
                } catch (err) {
                  toast.error(err.message);
                  setBusy(null);
                }
              }}
            >
              Delete lead
            </Button>
          )}
        </aside>
      </div>
    </div>
  );
}
