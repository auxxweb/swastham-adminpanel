import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Icon from "../components/Icon.jsx";
import { Button, Empty, ErrorBox, IconButton, PageHeader, Pager, Spinner, StatusBadge, Tabs, useConfirm } from "../components/ui.jsx";
import { api, post, qs } from "../lib/api.js";
import { useDebounced, useLoad } from "../lib/hooks.js";
import { move, useReorder } from "../lib/reorder.js";
import { useSchemas } from "../lib/schemas.jsx";
import { useToast } from "../lib/toast.jsx";
import { imageSrc, timeAgo } from "../lib/util.js";
import ContentEditor from "./ContentEditor.jsx";

/** Collections that are managed together on one screen. */
const RELATED = {
  projects: ["projects", "project-collections"],
  "project-collections": ["projects", "project-collections"],
  gallery: ["gallery", "gallery-categories"],
  "gallery-categories": ["gallery", "gallery-categories"],
  blogs: ["blogs", "blog-categories"],
  "blog-categories": ["blogs", "blog-categories"],
};

const FILTER_LABELS = { category: "Category", group: "Group", featured: "Featured" };

export default function ContentList() {
  const { resource } = useParams();
  const schemas = useSchemas();
  const def = schemas.resources?.[resource];
  if (schemas.status === "error") return <ErrorBox>{schemas.error}</ErrorBox>;
  if (schemas.status !== "ready") return <Spinner />;
  if (!def) return <ErrorBox>This section doesn't exist, or your role can't edit it.</ErrorBox>;
  if (def.kind === "singleton") return <ContentEditor />;
  return <List key={resource} resource={resource} def={def} schemas={schemas} />;
}

