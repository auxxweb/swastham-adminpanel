import { useEffect, useState } from "react";
import Icon from "../components/Icon.jsx";
import { Empty, ErrorBox, PageHeader, Pager, Spinner } from "../components/ui.jsx";
import { api, qs } from "../lib/api.js";
import { useDebounced, useLoad } from "../lib/hooks.js";
import { fmtDateTime } from "../lib/util.js";

const AREAS = [
  ["", "Everything"],
  ["auth", "Sign-ins"],
  ["leads", "Leads"],
  ["media", "Media"],
  ["users", "Users"],
  ["homepage", "Homepage"],
  ["pages", "Pages"],
  ["projects", "Projects"],
  ["services", "Services"],
  ["blogs", "Journal"],
  ["settings", "Settings"],
  ["system", "System"],
];

export default function Activity() {
  const [q, setQ] = useState("");
  const [resource, setResource] = useState("");
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  useEffect(() => setPage(1), [dq, resource]);
  const list = useLoad(() => api(`/activity${qs({ q: dq, resource, page, limit: 50 })}`), [dq, resource, page]);
  return (
    <div>
      <PageHeader title="Activity log" description="Who did what, and when. Kept for security and accountability." />
      <div className="toolbar">
        <label className="search">
          <Icon name="search" />
          <input type="search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search activity" />
        </label>
        <select value={resource} onChange={(e) => setResource(e.target.value)} aria-label="Area">
          {AREAS.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </div>
      <ErrorBox onRetry={list.reload}>{list.error}</ErrorBox>
      {list.loading && !list.data ? (
        <Spinner />
      ) : list.data?.length ? (
        <table className="table">
          <thead>
            <tr>
              <th>When</th>
              <th>Who</th>
              <th>What</th>
            </tr>
          </thead>
          <tbody>
            {list.data.map((a) => (
              <tr key={a.id}>
                <td className="nowrap">{fmtDateTime(a.createdAt)}</td>
                <td>{a.userName || "—"}</td>
                <td>
                  {a.summary || a.action}
                  <span className="muted small"> · {a.resource}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <Empty icon="activity" title="Nothing found" />
      )}
      <Pager meta={list.meta} onPage={setPage} />
    </div>
  );
}
