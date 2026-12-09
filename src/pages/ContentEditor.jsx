/**
 * Editor for any piece of website content (homepage, a page, a project, a service…).
 *
 *  • SAVE DRAFT keeps changes in Swastam Studio only; the website doesn't change.
 *  • PUBLISH TO WEBSITE validates and puts the changes live.
 *  • A split-screen live preview shows the real website with your unsaved edits.
 *  • Unsaved edits are also kept on this device, so a lost connection or a closed
 *    tab doesn't lose work.
 *  • If someone else saved in the meantime, nothing is overwritten: you're told,
 *    and your version stays on this device until you decide.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useBlocker, useLocation, useNavigate, useParams } from "react-router-dom";
import { FieldSet } from "../components/form/FieldEditor.jsx";
import { clearRefCache } from "../components/form/FieldEditor.jsx";
import Icon from "../components/Icon.jsx";
import { Button, ErrorBox, IconButton, Modal, Notice, Spinner, StatusBadge, useConfirm } from "../components/ui.jsx";
import { ApiError, api, get, post, SITE_URL } from "../lib/api.js";
import { useAuth } from "../lib/auth.jsx";
import { clearLocalDraft, readLocalDraft, saveLocalDraft } from "../lib/drafts.js";
import { useSchemas } from "../lib/schemas.jsx";
import { useToast } from "../lib/toast.jsx";
import { deepClone, fmtDateTime, publicPath, sameJson, slugify, timeAgo } from "../lib/util.js";

const SITE_ORIGIN = (() => {
  try {
    return new URL(SITE_URL).origin;
  } catch {
    return "";
  }
})();

// Homepage section → element id on the website (for "scroll the preview to what I'm editing").
const SECTION_ANCHORS = { hero: "home-hero", about: "brand-title", services: "services-title", projects: "projects-title", manufacturing: "mfg-title", process: "process-title", why: "why-title", testimonials: "quotes-title", cta: "cta-title" };

function defaultsFor(fields) {
  const out = {};
  for (const [k, f] of Object.entries(fields)) if (f.type === "toggle" && f.default !== undefined) out[k] = f.default;
  return out;
}

export default function ContentEditor() {
  const { resource, id: routeId } = useParams();
  const schemas = useSchemas();
  const def = schemas.resources?.[resource];
  if (schemas.status === "error") return <ErrorBox>{schemas.error}</ErrorBox>;
  if (schemas.status !== "ready") return <Spinner />;
  if (!def) return <ErrorBox>This section doesn't exist, or your role can't edit it.</ErrorBox>;
  const id = def.kind === "singleton" ? "main" : routeId;
  return <Editor key={`${resource}:${id}`} resource={resource} id={id} def={def} />;
}

function Editor({ resource, id, def }) {
  const isNew = id === "new";
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const { can } = useAuth();
  const [doc, setDoc] = useState(null);
  const [data, setData] = useState(isNew ? defaultsFor(def.fields) : null);
  const [saved, setSaved] = useState(isNew ? defaultsFor(def.fields) : null);
  const [loadError, setLoadError] = useState(null);
  const location = useLocation();
  const [errors, setErrors] = useState(() => location.state?.publishErrors || { list: [], map: {} });
  const [busy, setBusy] = useState(null);
  const [conflict, setConflict] = useState(null);
  const [local, setLocal] = useState(null);
  const [showVersions, setShowVersions] = useState(false);
  const [preview, setPreview] = useState(() => window.innerWidth > 1100 && (resource === "homepage" || resource === "pages"));
  const [device, setDevice] = useState("desktop");
  const [mobileTab, setMobileTab] = useState("edit");
  const [openGroup, setOpenGroup] = useState(null);
  const slugTouched = useRef(!isNew);
  const dirty = data !== null && saved !== null && !sameJson(data, saved);

  // ── Load ────────────────────────────────────────────────────────────────────
  const load = useCallback(async () => {
    if (isNew) return;
    setLoadError(null);
    try {
      const d = await get(def.kind === "singleton" ? `/content/${resource}` : `/content/${resource}/${id}`);
      setDoc(d);
      const draft = { ...defaultsFor(def.fields), ...deepClone(d.draft) };
      setData(draft);
      setSaved(deepClone(draft));
      setConflict(null);
      const ld = readLocalDraft(resource, d.id);
      if (ld && !sameJson(ld.data, draft)) setLocal(ld);
      else if (ld) clearLocalDraft(resource, d.id);
    } catch (err) {
      setLoadError(err.message);
    }
  }, [def, id, isNew, resource]);
  useEffect(() => {
    load();
  }, [load]);

  // Keep unsaved edits on this device.
  useEffect(() => {
    if (!dirty || !doc) return undefined;
    const t = setTimeout(() => saveLocalDraft(resource, doc.id, data, doc.draftRevision), 700);
    return () => clearTimeout(t);
  }, [data, dirty, doc, resource]);

  // Warn before leaving with unsaved edits.
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !busy && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    confirm({ title: "Leave without saving?", message: "You have changes that aren't saved. They're kept on this device, so you can restore them when you come back.", confirm: "Leave", danger: true }).then((ok) => (ok ? blocker.proceed() : blocker.reset()));
  }, [blocker, confirm]);
  useEffect(() => {
    const onUnload = (e) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, [dirty]);

  // ── Edits ───────────────────────────────────────────────────────────────────
  const change = (next) => {
    if (def.slugField && !slugTouched.current && doc?.status !== "published") {
      const from = def.fields[def.slugField]?.from || def.titleField;
      if (next[from] !== data?.[from]) next = { ...next, [def.slugField]: slugify(next[from]) };
    }
    setData(next);
  };

  const fail = (err, what) => {
    if (err instanceof ApiError && err.status === 422) {
      const list = err.details?.errors || [];
      setErrors({ list, map: err.fieldErrors });
      toast.error(`${what}: ${err.message} See the highlighted fields.`);
      setTimeout(() => document.querySelector(".field--error, .badge--danger")?.scrollIntoView({ block: "center", behavior: "smooth" }), 50);
    } else if (err instanceof ApiError && err.status === 409) {
      setConflict(err.message);
      if (doc) saveLocalDraft(resource, doc.id, data, doc.draftRevision);
      toast.error(err.message);
    } else toast.error(`${what}: ${err.message}`);
  };

  const applyDoc = (d) => {
    setDoc(d);
    const draft = { ...defaultsFor(def.fields), ...deepClone(d.draft) };
    setData(draft);
    setSaved(deepClone(draft));
    setErrors({ list: [], map: {} });
    clearLocalDraft(resource, d.id);
    setLocal(null);
    clearRefCache(resource);
  };

  const saveDraft = async () => {
    setBusy("save");
    try {
      if (isNew) {
        const r = await post(`/content/${resource}`, { data });
        clearLocalDraft(resource, "new");
        setSaved(deepClone(data));
        toast.success(r.message);
        clearRefCache(resource);
        navigate(`/content/${resource}/${r.data.id}`, { replace: true });
        return r.data;
      }
      const r = await api(`/content/${resource}/${id}`, { method: "PUT", body: { data, baseRevision: doc.draftRevision } });
      applyDoc(r.data);
      toast.success(r.message);
      return r.data;
    } catch (err) {
      fail(err, "Not saved");
      return null;
    } finally {
      setBusy(null);
    }
  };

  const publish = async () => {
    setBusy("publish");
    let created = null;
    let publishErrors = null;
    try {
      // Save first as its own step, so the editor always matches what the server holds,
      // even when publishing is then refused (e.g. a required field is empty).
      let target = doc;
      if (isNew) {
        const r = await post(`/content/${resource}`, { data });
        target = r.data;
        clearRefCache(resource);
      } else if (dirty) {
        const r = await api(`/content/${resource}/${id}`, { method: "PUT", body: { data, baseRevision: doc.draftRevision } });
        target = r.data;
        applyDoc(r.data);
      }
      created = isNew ? target : null;
      const r = await post(`/content/${resource}/${target.id}/publish`, { baseRevision: target.draftRevision });
      toast.success(r.message);
      if (!isNew) applyDoc(r.data);
    } catch (err) {
      if (created && err instanceof ApiError && err.status === 422) {
        // Saved as a draft, but not published: open it with the problems shown.
        toast.error(`Saved as a draft, not published: ${err.message}`);
        publishErrors = { list: err.details?.errors || [], map: err.fieldErrors };
      } else fail(err, created ? "Saved as a draft, not published" : "Not published");
    } finally {
      if (created) {
        setSaved(deepClone(data));
        navigate(`/content/${resource}/${created.id}`, { replace: true, state: publishErrors ? { publishErrors } : null });
      }
      setBusy(null);
    }
  };

  const simple = async (action, path, message, { danger, confirmText, after } = {}) => {
    if (message && !(await confirm({ title: confirmText?.title, message, confirm: confirmText?.button, danger }))) return;
    setBusy(action);
    try {
      const r = await post(path);
      toast.success(r.message);
      if (after) after(r.data);
      else applyDoc(r.data);
    } catch (err) {
      fail(err, "That didn't work");
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    const ok = await confirm({ title: `Delete this ${def.singular.toLowerCase()}?`, message: doc.status === "published" ? "It will be removed from the website straight away. This can't be undone." : "This can't be undone.", confirm: "Delete", danger: true });
    if (!ok) return;
    setBusy("delete");
    try {
      const r = await api(`/content/${resource}/${id}`, { method: "DELETE" });
      clearLocalDraft(resource, id);
      setSaved(data); // allow navigation
      toast.success(r.message);
      clearRefCache(resource);
      navigate(`/content/${resource}`, { replace: true });
    } catch (err) {
      fail(err, "Not deleted");
    } finally {
      setBusy(null);
    }
  };

  const openPreviewTab = async () => {
    const w = window.open("about:blank", "_blank");
    let target = doc;
    if (dirty || isNew) {
      target = await saveDraft();
      if (!target) {
        w?.close();
        return;
      }
    }
    try {
      const r = await post(`/content/${resource}/${target.id}/preview-token`);
      const path = await previewPath(resource, target.draft || data);
      if (w) w.location.href = `${SITE_URL}${path}?preview=${encodeURIComponent(r.data.token)}`;
    } catch (err) {
      w?.close();
      toast.error(`Preview not available: ${err.message}`);
    }
  };

  // Ctrl/⌘+S saves a draft.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (!busy && (dirty || isNew)) saveDraft();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const [prefix, setPrefix] = useState("/");
  useEffect(() => {
    if (!def.slugField) return;
    previewPath(resource, { ...(data || {}), slug: "§" }).then((p) => setPrefix(p.split("§")[0]));
  }, [resource, def.slugField, data?.collection, data?.system]); // eslint-disable-line react-hooks/exhaustive-deps

  const ctx = useMemo(
    () => ({ errors: errors.map, data, published: doc?.status === "published", slugPrefix: prefix, onSlugEdited: () => (slugTouched.current = true), openGroup }),
    [errors.map, data, doc?.status, prefix, openGroup]
  );

  if (loadError) return <ErrorBox onRetry={load}>{loadError}</ErrorBox>;
  if (!data) return <Spinner />;

  const title = def.kind === "singleton" ? def.label : isNew ? `New ${def.singular.toLowerCase()}` : data[def.titleField] || saved?.[def.titleField] || def.singular;
  const status = doc?.status || "draft";
  const changes = doc?.hasUnpublishedChanges || dirty;
  const groups = def.kind === "singleton" ? Object.entries(def.fields).filter(([, f]) => f.type === "group") : [];
  const fieldsToShow = resource === "pages" && data.system ? Object.fromEntries(Object.entries(def.fields).filter(([k]) => k !== "slug")) : def.fields;

  return (
    <div className={`editor ${preview ? "editor--preview" : ""} editor--tab-${mobileTab}`}>
      <div className="editor__bar">
        <div className="editor__title">
          {def.kind === "collection" && (
            <Link to={`/content/${resource}`} className="back-link">
              <Icon name="chevronLeft" size={16} /> {def.label}
            </Link>
          )}
          <h1>{title}</h1>
          <div className="editor__status">
            {isNew ? <span className="badge badge--muted">Not saved yet</span> : <StatusBadge status={status} changes={doc?.hasUnpublishedChanges} />}
            {dirty && <span className="badge badge--accent">Unsaved edits</span>}
            {doc?.updatedAt && !dirty && <span className="muted small">Saved {timeAgo(doc.updatedAt)}</span>}
            {doc?.publishedAt && <span className="muted small hide-sm">· Live since {fmtDateTime(doc.publishedAt)}</span>}
          </div>
        </div>
        <div className="editor__actions">
          <div className="seg hide-sm" role="group" aria-label="Preview">
            <Button size="sm" variant={preview ? "active" : "ghost"} icon="eye" onClick={() => setPreview((p) => !p)} aria-pressed={preview}>
              Live preview
            </Button>
            {preview && (
              <>
                <IconButton icon="monitor" label="Desktop size" className={device === "desktop" ? "is-active" : ""} onClick={() => setDevice("desktop")} />
                <IconButton icon="phoneScreen" label="Phone size" className={device === "mobile" ? "is-active" : ""} onClick={() => setDevice("mobile")} />
              </>
            )}
          </div>
          <Button size="sm" variant="ghost" icon="external" onClick={openPreviewTab} busy={busy === "preview"} className="hide-sm">
            Preview
          </Button>
          <Button variant="outline" onClick={saveDraft} busy={busy === "save"} disabled={!!busy || (!dirty && !isNew)}>
            SAVE DRAFT
          </Button>
          <Button variant="primary" icon="globe" onClick={publish} busy={busy === "publish"} disabled={!!busy || (!changes && status === "published" && !isNew)}>
            PUBLISH TO WEBSITE
          </Button>
        </div>
      </div>

      <div className="editor__mobile-tabs">
        <button type="button" className={mobileTab === "edit" ? "is-active" : ""} onClick={() => setMobileTab("edit")}>
          Edit
        </button>
        <button
          type="button"
          className={mobileTab === "preview" ? "is-active" : ""}
          onClick={() => {
            setPreview(true);
            setMobileTab("preview");
          }}
        >
          Preview
        </button>
      </div>

      <div className="editor__body">
        <div className="editor__form">
          {conflict && (
            <Notice kind="warn">
              <strong>Someone else changed this.</strong> {conflict} Your version is kept on this device.{" "}
              <button type="button" className="link-btn" onClick={load}>
                Load their latest version
              </button>
            </Notice>
          )}
          {local && (
            <Notice kind="info" icon="history">
              You have unsaved edits on this device from {timeAgo(local.savedAt)}.
              {doc && local.baseRevision !== doc.draftRevision && " This has been saved again since then, so restoring will replace those newer changes."}{" "}
              <button
                type="button"
                className="link-btn"
                onClick={() => {
                  setData(local.data);
                  setLocal(null);
                }}
              >
                Restore my edits
              </button>{" "}
              ·{" "}
              <button
                type="button"
                className="link-btn"
                onClick={() => {
                  clearLocalDraft(resource, doc.id);
                  setLocal(null);
                }}
              >
                Discard them
              </button>
            </Notice>
          )}
          {errors.list.length > 0 && (
            <div className="alert alert--error" role="alert">
              <Icon name="alert" />
              <div>
                <strong>Please fix {errors.list.length === 1 ? "this" : `these ${errors.list.length} things`} first:</strong>
                <ul className="error-list">
                  {errors.list.slice(0, 12).map((e, i) => (
                    <li key={i}>
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() => {
                          const el = document.getElementById(`f-${(e.path || "").replace(/[^\w-]/g, "-")}`) || document.querySelector(".field--error");
                          el?.scrollIntoView({ block: "center", behavior: "smooth" });
                          el?.focus?.();
                        }}
                      >
                        {e.message}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          {doc?.hasUnpublishedChanges && status === "published" && !dirty && <Notice kind="info">This has saved changes that aren't on the website yet. Publish to put them live, or discard them.</Notice>}
          {resource === "testimonials" && <Notice kind="info">Only add words a real customer actually said, with their permission.</Notice>}
          {resource === "pages" && data.system && <Notice kind="info">This is a built-in page of the website. You can change its words, banner and extra content blocks; its address is fixed.</Notice>}

          {groups.length > 3 && (
            <nav className="section-jump" aria-label="Sections">
              {groups.map(([k, f]) => (
                <button
                  key={k}
                  type="button"
                  className={`chip ${Object.keys(errors.map).some((p) => p.startsWith(`${k}.`)) ? "chip--error" : ""}`}
                  onClick={() => {
                    setOpenGroup(k);
                    setTimeout(() => document.getElementById(`grp-${k}`)?.scrollIntoView({ block: "start", behavior: "smooth" }), 30);
                    previewScroll(k);
                  }}
                >
                  {f.label}
                </button>
              ))}
            </nav>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveDraft();
            }}
            noValidate
          >
            <FieldSet fields={fieldsToShow} value={data} onChange={change} ctx={{ ...ctx, collapseGroups: groups.length > 3 }} />
          </form>

          {!isNew && doc && (
            <section className="editor__more">
              <h2>More</h2>
              <div className="btn-row">
                <Button size="sm" icon="history" onClick={() => setShowVersions(true)}>
                  Published versions
                </Button>
                {doc.hasUnpublishedChanges && status === "published" && (
                  <Button size="sm" icon="refresh" busy={busy === "discard"} onClick={() => simple("discard", `/content/${resource}/${id}/discard`, "Your saved changes will be removed and the editor will show what's on the website now.", { confirmText: { title: "Discard unpublished changes?", button: "Discard changes" }, danger: true })}>
                    Discard unpublished changes
                  </Button>
                )}
                {def.kind === "collection" && status === "published" && (
                  <Button size="sm" icon="eye" busy={busy === "unpublish"} onClick={() => simple("unpublish", `/content/${resource}/${id}/unpublish`, "It will disappear from the website straight away. You can publish it again later.", { confirmText: { title: "Take this off the website?", button: "Take off website" }, danger: true })}>
                    Take off website
                  </Button>
                )}
                {def.kind === "collection" && (
                  <Button size="sm" icon="copy" busy={busy === "duplicate"} onClick={() => simple("duplicate", `/content/${resource}/${id}/duplicate`, null, { after: (d) => navigate(`/content/${resource}/${d.id}`) })}>
                    Duplicate
                  </Button>
                )}
                {def.kind === "collection" && !data.system && can("content") && (
                  <Button size="sm" variant="danger-ghost" icon="trash" busy={busy === "delete"} onClick={remove}>
                    Delete
                  </Button>
                )}
              </div>
            </section>
          )}
        </div>

        {preview && <LivePreview resource={resource} data={data} device={device} scrollTo={openGroup} />}
      </div>

      {showVersions && (
        <Versions
          resource={resource}
          id={id}
          onClose={() => setShowVersions(false)}
          onRestored={(d, message) => {
            applyDoc(d);
            toast.success(message);
            setShowVersions(false);
          }}
        />
      )}
    </div>
  );

  function previewScroll(section) {
    window.dispatchEvent(new CustomEvent("swastam:preview-scroll", { detail: SECTION_ANCHORS[section] }));
  }
}

/** Website address for previewing (projects need their collection's address). */
async function previewPath(resource, d) {
  if (resource === "projects" && d?.collection) {
    try {
      const list = await get("/content/project-collections?limit=200");
      const c = list.find((x) => x.id === d.collection);
      return publicPath(resource, { ...d, collectionSlug: c?.slug });
    } catch {
      /* fall through */
    }
  }
  return publicPath(resource, d || {});
}

