import { useEffect, useRef, useState } from "react";
import { api, get, qs } from "../lib/api.js";
import { useDebounced, useLoad } from "../lib/hooks.js";
import { useToast } from "../lib/toast.jsx";
import { fmtBytes, imageSrc } from "../lib/util.js";
import Icon from "./Icon.jsx";
import { Button, Empty, ErrorBox, Modal, Pager, Spinner } from "./ui.jsx";

let foldersCache = null;
export function useFolders() {
  const [folders, setFolders] = useState(foldersCache || []);
  useEffect(() => {
    if (foldersCache) return;
    get("/media/folders")
      .then((f) => {
        foldersCache = f;
        setFolders(f);
      })
      .catch(() => {});
  }, []);
  return folders;
}

export const folderLabel = (f) => f[0].toUpperCase() + f.slice(1).replace(/-/g, " ");

/** Upload area: drag & drop or choose files. Reports every file's result honestly. */
export function Uploader({ folder: initialFolder = "general", accept = "image/*,video/*", onUploaded }) {
  const folders = useFolders();
  const [folder, setFolder] = useState(initialFolder);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [over, setOver] = useState(false);
  const input = useRef(null);
  const toast = useToast();

  const upload = async (fileList) => {
    const files = [...fileList];
    if (!files.length) return;
    const form = new FormData();
    files.forEach((f) => form.append("files", f));
    form.append("folder", folder);
    setBusy(true);
    setResult(null);
    try {
      const r = await api("/media", { method: "POST", form });
      setResult({ uploaded: r.data.uploaded, failed: r.data.failed, message: r.message });
      if (!r.data.failed.length) toast.success(r.message);
      onUploaded?.(r.data.uploaded);
    } catch (err) {
      setResult({ uploaded: [], failed: err.details?.failed || [], error: err.message });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className="uploader">
      <div
        className={`dropzone ${over ? "is-over" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          upload(e.dataTransfer.files);
        }}
      >
        {busy ? (
          <Spinner label="Uploading… large photos can take a little while." />
        ) : (
          <>
            <Icon name="upload" size={26} />
            <p>
              Drag photos or videos here, or{" "}
              <button type="button" className="link-btn" onClick={() => input.current?.click()}>
                choose files
              </button>
            </p>
            <label className="uploader__folder">
              Save to folder{" "}
              <select value={folder} onChange={(e) => setFolder(e.target.value)}>
                {(folders.length ? folders : [folder]).map((f) => (
                  <option key={f} value={f}>
                    {folderLabel(f)}
                  </option>
                ))}
              </select>
            </label>
            <small>JPG, PNG, WebP or MP4. Several files at once are fine.</small>
          </>
        )}
        <input ref={input} type="file" multiple accept={accept} hidden onChange={(e) => upload(e.target.files)} />
      </div>
      {result && (result.failed.length > 0 || result.error) && (
        <ErrorBox>
          {result.error || result.message}
          {result.failed.length > 0 && (
            <ul className="upload-fails">
              {result.failed.map((f, i) => (
                <li key={i}>
                  <strong>{f.name}</strong>: {f.message}
                </li>
              ))}
            </ul>
          )}
        </ErrorBox>
      )}
    </div>
  );
}

export function AssetThumb({ asset }) {
  if (asset.resourceType === "video") return <video src={asset.url} muted preload="metadata" className="thumb-media" />;
  return <img src={imageSrc({ url: asset.url, type: asset.resourceType }, 400)} alt={asset.alt || ""} loading="lazy" className="thumb-media" />;
}

/** Grid of media with search and filters. `select`: "single" | "multiple" | undefined. */
export function MediaBrowser({ select, type, onPick, onOpen, folder: initialFolder = "", reloadKey = 0 }) {
  const folders = useFolders();
  const [q, setQ] = useState("");
  const [folder, setFolder] = useState(initialFolder);
  const [kind, setKind] = useState(type || "");
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState([]);
  const [bump, setBump] = useState(0);
  const dq = useDebounced(q);
  useEffect(() => setPage(1), [dq, folder, kind]);
  const list = useLoad(() => api(`/media${qs({ q: dq, folder, type: kind, page, limit: 40 })}`), [dq, folder, kind, page, bump, reloadKey]);

  const toggle = (a) => {
    if (select === "single") return onPick?.([a]);
    setPicked((p) => (p.some((x) => x.id === a.id) ? p.filter((x) => x.id !== a.id) : [...p, a]));
  };

  return (
    <div className="media-browser">
      {select && (
        <Uploader
          folder={initialFolder || "general"}
          accept={type === "video" ? "video/*" : type === "image" ? "image/*" : "image/*,video/*"}
          onUploaded={(items) => {
            setBump((b) => b + 1);
            if (select === "single" && items.length === 1) onPick?.(items);
            else if (select === "multiple") setPicked((p) => [...p, ...items]);
          }}
        />
      )}
      <div className="toolbar">
        <label className="search">
          <Icon name="search" />
          <input type="search" placeholder="Search by name, description or tag" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search media" />
        </label>
        <select value={folder} onChange={(e) => setFolder(e.target.value)} aria-label="Folder">
          <option value="">All folders</option>
          {folders.map((f) => (
            <option key={f} value={f}>
              {folderLabel(f)}
            </option>
          ))}
        </select>
        {!type && (
          <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Type">
            <option value="">Photos & videos</option>
            <option value="image">Photos</option>
            <option value="video">Videos</option>
          </select>
        )}
      </div>
      <ErrorBox onRetry={list.reload}>{list.error}</ErrorBox>
      {list.loading && !list.data ? (
        <Spinner />
      ) : list.data?.length ? (
        <ul className="media-grid">
          {list.data.map((a) => {
            const on = picked.some((x) => x.id === a.id);
            return (
              <li key={a.id}>
                <button type="button" className={`media-card ${on ? "is-picked" : ""}`} onClick={() => (select ? toggle(a) : onOpen?.(a))} aria-pressed={select === "multiple" ? on : undefined}>
                  <span className="media-card__img">
                    <AssetThumb asset={a} />
                    {a.resourceType === "video" && <span className="media-card__tag">Video</span>}
                    {on && (
                      <span className="media-card__check">
                        <Icon name="check" size={16} />
                      </span>
                    )}
                  </span>
                  <span className="media-card__meta">
                    <strong>{a.title || a.originalName}</strong>
                    <small>
                      {a.width && a.height ? `${a.width}×${a.height}` : ""} {fmtBytes(a.bytes)}
                      {!a.alt && a.resourceType === "image" && <em className="warn-text"> · no description</em>}
                    </small>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty icon="image" title={dq || folder ? "Nothing matches" : "No media yet"}>
          {dq || folder ? "Try another search or folder." : "Upload your project photos to use them anywhere on the website."}
        </Empty>
      )}
      <Pager meta={list.meta} onPage={setPage} />
      {select === "multiple" && (
        <div className="picker-foot">
          <span>{picked.length} selected</span>
          <Button variant="primary" disabled={!picked.length} onClick={() => onPick?.(picked)}>
            Use {picked.length || ""} selected
          </Button>
        </div>
      )}
    </div>
  );
}

export function MediaPicker({ title = "Choose from the media library", multiple, type = "image", folder, onPick, onClose }) {
  return (
    <Modal title={title} onClose={onClose} wide>
      <MediaBrowser
        select={multiple ? "multiple" : "single"}
        type={type}
        folder={folder}
        onPick={(items) => {
          onPick(items);
          onClose();
        }}
      />
    </Modal>
  );
}
