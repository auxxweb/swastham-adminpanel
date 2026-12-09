/**
 * Schema-driven form. Field definitions come from GET /admin/schemas, so every
 * field the server accepts can be edited here — no hard-coded forms.
 *
 * Values are edited in place and passed up with onChange. Server validation
 * errors arrive as { "hero.heading": "message" } and are shown on the field.
 */
import { useEffect, useMemo, useState } from "react";
import { get } from "../../lib/api.js";
import { move, useReorder } from "../../lib/reorder.js";
import { useSchemas } from "../../lib/schemas.jsx";
import { imageSrc, newKey, slugify } from "../../lib/util.js";
import Icon from "../Icon.jsx";
import { MediaPicker } from "../MediaBrowser.jsx";
import { Button, Field, IconButton } from "../ui.jsx";
import RichText from "./RichText.jsx";

const idFor = (path) => `f-${path.replace(/[^\w-]/g, "-")}`;
const hasErrorsUnder = (errors, path) => Object.keys(errors || {}).some((k) => k === path || k.startsWith(`${path}.`));

/** Renders all fields of an object. */
export function FieldSet({ fields, value, onChange, path = "", ctx }) {
  const v = value && typeof value === "object" ? value : {};
  return (
    <div className="fieldset">
      {Object.entries(fields).map(([name, field]) => (
        <FieldEditor
          key={name}
          name={name}
          field={field}
          value={v[name]}
          path={path ? `${path}.${name}` : name}
          ctx={ctx}
          onChange={(nv) => onChange({ ...v, [name]: nv })}
        />
      ))}
    </div>
  );
}

