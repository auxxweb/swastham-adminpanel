import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import Icon from "./Icon.jsx";

export function Button({ variant = "default", size, icon, busy, children, className = "", ...rest }) {
  return (
    <button type="button" className={`btn btn--${variant} ${size ? `btn--${size}` : ""} ${className}`} disabled={busy || rest.disabled} aria-busy={busy || undefined} {...rest}>
      {busy ? <span className="spinner spinner--sm" /> : icon ? <Icon name={icon} size={16} /> : null}
      {children && <span>{children}</span>}
    </button>
  );
}

export function IconButton({ icon, label, className = "", ...rest }) {
  return (
    <button type="button" className={`icon-btn ${className}`} aria-label={label} title={label} {...rest}>
      <Icon name={icon} size={17} />
    </button>
  );
}

export const Spinner = ({ label = "Loading…" }) => (
  <div className="loading" role="status">
    <span className="spinner" />
    <span>{label}</span>
  </div>
);

export function ErrorBox({ children, onRetry }) {
  if (!children) return null;
  return (
    <div className="alert alert--error" role="alert">
      <Icon name="alert" />
      <div>{children}</div>
      {onRetry && (
        <Button size="sm" onClick={onRetry} icon="refresh">
          Try again
        </Button>
      )}
    </div>
  );
}

export function Notice({ kind = "info", icon = "alert", children }) {
  return (
    <div className={`alert alert--${kind}`}>
      <Icon name={icon} />
      <div>{children}</div>
    </div>
  );
}

export function Empty({ icon = "folder", title, children, action }) {
  return (
    <div className="empty">
      <Icon name={icon} size={30} />
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

const STATUS = {
  published: ["Published", "ok"],
  draft: ["Draft", "muted"],
  unpublished: ["Not on website", "warn"],
};
export function StatusBadge({ status, changes }) {
  const [label, tone] = STATUS[status] || [status, "muted"];
  return (
    <span className="badges">
      <span className={`badge badge--${tone}`}>{label}</span>
      {changes && status === "published" && <span className="badge badge--accent">Unpublished changes</span>}
    </span>
  );
}

export const Badge = ({ tone = "muted", color, children }) => (
  <span className={`badge badge--${tone}`} style={color ? { "--badge": color } : undefined}>
    {children}
  </span>
);

export function Pager({ meta, onPage }) {
  if (!meta || meta.pages <= 1) return null;
  return (
    <nav className="pager" aria-label="Pages">
      <Button size="sm" icon="chevronLeft" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}>
        Previous
      </Button>
      <span>
        Page {meta.page} of {meta.pages} · {meta.total} total
      </span>
      <Button size="sm" disabled={meta.page >= meta.pages} onClick={() => onPage(meta.page + 1)}>
        Next
      </Button>
    </nav>
  );
}

export function Modal({ title, onClose, children, footer, wide, className = "" }) {
  const ref = useRef(null);
  useEffect(() => {
    const prev = document.activeElement;
    ref.current?.focus();
    const onKey = (e) => e.key === "Escape" && onClose?.();
    document.addEventListener("keydown", onKey);
    document.body.classList.add("has-modal");
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.classList.remove("has-modal");
      prev?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`modal ${wide ? "modal--wide" : ""} ${className}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <header className="modal__head">
          <h2>{title}</h2>
          {onClose && <IconButton icon="x" label="Close" onClick={onClose} />}
        </header>
        <div className="modal__body">{children}</div>
        {footer && <footer className="modal__foot">{footer}</footer>}
      </div>
    </div>
  );
}

/** Field wrapper: label, help text and the error message (linked for screen readers). */
export function Field({ id, label, help, error, required, children, className = "" }) {
  return (
    <div className={`field ${error ? "field--error" : ""} ${className}`} id={id ? `wrap-${id}` : undefined}>
      {label && (
        <label className="field__label" htmlFor={id}>
          {label}
          {required && <span className="req" title="Required to publish"> *</span>}
        </label>
      )}
      {children}
      {help && !error && <p className="field__help">{help}</p>}
      {error && (
        <p className="field__error" id={id ? `${id}-error` : undefined}>
          {error}
        </p>
      )}
    </div>
  );
}

// ── Confirm dialog (promise based) ──────────────────────────────────────────
const ConfirmContext = createContext(null);
export function ConfirmProvider({ children }) {
  const [req, setReq] = useState(null);
  const confirm = useCallback((opts) => new Promise((resolve) => setReq({ ...opts, resolve })), []);
  const close = (v) => {
    req?.resolve(v);
    setReq(null);
  };
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {req && (
        <Modal
          title={req.title || "Are you sure?"}
          onClose={() => close(false)}
          footer={
            <>
              <Button onClick={() => close(false)}>Cancel</Button>
              <Button variant={req.danger ? "danger" : "primary"} onClick={() => close(true)}>
                {req.confirm || "Continue"}
              </Button>
            </>
          }
        >
          <p className="confirm-text">{req.message}</p>
        </Modal>
      )}
    </ConfirmContext.Provider>
  );
}
export const useConfirm = () => useContext(ConfirmContext);

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <button key={t.value} type="button" role="tab" aria-selected={value === t.value} className={`tab ${value === t.value ? "is-active" : ""}`} onClick={() => onChange(t.value)}>
          {t.label}
          {t.count != null && <span className="tab__count">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function PageHeader({ title, description, actions, back }) {
  return (
    <header className="page-head">
      <div>
        {back}
        <h1>{title}</h1>
        {description && <p className="page-head__desc">{description}</p>}
      </div>
      {actions && <div className="page-head__actions">{actions}</div>}
    </header>
  );
}
