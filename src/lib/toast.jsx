import { createContext, useCallback, useContext, useMemo, useState } from "react";

const ToastContext = createContext(null);
let seq = 0;

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const dismiss = useCallback((id) => setItems((l) => l.filter((t) => t.id !== id)), []);
  const show = useCallback(
    (message, kind = "success", ms) => {
      const id = ++seq;
      setItems((l) => [...l.slice(-3), { id, message, kind }]);
      setTimeout(() => dismiss(id), ms ?? (kind === "error" ? 9000 : 4500));
    },
    [dismiss]
  );
  const api = useMemo(() => ({ success: (m) => show(m, "success"), error: (m) => show(m, "error"), info: (m) => show(m, "info") }), [show]);
  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast toast--${t.kind}`}>
            <span>{t.message}</span>
            <button type="button" className="toast__x" aria-label="Dismiss" onClick={() => dismiss(t.id)}>
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