export function FieldEditor({ name, field, value, onChange, path, ctx }) {
  const id = idFor(path);
  const error = ctx.errors?.[path];
  const common = { id, "aria-invalid": error ? true : undefined, "aria-describedby": error ? `${id}-error` : undefined };
  const wrap = (control, extra = {}) => (
    <Field id={id} label={field.label} help={field.help} error={error} required={field.required} {...extra}>
      {control}
    </Field>
  );

  switch (field.type) {
    case "text":
      return wrap(<TextInput field={field} value={value} onChange={onChange} common={common} />);
    case "richtext":
      return wrap(<RichText id={id} value={value || ""} onChange={onChange} invalid={Boolean(error)} describedBy={common["aria-describedby"]} />);
    case "slug":
      return wrap(<SlugInput field={field} value={value} onChange={onChange} common={common} ctx={ctx} />);
    case "number":
      return wrap(
        <input
          type="number"
          className="input input--short"
          min={field.min}
          max={field.max}
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}
          {...common}
        />
      );
    case "date":
      return wrap(<input type="date" className="input input--short" value={value || ""} onChange={(e) => onChange(e.target.value || undefined)} {...common} />);
    case "toggle":
      return <Toggle id={id} label={field.label} help={field.help} checked={value ?? field.default ?? false} onChange={onChange} />;
    case "select":
      return wrap(
        <select className="input" value={value ?? ""} onChange={(e) => onChange(e.target.value || undefined)} {...common}>
          <option value="">{field.required ? "Please choose…" : "— Default —"}</option>
          {field.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
    case "multiselect":
      return wrap(field.orderable ? <OrderedChoices field={field} value={value} onChange={onChange} /> : <Choices field={field} value={value} onChange={onChange} />);
    case "tags":
      return wrap(<TagsInput value={value} onChange={onChange} common={common} max={field.max} />);
    case "link":
      return wrap(<LinkInput value={value} onChange={onChange} common={common} />);
    case "url":
      return wrap(<UrlInput field={field} value={value} onChange={onChange} common={common} />);
    case "email":
      return wrap(<input type="email" className="input" value={value || ""} onChange={(e) => onChange(e.target.value)} autoComplete="off" {...common} />);
    case "phone":
      return wrap(<input type="tel" className="input input--short" value={value || ""} onChange={(e) => onChange(e.target.value)} placeholder="+91 98954 43222" {...common} />);
    case "image":
      return wrap(<ImageInput field={field} value={value} onChange={onChange} id={id} />);
    case "images":
      return wrap(<ImagesInput field={field} value={value} onChange={onChange} />);
    case "ref":
      return wrap(<RefInput field={field} value={value} onChange={onChange} common={common} />);
    case "group":
      return <GroupField field={field} value={value} onChange={onChange} path={path} ctx={ctx} />;
    case "list":
      return <ListField field={field} value={value} onChange={onChange} path={path} ctx={ctx} />;
    case "blocks":
      return <BlocksField field={field} value={value} onChange={onChange} path={path} ctx={ctx} />;
    default:
      return null;
  }
}

// ── Simple inputs ─────────────────────────────────────────────────────────────
function Counter({ value, max }) {
  if (!max || max > 600) return null;
  const n = (value || "").length;
  return <span className={`counter ${n > max ? "is-over" : ""}`}>{`${n}/${max}`}</span>;
}

function TextInput({ field, value, onChange, common }) {
  return (
    <div className="with-counter">
      {field.multiline ? (
        <textarea className="input" rows={field.rows || 4} value={value || ""} onChange={(e) => onChange(e.target.value)} {...common} />
      ) : (
        <input type="text" className="input" value={value || ""} onChange={(e) => onChange(e.target.value)} {...common} />
      )}
      <Counter value={value} max={field.max} />
    </div>
  );
}

function SlugInput({ field, value, onChange, common, ctx }) {
  const source = ctx.data?.[field.from];
  return (
    <div className="slug">
      <div className="input-group">
        <span className="input-group__pre">{ctx.slugPrefix || "/"}</span>
        <input
          type="text"
          className="input"
          value={value || ""}
          onChange={(e) => {
            ctx.onSlugEdited?.();
            onChange(e.target.value.toLowerCase().replace(/\s+/g, "-"));
          }}
          spellCheck={false}
          {...common}
        />
      </div>
      {source && slugify(source) !== value && (
        <button type="button" className="link-btn" onClick={() => onChange(slugify(source))}>
          Use “{slugify(source)}”
        </button>
      )}
      {ctx.published && <p className="field__help warn-text">Changing the address of a live page breaks links people have saved or shared.</p>}
    </div>
  );
}

export function Toggle({ id, label, help, checked, onChange, disabled }) {
  return (
    <div className="field field--toggle">
      <label className="switch" htmlFor={id}>
        <input id={id} type="checkbox" role="switch" checked={Boolean(checked)} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <span className="switch__track" aria-hidden />
        <span className="switch__label">{label}</span>
      </label>
      {help && <p className="field__help">{help}</p>}
    </div>
  );
}

function Choices({ field, value, onChange }) {
  const set = new Set(Array.isArray(value) ? value : []);
  return (
    <div className="choices">
      {field.options.map((o) => (
        <label key={o.value} className="choice">
          <input type="checkbox" checked={set.has(o.value)} onChange={(e) => onChange(e.target.checked ? [...set, o.value] : [...set].filter((x) => x !== o.value))} />
          {o.label}
        </label>
      ))}
    </div>
  );
}

/** Checklist whose order matters (homepage sections). Unchecked items are hidden. */
function OrderedChoices({ field, value, onChange }) {
  const chosen = Array.isArray(value) && value.length ? value : field.options.map((o) => o.value);
  const rows = [...chosen.map((v) => ({ v, on: true })), ...field.options.filter((o) => !chosen.includes(o.value)).map((o) => ({ v: o.value, on: false }))];
  const label = (v) => field.options.find((o) => o.value === v)?.label || v;
  const commit = (list) => onChange(list.filter((r) => r.on).map((r) => r.v));
  const drag = useReorder(rows, commit);
  return (
    <ol className="ordered">
      {rows.map((r, i) => (
        <li key={r.v} className={`ordered__row ${r.on ? "" : "is-off"}`} {...drag(i)}>
          <Icon name="drag" className="drag-handle" />
          <label className="choice">
            <input type="checkbox" checked={r.on} onChange={(e) => commit(rows.map((x) => (x.v === r.v ? { ...x, on: e.target.checked } : x)))} />
            {label(r.v)}
          </label>
          <span className="row-actions">
            <IconButton icon="up" label={`Move ${label(r.v)} up`} disabled={i === 0} onClick={() => commit(move(rows, i, i - 1))} />
            <IconButton icon="down" label={`Move ${label(r.v)} down`} disabled={i === rows.length - 1} onClick={() => commit(move(rows, i, i + 1))} />
          </span>
        </li>
      ))}
    </ol>
  );
}

function TagsInput({ value, onChange, common, max = 30 }) {
  const tags = Array.isArray(value) ? value : [];
  const [text, setText] = useState("");
  const add = () => {
    const parts = text
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length) onChange([...new Set([...tags, ...parts])].slice(0, max));
    setText("");
  };
  return (
    <div className="tags">
      {tags.map((t) => (
        <span key={t} className="tag">
          {t}
          <button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(tags.filter((x) => x !== t))}>
            ×
          </button>
        </span>
      ))}
      <input
        type="text"
        className="tags__input"
        value={text}
        placeholder={tags.length ? "Add another…" : "Type and press Enter"}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            add();
          } else if (e.key === "Backspace" && !text && tags.length) onChange(tags.slice(0, -1));
        }}
        onBlur={add}
        {...common}
      />
    </div>
  );
}

