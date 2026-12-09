import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AssetThumb, folderLabel, MediaBrowser, Uploader, useFolders } from "../components/MediaBrowser.jsx";
import { Button, ErrorBox, Field, Modal, PageHeader, useConfirm } from "../components/ui.jsx";
import { api, get, patch } from "../lib/api.js";
import { useToast } from "../lib/toast.jsx";
import { fmtBytes, fmtDateTime } from "../lib/util.js";

export default function Media() {
  const [open, setOpen] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  return (
    <div>
      <PageHeader title="Media library" description="Photos and videos used on the website. Replace a file here and every page using it updates." />
      <Uploader onUploaded={() => setReloadKey((k) => k + 1)} />
      <MediaBrowser onOpen={setOpen} reloadKey={reloadKey} />
      {open && (
        <AssetDetail
          asset={open}
          onClose={() => setOpen(null)}
          onChanged={() => setReloadKey((k) => k + 1)}
        />
      )}
    </div>
  );
}

function AssetDetail({ asset: initial, onClose, onChanged }) {
  const toast = useToast();
  const confirm = useConfirm();
  const folders = useFolders();
  const [asset, setAsset] = useState(initial);
  const [form, setForm] = useState({ title: initial.title || "", alt: initial.alt || "", folder: initial.folder, tags: (initial.tags || []).join(", ") });
  const [usage, setUsage] = useState(null);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const replaceInput = useRef(null);

  useEffect(() => {
    get(`/media/${initial.id}/usage`)
      .then(setUsage)
      .catch(() => setUsage([]));
  }, [initial.id]);

  const save = async () => {
    setBusy("save");
    setError(null);
    try {
      const r = await patch(`/media/${asset.id}`, { title: form.title, alt: form.alt, folder: form.folder, tags: form.tags.split(",").map((t) => t.trim()).filter(Boolean) });
      setAsset(r.data);
      toast.success(r.message);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  };

  const replace = async (file) => {
    if (!file) return;
    if (!(await confirm({ title: "Replace this file?", message: `Every page using it${usage?.length ? ` (${usage.length})` : ""} will show the new file. This can't be undone.`, confirm: "Replace" }))) return;
    const form = new FormData();
    form.append("files", file);
    setBusy("replace");
    setError(null);
    try {
      const r = await api(`/media/${asset.id}/replace`, { method: "POST", form });
      setAsset(r.data);
      toast.success(r.message);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
      if (replaceInput.current) replaceInput.current.value = "";
    }
  };

  const remove = async () => {
    if (!(await confirm({ title: "Delete this file?", message: "It will be removed from the media library permanently.", confirm: "Delete", danger: true }))) return;
    setBusy("delete");
    setError(null);
    try {
      const r = await api(`/media/${asset.id}`, { method: "DELETE" });
      toast.success(r.message);
      onChanged();
      onClose();
    } catch (err) {
      setError(err.message);
      if (err.details?.usage) setUsage(err.details.usage);
      setBusy(null);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(asset.url);
      toast.success("Link copied.");
    } catch {
      toast.error("Couldn't copy. Select the link and copy it yourself.");
    }
  };

  return (
    <Modal
      title={asset.title || asset.originalName || "File"}
      onClose={onClose}
      wide
      footer={
        <>
          <Button variant="danger-ghost" icon="trash" busy={busy === "delete"} onClick={remove} disabled={Boolean(usage?.length)} title={usage?.length ? "Used on the website — remove it there first, or use Replace" : undefined}>
            Delete
          </Button>
          <span className="grow" />
          <Button icon="upload" busy={busy === "replace"} onClick={() => replaceInput.current?.click()}>
            Replace file
          </Button>
          <Button variant="primary" busy={busy === "save"} onClick={save}>
            Save details
          </Button>
        </>
      }
    >
      <input ref={replaceInput} type="file" hidden accept={asset.resourceType === "video" ? "video/*" : "image/*"} onChange={(e) => replace(e.target.files?.[0])} />
      <ErrorBox>{error}</ErrorBox>
      <div className="asset-detail">
        <div className="asset-detail__preview">{asset.resourceType === "video" ? <video src={asset.url} controls preload="metadata" /> : <AssetThumb asset={asset} />}</div>
        <div>
          <Field id="ad-alt" label="Description (alt text)" help="Describe what's in the photo. Google and screen readers use this.">
            <input id="ad-alt" className="input" maxLength={200} value={form.alt} onChange={(e) => setForm((f) => ({ ...f, alt: e.target.value }))} />
          </Field>
          <Field id="ad-title" label="Name in the library">
            <input id="ad-title" className="input" maxLength={200} value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
          </Field>
          <div className="form-grid">
            <Field id="ad-folder" label="Folder">
              <select id="ad-folder" className="input" value={form.folder} onChange={(e) => setForm((f) => ({ ...f, folder: e.target.value }))}>
                {folders.map((f) => (
                  <option key={f} value={f}>
                    {folderLabel(f)}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="ad-tags" label="Tags" help="Separate with commas.">
              <input id="ad-tags" className="input" value={form.tags} onChange={(e) => setForm((f) => ({ ...f, tags: e.target.value }))} />
            </Field>
          </div>
          <dl className="details details--compact">
            <div>
              <dt>Size</dt>
              <dd>
                {asset.width && asset.height ? `${asset.width} × ${asset.height} px · ` : ""}
                {fmtBytes(asset.bytes)} {asset.format?.toUpperCase()}
              </dd>
            </div>
            <div>
              <dt>Uploaded</dt>
              <dd>
                {fmtDateTime(asset.createdAt)}
                {asset.uploadedByName ? ` by ${asset.uploadedByName}` : ""}
              </dd>
            </div>
            <div className="span-2">
              <dt>Link</dt>
              <dd className="url-row">
                <code>{asset.url}</code>
                <Button size="sm" icon="copy" onClick={copy}>
                  Copy
                </Button>
              </dd>
            </div>
          </dl>
          <h3 className="h3">Used on</h3>
          {usage === null ? (
            <p className="muted small">Checking…</p>
          ) : usage.length ? (
            <ul className="mini-list">
              {usage.map((u) => (
                <li key={`${u.resource}:${u.id}`}>
                  <Link to={u.singleton ? `/content/${u.resource}` : `/content/${u.resource}/${u.id}`} onClick={onClose}>
                    <strong>{u.title}</strong>
                    <span className="muted small">{u.resourceLabel}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">Not used anywhere yet.</p>
          )}
        </div>
      </div>
    </Modal>
  );
}