function List({ resource, def, schemas }) {
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [filters, setFilters] = useState({});
  const [page, setPage] = useState(1);
  const [ordering, setOrdering] = useState(false);
  const [order, setOrder] = useState(null);
  const [savingOrder, setSavingOrder] = useState(false);
  const dq = useDebounced(q);
  useEffect(() => setPage(1), [dq, status, filters]);
  const list = useLoad(() => api(`/content/${resource}${qs({ q: dq, status, page, limit: ordering ? 200 : 50, ...filters })}`), [resource, dq, status, page, filters, ordering]);
  const filtering = Boolean(dq || status || Object.values(filters).some(Boolean));

  const related = RELATED[resource];
  const tabs = related?.filter((k) => schemas.resources[k]).map((k) => ({ value: k, label: schemas.resources[k].label }));

  const startOrdering = () => {
    setQ("");
    setStatus("");
    setFilters({});
    setOrdering(true);
  };
  useEffect(() => {
    if (ordering && list.data && !list.loading) setOrder(list.data);
  }, [ordering, list.data, list.loading]);
  const drag = useReorder(order || [], setOrder);

  const saveOrder = async () => {
    setSavingOrder(true);
    try {
      const r = await post(`/content/${resource}/reorder`, { ids: order.map((x) => x.id) });
      toast.success(r.message);
      setOrdering(false);
      setOrder(null);
      list.reload();
    } catch (err) {
      toast.error(`Order not saved: ${err.message}`);
    } finally {
      setSavingOrder(false);
    }
  };

  const duplicate = async (it) => {
    try {
      const r = await post(`/content/${resource}/${it.id}/duplicate`);
      toast.success(r.message);
      navigate(`/content/${resource}/${r.data.id}`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const remove = async (it) => {
    if (!(await confirm({ title: `Delete “${it.title}”?`, message: it.status === "published" ? "It will be removed from the website straight away. This can't be undone." : "This can't be undone.", confirm: "Delete", danger: true }))) return;
    try {
      const r = await api(`/content/${resource}/${it.id}`, { method: "DELETE" });
      toast.success(r.message);
      list.reload();
    } catch (err) {
      toast.error(`Not deleted: ${err.message}`);
    }
  };

  const filterOptions = (k) => {
    const f = def.filters.includes(k) ? findField(schemas.resources[resource], k) : null;
    if (!f) return null;
    if (f.type === "toggle") return [{ value: "true", label: "Yes" }, { value: "false", label: "No" }];
    return f.options || null;
  };

  const rows = ordering ? order || [] : list.data || [];
  return (
    <div>
      <PageHeader
        title={def.label}
        description={def.description}
        actions={
          ordering ? (
            <>
              <Button onClick={() => (setOrdering(false), setOrder(null))}>Cancel</Button>
              <Button variant="primary" icon="check" busy={savingOrder} onClick={saveOrder}>
                Save order
              </Button>
            </>
          ) : (
            <>
              <Button icon="drag" onClick={startOrdering} disabled={!list.data?.length}>
                Change order
              </Button>
              <Button variant="primary" icon="plus" onClick={() => navigate(`/content/${resource}/new`)}>
                Add {def.singular.toLowerCase()}
              </Button>
            </>
          )
        }
      />
      {tabs && tabs.length > 1 && <Tabs tabs={tabs} value={resource} onChange={(k) => navigate(`/content/${k}`)} />}

      {ordering ? (
        <p className="notice-line">
          <Icon name="drag" /> Drag items (or use the arrows) into the order you want on the website, then save. The new order goes live straight away.
        </p>
      ) : (
        <div className="toolbar">
          <label className="search">
            <Icon name="search" />
            <input type="search" placeholder={`Search ${def.label.toLowerCase()}`} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
          </label>
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
            <option value="">Any status</option>
            <option value="published">Published</option>
            <option value="changes">Has unpublished changes</option>
            <option value="draft">Draft (never published)</option>
            <option value="unpublished">Taken off the website</option>
          </select>
          {def.filters.map((k) => {
            const opts = filterOptions(k);
            if (!opts) return null;
            return (
              <select key={k} value={filters[k] || ""} onChange={(e) => setFilters((f) => ({ ...f, [k]: e.target.value }))} aria-label={FILTER_LABELS[k] || k}>
                <option value="">{FILTER_LABELS[k] || k}: any</option>
                {opts.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            );
          })}
        </div>
      )}

      <ErrorBox onRetry={list.reload}>{list.error}</ErrorBox>
      {list.loading && !list.data ? (
        <Spinner />
      ) : rows.length ? (
        <ul className={`content-list ${ordering ? "is-ordering" : ""}`}>
          {rows.map((it, i) => (
            <li key={it.id} className="content-row" {...(ordering ? drag(i) : {})}>
              {ordering && <Icon name="drag" className="drag-handle" />}
              {def.imageField && <span className="content-row__img">{imageSrc(it.image, 320) ? <img src={imageSrc(it.image, 320)} alt="" loading="lazy" /> : <Icon name="image" />}</span>}
              <Link to={`/content/${resource}/${it.id}`} className="content-row__main" onClick={(e) => ordering && e.preventDefault()}>
                <strong>{it.title}</strong>
                <span className="muted small">
                  {it.system && "Built-in page · "}
                  {Object.entries(it.filters || {})
                    .filter(([, v]) => v !== undefined && v !== "" && v !== false)
                    .map(([k, v]) => (v === true ? FILTER_LABELS[k] : String(v)))
                    .join(" · ")}
                  {it.updatedAt && ` · edited ${timeAgo(it.updatedAt)}`}
                </span>
              </Link>
              <StatusBadge status={it.status} changes={it.hasUnpublishedChanges} />
              {ordering ? (
                <span className="row-actions">
                  <IconButton icon="up" label="Move up" disabled={i === 0} onClick={() => setOrder(move(order, i, i - 1))} />
                  <IconButton icon="down" label="Move down" disabled={i === rows.length - 1} onClick={() => setOrder(move(order, i, i + 1))} />
                </span>
              ) : (
                <span className="row-actions">
                  <IconButton icon="copy" label={`Duplicate ${it.title}`} onClick={() => duplicate(it)} />
                  {!it.system && <IconButton icon="trash" label={`Delete ${it.title}`} onClick={() => remove(it)} />}
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <Empty
          icon="folder"
          title={filtering ? "Nothing matches" : `No ${def.label.toLowerCase()} yet`}
          action={
            !filtering && (
              <Button variant="primary" icon="plus" onClick={() => navigate(`/content/${resource}/new`)}>
                Add {def.singular.toLowerCase()}
              </Button>
            )
          }
        >
          {filtering ? "Try a different search or filter." : "The website keeps showing its built-in content until you publish something here."}
        </Empty>
      )}
      {!ordering && <Pager meta={list.meta} onPage={setPage} />}
    </div>
  );
}

function findField(def, key) {
  return def?.fields?.[key] || null;
}