const COMMON_LINKS = ["/", "/about/", "/services/", "/projects/", "/manufacturing/", "/gallery/", "/blogs/", "/faq/", "/testimonials/", "/careers/", "/contact/", "/privacy/", "/terms/", "whatsapp"];

function LinkInput({ value, onChange, common }) {
  return (
    <>
      <input type="text" className="input" list="swastam-links" value={value || ""} onChange={(e) => onChange(e.target.value)} placeholder="/contact/ or https://…" spellCheck={false} {...common} />
      <datalist id="swastam-links">
        {COMMON_LINKS.filter((l) => l !== "whatsapp").map((l) => (
          <option key={l} value={l} />
        ))}
      </datalist>
    </>
  );
}

function UrlInput({ field, value, onChange, common }) {
  const [picking, setPicking] = useState(false);
  return (
    <div className="url-input">
      <input type="url" className="input" value={value || ""} onChange={(e) => onChange(e.target.value)} placeholder="https://…" spellCheck={false} {...common} />
      {field.video && (
        <Button size="sm" icon="image" onClick={() => setPicking(true)}>
          Choose video
        </Button>
      )}
      {picking && <MediaPicker title="Choose a video" type="video" folder="videos" onPick={([a]) => onChange(a.url)} onClose={() => setPicking(false)} />}
    </div>
  );
}

// ── Images ────────────────────────────────────────────────────────────────────
const fromAsset = (a, alt) => ({ assetId: a.id, url: a.url, width: a.width, height: a.height, type: a.resourceType, alt: alt || a.alt || "" });

function ImageInput({ field, value, onChange, id }) {
  const [picking, setPicking] = useState(false);
  const src = imageSrc(value, 480);
  return (
    <div className="image-input">
      <div className="image-input__preview">
        {src ? <img src={src} alt="" /> : value?.missing ? <span className="warn-text">This image was deleted from the media library.</span> : <span className="muted">No image</span>}
        {value?.local && <span className="badge badge--muted image-input__tag">Built-in website photo</span>}
      </div>
      <div className="image-input__side">
        <div className="btn-row">
          <Button size="sm" icon="image" onClick={() => setPicking(true)}>
            {value ? "Change image" : "Choose image"}
          </Button>
          {value && (
            <Button size="sm" variant="ghost" icon="x" onClick={() => onChange(undefined)}>
              Remove
            </Button>
          )}
        </div>
        {value && (
          <label className="mini-field" htmlFor={`${id}-alt`}>
            <span>Describe the image (for Google and screen readers)</span>
            <input id={`${id}-alt`} type="text" className="input input--sm" maxLength={200} value={value.alt || ""} onChange={(e) => onChange({ ...value, alt: e.target.value })} placeholder="e.g. Walnut modular kitchen with quartz counter" />
          </label>
        )}
      </div>
      {picking && <MediaPicker onPick={([a]) => onChange(fromAsset(a, value?.alt))} onClose={() => setPicking(false)} folder={field.folder} />}
    </div>
  );
}

