import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Icon from "../components/Icon.jsx";
import { Badge, Button, Empty, ErrorBox, Field, Modal, PageHeader, Pager, Spinner } from "../components/ui.jsx";
import { api, download, get, post, qs } from "../lib/api.js";
import { useDebounced, useLoad } from "../lib/hooks.js";
import { useToast } from "../lib/toast.jsx";
import { fmtDate, fmtDateTime, timeAgo } from "../lib/util.js";

/** Lead stages and sources (loaded once, shared by the list and detail screens). */
let crmCache = null;
export function useCrm() {
  const [crm, setCrm] = useState(crmCache);
  useEffect(() => {
    if (crmCache) return;
    Promise.all([get("/leads/statuses"), get("/leads/assignable")])
      .then(([s, users]) => {
        crmCache = { ...s, users };
        setCrm(crmCache);
      })
      .catch(() => setCrm({ statuses: [], sources: [], users: [], error: true }));
  }, []);
  return crm;
}
export const resetCrmCache = () => (crmCache = null);

export function StageBadge({ status, statuses }) {
  const s = statuses?.find((x) => x.key === status);
  return (
    <Badge tone="stage" color={s?.color}>
      {s?.label || status}
    </Badge>
  );
}

const waLink = (phone) => {
  const d = String(phone || "").replace(/\D/g, "");
  return `https://wa.me/${d.length === 10 ? `91${d}` : d}`;
};

