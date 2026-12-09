import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, ApiError, post, restoreSession, setAccessToken, setSignedOutHandler } from "./api.js";
import { clearLocalDrafts } from "./drafts.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ status: "loading", user: null, error: null });

  const signedOut = useCallback((error = null) => {
    setAccessToken(null);
    setState({ status: "signed-out", user: null, error });
  }, []);

  useEffect(() => {
    setSignedOutHandler(() => signedOut("Your session has ended. Please sign in again."));
    restoreSession()
      .then((d) => setState({ status: "signed-in", user: d.user, error: null }))
      .catch((err) => {
        // No session (normal) or server unreachable (show it, so nobody thinks they were logged out for nothing).
        const offline = err instanceof ApiError && err.status === 0;
        setState({ status: "signed-out", user: null, error: offline ? err.message : null });
      });
  }, [signedOut]);

  const signIn = useCallback(async (email, password) => {
    const r = await post("/auth/login", { email, password });
    setAccessToken(r.data.accessToken);
    setState({ status: "signed-in", user: r.data.user, error: null });
    return r.data.user;
  }, []);

  const signOut = useCallback(async () => {
    try {
      await post("/auth/logout");
    } catch {
      /* the local session is cleared either way */
    }
    clearLocalDrafts();
    signedOut(null);
  }, [signedOut]);

  const changePassword = useCallback(async (currentPassword, newPassword) => {
    const r = await post("/auth/change-password", { currentPassword, newPassword });
    setAccessToken(r.data.accessToken);
    setState({ status: "signed-in", user: r.data.user, error: null });
    return r.message;
  }, []);

  const refreshUser = useCallback(async () => {
    const r = await api("/auth/me");
    setState((s) => ({ ...s, user: r.data }));
  }, []);

  const value = useMemo(
    () => ({ ...state, signIn, signOut, changePassword, refreshUser, can: (perm) => Boolean(state.user?.permissions?.includes(perm)) }),
    [state, signIn, signOut, changePassword, refreshUser]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