function ImagesInput({ field, value, onChange }) {
  const list = Array.isArray(value) ? value : [];
  const [picking, setPicking] = useState(false);
  const drag = useReorder(list, onChange);
  const max = field.max || 60;
  return (
    <div className="images-input">
      {list.length > 0 && (
        <ul className="images-input__grid">
          {list.map((img, i) => (
            <li key={`${img.assetId || img.local}-${i}`} className="images-input__item" {...drag(i)}>
              <img src={imageSrc(img, 320) || ""} alt="" />
              <input type="text" className="input input--sm" placeholder="Caption (optional)" maxLength={200} value={img.caption || ""} onChange={(e) => onChange(list.map((x, j) => (j === i ? { ...x, caption: e.target.value } : x)))} aria-label={`Caption for image ${i + 1}`} />
              <span className="row-actions">
                <IconButton icon="chevronLeft" label="Move earlier" disabled={i === 0} onClick={() => onChange(move(list, i, i - 1))} />
                <IconButton icon="chevronRight" label="Move later" disabled={i === list.length - 1} onClick={() => onChange(move(list, i, i + 1))} />
                <IconButton icon="trash" label="Remove image" onClick={() => onChange(list.filter((_, j) => j !== i))} />
              </span>
            </li>
          ))}
        </ul>
      )}
      <Button size="sm" icon="plus" disabled={list.length >= max} onClick={() => setPicking(true)}>
        Add images
      </Button>
      <span className="muted small"> {list.length} of up to {max}. Drag to reorder.</span>
      {picking && <MediaPicker multiple onPick={(assets) => onChange([...list, ...assets.map((a) => fromAsset(a))].slice(0, max))} onClose={() => setPicking(false)} />}
    </div>
  );
}

// ── References to other content ───────────────────────────────────────────────
const refCache = new Map();
function useRefOptions(resource) {
  const [state, setState] = useState(() => refCache.get(resource) || { items: null, error: null });
  useEffect(() => {
    if (refCache.has(resource)) return;
    get(`/content/${resource}?limit=200`)
      .then((items) => {
        const s = { items, error: null };
        refCache.set(resource, s);
        setState(s);
      })
      .catch((err) => setState({ items: [], error: err.message }));
  }, [resource]);
  return state;
}
export const clearRefCache = (resource) => (resource ? refCache.delete(resource) : refCache.clear());