export default function Leads() {
  const [params, setParams] = useSearchParams();
  const crm = useCrm();
  const navigate = useNavigate();
  const toast = useToast();
  const [q, setQ] = useState(params.get("q") || "");
  const [adding, setAdding] = useState(false);
  const [exporting, setExporting] = useState(false);
  const dq = useDebounced(q);
  const f = Object.fromEntries(["status", "source", "assignedTo", "followUp", "from", "to", "sort", "page"].map((k) => [k, params.get(k) || ""]));

  useEffect(() => {
    if ((params.get("q") || "") !== dq) setFilter("q", dq);
  }, [dq]); // eslint-disable-line react-hooks/exhaustive-deps

  function setFilter(k, v) {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    if (k !== "page") next.delete("page");
    setParams(next, { replace: true });
  }

  const query = { q: params.get("q") || "", ...f, limit: 25 };
  const list = useLoad(() => api(`/leads${qs(query)}`), [params.toString()]);
  const filtering = ["q", "status", "source", "assignedTo", "followUp", "from", "to"].some((k) => params.get(k));

  const exportCsv = async () => {
    setExporting(true);
    try {
      const { page, limit, ...rest } = query; // eslint-disable-line no-unused-vars
      await download(`/leads/export${qs(rest)}`, "swastam-leads.csv");
      toast.success("Exported. The file is in your downloads.");
    } catch (err) {
      toast.error(`Export failed: ${err.message}`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Leads"
        description="Every enquiry from the website, WhatsApp, calls and walk-ins, in one place."
        actions={
          <>
            <Button icon="download" busy={exporting} onClick={exportCsv}>
              Export CSV
            </Button>
            <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
              Add lead
            </Button>
          </>
        }
      />
      <div className="toolbar toolbar--wrap">
        <label className="search">
          <Icon name="search" />
          <input type="search" placeholder="Search name, phone, email, place or lead ID" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search leads" />
        </label>
        <select value={f.status} onChange={(e) => setFilter("status", e.target.value)} aria-label="Stage">
          <option value="">All stages</option>
          {crm?.statuses.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </select>
        <select value={f.source} onChange={(e) => setFilter("source", e.target.value)} aria-label="Source">
          <option value="">All sources</option>
          {crm?.sources.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </select>
        <select value={f.assignedTo} onChange={(e) => setFilter("assignedTo", e.target.value)} aria-label="Assigned to">
          <option value="">Anyone</option>
          <option value="me">Assigned to me</option>
          <option value="none">Not assigned</option>
          {crm?.users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
        <select value={f.followUp} onChange={(e) => setFilter("followUp", e.target.value)} aria-label="Follow-up">
          <option value="">Any follow-up</option>
          <option value="due">Follow-up due</option>
          <option value="upcoming">Follow-up planned</option>
        </select>
        <label className="date-filter">
          From <input type="date" value={f.from} onChange={(e) => setFilter("from", e.target.value)} />
        </label>
        <label className="date-filter">
          To <input type="date" value={f.to} onChange={(e) => setFilter("to", e.target.value)} />
        </label>
        <select value={f.sort} onChange={(e) => setFilter("sort", e.target.value)} aria-label="Sort">
          <option value="">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="followUp">Follow-up date</option>
          <option value="name">Name</option>
        </select>
        {filtering && (
          <button type="button" className="link-btn" onClick={() => (setQ(""), setParams({}, { replace: true }))}>
            Clear filters
          </button>
        )}
      </div>

      <ErrorBox onRetry={list.reload}>{list.error}</ErrorBox>
      {list.loading && !list.data ? (
        <Spinner />
      ) : list.data?.length ? (
        <>
          <table className="table leads-table">
            <thead>
              <tr>
                <th>Lead</th>
                <th>Contact</th>
                <th>Project</th>
                <th>Stage</th>
                <th>Assigned</th>
                <th>Follow-up</th>
                <th>Received</th>
              </tr>
            </thead>
            <tbody>
              {list.data.map((l) => (
                <tr key={l.id} onClick={() => navigate(`/leads/${l.id}`)} className="clickable">
                  <td>
                    <Link to={`/leads/${l.id}`} onClick={(e) => e.stopPropagation()}>
                      <strong>{l.name}</strong>
                    </Link>
                    <div className="muted small">{l.leadNumber}</div>
                  </td>
                  <td>
                    <div>{l.phone}</div>
                    <div className="muted small">{l.email}</div>
                  </td>
                  <td>
                    <div>{l.projectType || "—"}</div>
                    <div className="muted small">{l.location}</div>
                  </td>
                  <td>
                    <StageBadge status={l.status} statuses={crm?.statuses} />
                  </td>
                  <td>{l.assignedToName || <span className="muted">—</span>}</td>
                  <td className={l.followUpAt && new Date(l.followUpAt) < new Date() ? "danger-text" : ""}>{l.followUpAt ? fmtDateTime(l.followUpAt) : "—"}</td>
                  <td title={fmtDateTime(l.createdAt)}>{timeAgo(l.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="lead-cards">
            {list.data.map((l) => (
              <li key={l.id} className="lead-card">
                <Link to={`/leads/${l.id}`} className="lead-card__main">
                  <span className="lead-card__top">
                    <strong>{l.name}</strong>
                    <StageBadge status={l.status} statuses={crm?.statuses} />
                  </span>
                  <span className="muted small">
                    {[l.projectType, l.location].filter(Boolean).join(" · ") || l.leadNumber} · {timeAgo(l.createdAt)}
                  </span>
                  {l.followUpAt && <span className={`small ${new Date(l.followUpAt) < new Date() ? "danger-text" : "muted"}`}>Follow up {fmtDateTime(l.followUpAt)}</span>}
                </Link>
                <span className="lead-card__actions">
                  <a className="icon-btn" href={`tel:${l.phone}`} aria-label={`Call ${l.name}`}>
                    <Icon name="phone" />
                  </a>
                  <a className="icon-btn" href={waLink(l.phone)} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${l.name}`}>
                    <Icon name="chat" />
                  </a>
                </span>
              </li>
            ))}
          </ul>
          <Pager meta={list.meta} onPage={(p) => setFilter("page", String(p))} />
        </>
      ) : (
        <Empty icon="inbox" title={filtering ? "No leads match" : "No leads yet"}>
          {filtering ? "Try clearing some filters." : "Enquiries from the website appear here automatically. You can also add calls and walk-ins yourself."}
        </Empty>
      )}
      {adding && (
        <AddLead
          crm={crm}
          onClose={() => setAdding(false)}
          onAdded={(lead) => {
            setAdding(false);
            navigate(`/leads/${lead.id}`);
          }}
        />
      )}
    </div>
  );
}

function AddLead({ crm, onClose, onAdded }) {
  const toast = useToast();
  const [v, setV] = useState({ source: "phone" });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await post("/leads", v);
      toast.success(r.message);
      onAdded(r.data.lead);
    } catch (err) {
      setErrors(err.fieldErrors || {});
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const input = (k, label, props = {}) => (
    <Field id={`nl-${k}`} label={label} error={errors[k === "phone" ? "phoneNumber" : k]} required={props.required}>
      <input id={`nl-${k}`} className="input" value={v[k] || ""} onChange={set(k)} {...props} />
    </Field>
  );
  return (
    <Modal
      title="Add a lead"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" busy={busy} type="submit" form="add-lead">
            Add lead
          </Button>
        </>
      }
    >
      <form id="add-lead" onSubmit={submit} className="form-grid" noValidate>
        <ErrorBox>{error}</ErrorBox>
        {input("name", "Name", { required: true, autoComplete: "off" })}
        {input("phone", "Phone", { required: true, type: "tel" })}
        {input("email", "Email", { type: "email" })}
        {input("location", "Location")}
        {input("projectType", "Project type", { placeholder: "e.g. Modular kitchen" })}
        {input("budget", "Budget")}
        <Field id="nl-source" label="How did they reach you?">
          <select id="nl-source" className="input" value={v.source} onChange={set("source")}>
            {crm?.sources.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </Field>
        <Field id="nl-message" label="Notes about the enquiry" className="span-2">
          <textarea id="nl-message" className="input" rows={3} value={v.message || ""} onChange={set("message")} />
        </Field>
      </form>
    </Modal>
  );
}

export { waLink, fmtDate };
