import { createContext, useContext, useEffect, useState } from "react";
import { get } from "./api.js";
import { useAuth } from "./auth.jsx";

const SchemaContext = createContext({ status: "idle", resources: {}, blocks: {} });

/** Field definitions come from the server, so the editor always matches what the API accepts. */
export function SchemaProvider({ children }) {
  const { user, can } = useAuth();
  const [state, setState] = useState({ status: "idle", resources: {}, blocks: {} });
  const allowed = can("content") || can("settings");
  const ready = Boolean(user && !user.mustChangePassword && allowed);
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    setState((s) => ({ ...s, status: "loading" }));
    get("/schemas")
      .then((d) => alive && setState({ status: "ready", ...d }))
      .catch((err) => alive && setState({ status: "error", error: err.message, resources: {}, blocks: {} }));
    return () => {
      alive = false;
    };
  }, [ready, user?.id]);
  return <SchemaContext.Provider value={state}>{children}</SchemaContext.Provider>;
}

export const useSchemas = () => useContext(SchemaContext);
