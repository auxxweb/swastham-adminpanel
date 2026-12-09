import { useState } from "react";
import { Link } from "react-router-dom";
import Icon from "../components/Icon.jsx";
import { Badge, Empty, ErrorBox, PageHeader, Spinner, StatusBadge } from "../components/ui.jsx";
import { get } from "../lib/api.js";
import { useAuth } from "../lib/auth.jsx";
import { useLoad } from "../lib/hooks.js";
import { useSchemas } from "../lib/schemas.jsx";
import { fmtDateTime, timeAgo } from "../lib/util.js";

const SOURCE_LABELS = { contact: "Contact form", project: "Project enquiry", service: "Service enquiry", quote: "Quote request", whatsapp: "WhatsApp", phone: "Phone call", walk_in: "Walk-in", other: "Other" };
const CONTENT_LABELS = { projects: "Projects", services: "Services", blogs: "Journal articles", gallery: "Gallery images", testimonials: "Testimonials", pages: "Pages" };

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default function Dashboard() {
  const { user, can } = useAuth();
  const dash = useLoad(() => get("/dashboard"), []);
  const [days, setDays] = useState(30);
  const stats = useLoad(() => get(`/dashboard/analytics?days=${days}`), [days]);
  const d = dash.data;

  return (
    <div className="dashboard">
      <PageHeader title={`${greeting()}, ${user?.name?.split(" ")[0] || ""}`} description="Here's what's happening with your website and enquiries." />
      <ErrorBox onRetry={dash.reload}>{dash.error}</ErrorBox>
      {dash.loading && !d ? (
        <Spinner />
      ) : d ? (
        <>
          {d.leads && (
            <section className="stat-grid" aria-label="Enquiries">
              <Stat label="New today" value={d.leads.today} to="/leads" />
              <Stat label="Last 7 days" value={d.leads.week} />
              <Stat label="Last 30 days" value={d.leads.month} />
              <Stat label="Waiting (New)" value={d.leads.new} to="/leads?status=new" tone={d.leads.new ? "accent" : undefined} />
              <Stat label="Converted" value={d.leads.converted} hint={`${d.leads.conversionRate}% of ${d.leads.total} leads`} />
            </section>
          )}

          <div className="dash-cols">
            {d.leads && (
              <section className="card">
                <header className="card__head">
                  <h2>Follow-ups due</h2>
                  <Link to="/leads?followUp=due" className="link-btn">
                    See all
                  </Link>
                </header>
                {d.leads.followUpsDue.length ? (
                  <ul className="mini-list">
                    {d.leads.followUpsDue.map((l) => (
                      <li key={l.id}>
                        <Link to={`/leads/${l.id}`}>
                          <strong>{l.name}</strong>
                          <span className={`small ${new Date(l.followUpAt) < new Date() ? "danger-text" : "muted"}`}>{fmtDateTime(l.followUpAt)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">No follow-ups due. </p>
                )}
              </section>
            )}
            {d.leads && (
              <section className="card">
                <header className="card__head">
                  <h2>Latest enquiries</h2>
                  <Link to="/leads" className="link-btn">
                    All leads
                  </Link>
                </header>
                {d.leads.recent.length ? (
                  <ul className="mini-list">
                    {d.leads.recent.map((l) => (
                      <li key={l.id}>
                        <Link to={`/leads/${l.id}`}>
                          <strong>{l.name}</strong>
                          <span className="muted small">
                            {[l.projectType, l.location].filter(Boolean).join(" · ") || SOURCE_LABELS[l.source] || l.source} · {timeAgo(l.createdAt)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty icon="inbox" title="No enquiries yet">
                    New enquiries from the website appear here.
                  </Empty>
                )}
              </section>
            )}
          </div>

          {d.leads && (
            <section className="card">
              <header className="card__head">
                <h2>Enquiries & taps</h2>
                <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Period">
                  <option value={7}>Last 7 days</option>
                  <option value={30}>Last 30 days</option>
                  <option value={90}>Last 90 days</option>
                  <option value={365}>Last 12 months</option>
                </select>
              </header>
              <ErrorBox onRetry={stats.reload}>{stats.error}</ErrorBox>
              {stats.data?.leadsPerDay ? (
                <>
                  <BarChart rows={stats.data.leadsPerDay} />
                  <div className="stat-row">
                    <span>
                      <Icon name="chat" /> WhatsApp taps <strong>{stats.data.clicks.whatsapp}</strong>
                    </span>
                    <span>
                      <Icon name="phone" /> Call taps <strong>{stats.data.clicks.phone}</strong>
                    </span>
                    <span>
                      <Icon name="mail" /> Email taps <strong>{stats.data.clicks.email}</strong>
                    </span>
                  </div>
                  <div className="dash-cols dash-cols--3">
                    <Breakdown title="By source" rows={stats.data.bySource.map((r) => ({ ...r, key: SOURCE_LABELS[r.key] || r.key }))} />
                    <Breakdown title="By project type" rows={stats.data.byProjectType} />
                    <Breakdown title="By page" rows={stats.data.byPage} />
                  </div>
                </>
              ) : (
                stats.loading && <Spinner />
              )}
            </section>
          )}

          {d.leads && (
            <section className="card">
              <header className="card__head">
                <h2>Lead pipeline</h2>
              </header>
              <div className="pipeline">
                {d.leads.byStatus.map((s) => (
                  <Link key={s.key} to={`/leads?status=${s.key}`} className="pipeline__stage" style={{ "--c": s.color }}>
                    <strong>{s.count}</strong>
                    <span>{s.label}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {d.content && (
            <div className="dash-cols">
              <section className="card">
                <header className="card__head">
                  <h2>Website content</h2>
                </header>
                <table className="table table--compact">
                  <thead>
                    <tr>
                      <th>Section</th>
                      <th>Live</th>
                      <th>Drafts</th>
                      <th>Unpublished changes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(d.content).map(([k, v]) => (
                      <tr key={k}>
                        <td>
                          <Link to={`/content/${k}`}>{CONTENT_LABELS[k] || k}</Link>
                        </td>
                        <td>{v.published}</td>
                        <td>{v.drafts}</td>
                        <td>{v.changes ? <Badge tone="accent">{v.changes}</Badge> : 0}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="muted small">{d.media?.total ?? 0} files in the media library.</p>
              </section>
              <PendingChanges items={d.pendingChanges} />
            </div>
          )}

          <section className="card">
            <header className="card__head">
              <h2>Recent activity</h2>
              {can("activity") && (
                <Link to="/activity" className="link-btn">
                  Activity log
                </Link>
              )}
            </header>
            {d.recentActivity?.length ? (
              <ul className="timeline">
                {d.recentActivity.map((a) => (
                  <li key={a._id}>
                    <strong>{a.userName || "System"}</strong> {a.summary || a.action}
                    <span className="muted small"> · {timeAgo(a.createdAt)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">Nothing yet.</p>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}

function PendingChanges({ items }) {
  const { resources = {} } = useSchemas();
  return (
    <section className="card">
      <header className="card__head">
        <h2>Waiting to be published</h2>
      </header>
      {items?.length ? (
        <ul className="mini-list">
          {items.map((p) => (
            <li key={`${p.resource}:${p.id}`}>
              <Link to={p.singleton ? `/content/${p.resource}` : `/content/${p.resource}/${p.id}`}>
                <strong>{p.singleton ? resources[p.resource]?.label || p.resource : p.title || "Untitled"}</strong>
                <span className="muted small">
                  {!p.singleton && `${resources[p.resource]?.singular || p.resource} · `}
                  <StatusBadge status={p.status} /> · {timeAgo(p.updatedAt)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Everything saved is live on the website.</p>
      )}
    </section>
  );
}

function Stat({ label, value, hint, to, tone }) {
  const inner = (
    <>
      <span className="stat__label">{label}</span>
      <strong className="stat__value">{value ?? "—"}</strong>
      {hint && <span className="stat__hint">{hint}</span>}
    </>
  );
  return to ? (
    <Link to={to} className={`stat ${tone ? `stat--${tone}` : ""}`}>
      {inner}
    </Link>
  ) : (
    <div className={`stat ${tone ? `stat--${tone}` : ""}`}>{inner}</div>
  );
}

function BarChart({ rows }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  const total = rows.reduce((a, r) => a + r.count, 0);
  const w = 100 / rows.length;
  const fmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });
  return (
    <figure className="chart">
      <figcaption className="muted small">
        {total} enquir{total === 1 ? "y" : "ies"} in this period
      </figcaption>
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label={`Enquiries per day, total ${total}`}>
        {[0.25, 0.5, 0.75].map((g) => (
          <line key={g} x1="0" x2="100" y1={40 - g * 38} y2={40 - g * 38} className="chart__grid" />
        ))}
        {rows.map((r, i) => {
          const h = (r.count / max) * 38;
          return (
            <rect key={r.day} x={i * w + w * 0.15} y={40 - h} width={w * 0.7} height={Math.max(h, r.count ? 0.6 : 0)} className="chart__bar">
              <title>{`${fmt.format(new Date(r.day))}: ${r.count}`}</title>
            </rect>
          );
        })}
      </svg>
      <div className="chart__axis muted small">
        <span>{fmt.format(new Date(rows[0].day))}</span>
        <span>max {max}/day</span>
        <span>{fmt.format(new Date(rows[rows.length - 1].day))}</span>
      </div>
    </figure>
  );
}

function Breakdown({ title, rows }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div className="breakdown">
      <h3>{title}</h3>
      {rows.length ? (
        <ul>
          {rows.map((r) => (
            <li key={r.key}>
              <span className="breakdown__label">{r.key}</span>
              <span className="breakdown__bar">
                <span style={{ width: `${(r.count / max) * 100}%` }} />
              </span>
              <strong>{r.count}</strong>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">No data in this period.</p>
      )}
    </div>
  );
}