function LivePreview({ resource, data, device }) {
  const frame = useRef(null);
  const ready = useRef(false);
  const latest = useRef(data);
  const [path, setPath] = useState(null);
  const [loaded, setLoaded] = useState(false);
  latest.current = data;

  useEffect(() => {
    previewPath(resource, data).then(setPath);
  }, [resource, data?.slug, data?.collection]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = useCallback(
    (scrollTo) => {
      if (!ready.current || !frame.current?.contentWindow) return;
      frame.current.contentWindow.postMessage({ type: "swastam:preview", resource, data: latest.current, scrollTo }, SITE_ORIGIN || "*");
    },
    [resource]
  );

  useEffect(() => {
    const onMsg = (e) => {
      if (e.origin !== SITE_ORIGIN || e.source !== frame.current?.contentWindow) return;
      if (e.data?.type === "swastam:preview-ready") {
        ready.current = true;
        send();
      }
    };
    const onScroll = (e) => e.detail && send(e.detail);
    window.addEventListener("message", onMsg);
    window.addEventListener("swastam:preview-scroll", onScroll);
    return () => {
      window.removeEventListener("message", onMsg);
      window.removeEventListener("swastam:preview-scroll", onScroll);
    };
  }, [send]);

  useEffect(() => {
    const t = setTimeout(() => send(), 250);
    return () => clearTimeout(t);
  }, [data, send]);

  if (!path) return <div className="preview" />;
  return (
    <div className={`preview preview--${device}`}>
      <div className="preview__bar">
        <span className="preview__dot" />
        <span className="preview__url">
          {SITE_URL.replace(/^https?:\/\//, "")}
          {path}
        </span>
        <span className="muted small">Preview · not live</span>
      </div>
      <div className="preview__frame-wrap">
        {!loaded && <Spinner label="Loading the website…" />}
        <iframe
          ref={frame}
          title="Live preview of the website"
          src={`${SITE_URL}${path}?preview=live`}
          onLoad={() => setLoaded(true)}
          sandbox="allow-scripts allow-same-origin allow-popups"
          referrerPolicy="no-referrer"
        />
      </div>
    </div>
  );
}

function Versions({ resource, id, onClose, onRestored }) {
  const [state, setState] = useState({ items: null, error: null });
  const [busy, setBusy] = useState(null);
  const confirm = useConfirm();
  useEffect(() => {
    get(`/content/${resource}/${id}/versions`)
      .then((items) => setState({ items, error: null }))
      .catch((err) => setState({ items: [], error: err.message }));
  }, [resource, id]);
  const restore = async (v) => {
    if (!(await confirm({ title: `Restore version ${v.version}?`, message: "It becomes your draft. The website doesn't change until you publish it.", confirm: "Restore as draft" }))) return;
    setBusy(v.id);
    try {
      const r = await post(`/content/${resource}/${id}/versions/${v.id}/restore`);
      onRestored(r.data, r.message);
    } catch (err) {
      setState((s) => ({ ...s, error: err.message }));
    } finally {
      setBusy(null);
    }
  };
  return (
    <Modal title="Published versions" onClose={onClose}>
      <ErrorBox>{state.error}</ErrorBox>
      {!state.items ? (
        <Spinner />
      ) : state.items.length ? (
        <ul className="versions">
          {state.items.map((v) => (
            <li key={v.id}>
              <div>
                <strong>Version {v.version}</strong>
                <span className="muted small">
                  {fmtDateTime(v.createdAt)}
                  {v.publishedByName ? ` · ${v.publishedByName}` : ""}
                  {v.title ? ` · ${v.title}` : ""}
                </span>
              </div>
              <Button size="sm" busy={busy === v.id} onClick={() => restore(v)}>
                Restore
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">No published versions yet. A version is kept every time you publish.</p>
      )}
    </Modal>
  );
}