function RefInput({ field, value, onChange, common }) {
  const { items, error } = useRefOptions(field.resource);
  const label = (it) => `${it.title}${it.status !== "published" ? " (not published)" : ""}`;
  if (error) return <p className="field__error">Couldn't load the list: {error}</p>;
  if (!items) return <p className="muted">Loading…</p>;
  if (!field.multiple) {
    return (
      <select className="input" value={value || ""} onChange={(e) => onChange(e.target.value || undefined)} {...common}>
        <option value="">{field.required ? "Please choose…" : "— None —"}</option>
        {items.map((it) => (
          <option key={it.id} value={it.id}>
            {label(it)}
          </option>
        ))}
      </select>
    );
  }
  const chosen = Array.isArray(value) ? value : [];
  const byId = new Map(items.map((it) => [it.id, it]));
  const rest = items.filter((it) => !chosen.includes(it.id));
  return (
    <div className="refs">
      {chosen.length > 0 && (
        <ol className="ordered">
          {chosen.map((cid, i) => (
            <li key={cid} className="ordered__row">
              <span className="grow">{byId.get(cid) ? label(byId.get(cid)) : <em className="warn-text">Deleted item</em>}</span>
              <span className="row-actions">
                <IconButton icon="up" label="Move up" disabled={i === 0} onClick={() => onChange(move(chosen, i, i - 1))} />
                <IconButton icon="down" label="Move down" disabled={i === chosen.length - 1} onClick={() => onChange(move(chosen, i, i + 1))} />
                <IconButton icon="x" label="Remove" onClick={() => onChange(chosen.filter((x) => x !== cid))} />
              </span>
            </li>
          ))}
        </ol>
      )}
      {rest.length > 0 && (
        <select className="input" value="" onChange={(e) => e.target.value && onChange([...chosen, e.target.value])} {...common}>
          <option value="">+ Add…</option>
          {rest.map((it) => (
            <option key={it.id} value={it.id}>
              {label(it)}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

// ── Groups, lists and blocks ──────────────────────────────────────────────────
function GroupField({ field, value, onChange, path, ctx }) {
  const v = value && typeof value === "object" ? value : {};
  const hasVisible = field.fields.visible?.type === "toggle";
  const { visible, ...rest } = field.fields;
  const fields = hasVisible ? rest : field.fields;
  const errorInside = hasErrorsUnder(ctx.errors, path);
  const shown = hasVisible ? (v.visible ?? field.fields.visible.default ?? true) : true;
  const body = (
    <>
      {hasVisible && <Toggle id={idFor(`${path}.visible`)} label={visible.label} help={visible.help} checked={shown} onChange={(on) => onChange({ ...v, visible: on })} />}
      <div className={field.inline ? "fieldset--inline" : ""}>
        <FieldSet fields={fields} value={v} onChange={onChange} path={path} ctx={ctx} />
      </div>
    </>
  );
  if (field.collapsed || ctx.collapseGroups) {
    return (
      <details className={`group group--collapsible ${hasVisible && !shown ? "is-hidden" : ""}`} open={errorInside || ctx.openGroup === path || undefined} id={`grp-${path}`} data-section={path}>
        <summary>
          <span>{field.label}</span>
          {hasVisible && !shown && <span className="badge badge--muted">Hidden</span>}
          {errorInside && <span className="badge badge--danger">Needs attention</span>}
          <Icon name="chevronDown" className="summary-chevron" />
        </summary>
        <div className="group__body">
          {field.help && <p className="field__help">{field.help}</p>}
          {body}
        </div>
      </details>
    );
  }
  return (
    <fieldset className={`group ${field.inline ? "group--inline" : ""}`} id={`grp-${path}`} data-section={path}>
      <legend>{field.label}</legend>
      {field.help && <p className="field__help">{field.help}</p>}
      {body}
    </fieldset>
  );
}

function itemTitle(field, item, i) {
  const t = field.titleKey ? item?.[field.titleKey] : null;
  const s = typeof t === "string" ? t.replace(/<[^>]+>/g, "").trim() : "";
  return s || `${field.itemLabel ? field.itemLabel[0].toUpperCase() + field.itemLabel.slice(1) : "Item"} ${i + 1}`;
}

function ListField({ field, value, onChange, path, ctx }) {
  const list = Array.isArray(value) ? value : [];
  const [open, setOpen] = useState(() => new Set());
  const drag = useReorder(list, onChange);
  const max = field.max || 100;
  const fixed = Boolean(field.fixedItems);
  const toggle = (k) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  const add = () => {
    const item = { _key: newKey() };
    for (const [k, f] of Object.entries(field.fields)) if (f.type === "toggle" && f.default !== undefined) item[k] = f.default;
    onChange([...list, item]);
    setOpen((s) => new Set(s).add(item._key));
  };
  const error = ctx.errors?.[path];
  return (
    <fieldset className="group list-field" id={`grp-${path}`}>
      <legend>{field.label}</legend>
      {field.help && <p className="field__help">{field.help}</p>}
      {error && <p className="field__error">{error}</p>}
      {list.length === 0 && <p className="muted small">Nothing added yet.</p>}
      <ol className="list-items">
        {list.map((item, i) => {
          const key = item._key || String(i);
          const isOpen = open.has(key) || hasErrorsUnder(ctx.errors, `${path}.${i}`);
          const hidden = item.visible === false;
          return (
            <li key={key} className={`list-item ${isOpen ? "is-open" : ""} ${hidden ? "is-hidden" : ""}`}>
              <div className="list-item__head" {...(fixed ? {} : drag(i))}>
                {!fixed && <Icon name="drag" className="drag-handle" />}
                <button type="button" className="list-item__title" aria-expanded={isOpen} onClick={() => toggle(key)}>
                  {itemTitle(field, item, i)}
                  {hidden && <span className="badge badge--muted">Hidden</span>}
                  {hasErrorsUnder(ctx.errors, `${path}.${i}`) && <span className="badge badge--danger">Needs attention</span>}
                </button>
                <span className="row-actions">
                  {!fixed && (
                    <>
                      <IconButton icon="up" label="Move up" disabled={i === 0} onClick={() => onChange(move(list, i, i - 1))} />
                      <IconButton icon="down" label="Move down" disabled={i === list.length - 1} onClick={() => onChange(move(list, i, i + 1))} />
                      <IconButton icon="trash" label={`Remove ${itemTitle(field, item, i)}`} onClick={() => onChange(list.filter((_, j) => j !== i))} />
                    </>
                  )}
                  <IconButton icon={isOpen ? "up" : "chevronDown"} label={isOpen ? "Collapse" : "Edit"} onClick={() => toggle(key)} />
                </span>
              </div>
              {isOpen && (
                <div className="list-item__body">
                  <FieldSet fields={field.fields} value={item} path={`${path}.${i}`} ctx={ctx} onChange={(nv) => onChange(list.map((x, j) => (j === i ? nv : x)))} />
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {!fixed && (
        <Button size="sm" icon="plus" onClick={add} disabled={list.length >= max}>
          Add {field.itemLabel || "item"}
        </Button>
      )}
    </fieldset>
  );
}

function blockSummary(block) {
  const text = block.text || block.label || block.caption || block.html || block.left || "";
  return String(text)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 70);
}

/** Page builder: an ordered list of content blocks (heading, text, image, gallery…). */
function BlocksField({ field, value, onChange, path, ctx }) {
  const { blocks: types = {} } = useSchemas();
  const list = Array.isArray(value) ? value : [];
  const [open, setOpen] = useState(() => new Set());
  const [adding, setAdding] = useState(null); // index to insert at
  const drag = useReorder(list, onChange);
  const insert = (type, at) => {
    const b = { _key: newKey(), type };
    const next = [...list];
    next.splice(at, 0, b);
    onChange(next);
    setOpen((s) => new Set(s).add(b._key));
    setAdding(null);
  };
  const toggle = (k) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  const Picker = ({ at }) => (
    <div className="block-picker" role="menu">
      {Object.entries(types).map(([k, t]) => (
        <button key={k} type="button" role="menuitem" className="block-picker__item" onClick={() => insert(k, at)}>
          {t.label}
        </button>
      ))}
      <button type="button" className="link-btn" onClick={() => setAdding(null)}>
        Cancel
      </button>
    </div>
  );
  return (
    <fieldset className="group blocks-field" id={`grp-${path}`}>
      <legend>{field.label}</legend>
      {field.help && <p className="field__help">{field.help}</p>}
      {list.length === 0 && <p className="muted small">This page has no content blocks yet. Add a heading, text, images or a button.</p>}
      <ol className="list-items">
        {list.map((block, i) => {
          const def = types[block.type];
          const key = block._key || String(i);
          const isOpen = open.has(key) || hasErrorsUnder(ctx.errors, `${path}.${i}`);
          return (
            <li key={key} className={`list-item block-item ${isOpen ? "is-open" : ""}`}>
              <div className="list-item__head" {...drag(i)}>
                <Icon name="drag" className="drag-handle" />
                <button type="button" className="list-item__title" aria-expanded={isOpen} onClick={() => toggle(key)}>
                  <span className="block-type">{def?.label || block.type}</span>
                  <span className="muted">{blockSummary(block)}</span>
                  {hasErrorsUnder(ctx.errors, `${path}.${i}`) && <span className="badge badge--danger">Needs attention</span>}
                </button>
                <span className="row-actions">
                  <IconButton icon="up" label="Move up" disabled={i === 0} onClick={() => onChange(move(list, i, i - 1))} />
                  <IconButton icon="down" label="Move down" disabled={i === list.length - 1} onClick={() => onChange(move(list, i, i + 1))} />
                  <IconButton icon="copy" label="Duplicate block" onClick={() => onChange([...list.slice(0, i + 1), { ...JSON.parse(JSON.stringify(block)), _key: newKey() }, ...list.slice(i + 1)])} />
                  <IconButton icon="trash" label="Remove block" onClick={() => onChange(list.filter((_, j) => j !== i))} />
                </span>
              </div>
              {isOpen && def && (
                <div className="list-item__body">
                  <FieldSet fields={def.fields} value={block} path={`${path}.${i}`} ctx={ctx} onChange={(nv) => onChange(list.map((x, j) => (j === i ? { ...nv, type: block.type, _key: block._key } : x)))} />
                  <button type="button" className="link-btn small" onClick={() => setAdding(i + 1)}>
                    + Insert a block below
                  </button>
                  {adding === i + 1 && <Picker at={i + 1} />}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {adding === list.length || adding === "end" ? (
        <Picker at={list.length} />
      ) : (
        <Button size="sm" icon="plus" onClick={() => setAdding("end")}>
          Add a block
        </Button>
      )}
    </fieldset>
  );
}

/** Flattens server errors for a summary list at the top of the editor. */
export function useErrorList(errorsArray) {
  return useMemo(() => (errorsArray || []).map((e) => ({ ...e, id: idFor(e.path || "") })), [errorsArray]);
}

export { idFor };
