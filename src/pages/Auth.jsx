import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Button, ErrorBox, Field, Notice } from "../components/ui.jsx";
import { post } from "../lib/api.js";
import { useAuth } from "../lib/auth.jsx";

function AuthShell({ title, children, sub }) {
  return (
    <div className="auth">
      <div className="auth__card">
        <div className="auth__brand">
          <img src={`${import.meta.env.BASE_URL}icons/icon.svg`} alt="" width="52" height="52" />
          <p>
            Swastam <em>Studio</em>
          </p>
        </div>
        <h1>{title}</h1>
        {sub && <p className="muted">{sub}</p>}
        {children}
      </div>
      <p className="auth__foot">Swastam Interiors · Kochi</p>
    </div>
  );
}

export function Login() {
  const { signIn, error: sessionError } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      await signIn(email.trim(), password);
    } catch (err) {
      setErrors(err.fieldErrors || {});
      setError(err.message);
      setPassword("");
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthShell title="Sign in" sub="Manage your website and enquiries.">
      {sessionError && !error && <Notice kind="info">{sessionError}</Notice>}
      <ErrorBox>{error}</ErrorBox>
      <form onSubmit={submit} noValidate>
        <Field id="li-email" label="Email" error={errors.email}>
          <input id="li-email" type="email" className="input" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus required />
        </Field>
        <Field id="li-pass" label="Password" error={errors.password}>
          <input id="li-pass" type="password" className="input" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </Field>
        <Button type="submit" variant="primary" busy={busy} className="btn--block">
          Sign in
        </Button>
      </form>
      <p className="auth__links">
        <Link to="/forgot-password">Forgot your password?</Link>
      </p>
    </AuthShell>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await post("/auth/forgot-password", { email });
      setResult({ message: r.message, configured: r.data?.emailConfigured });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthShell title="Reset your password">
      {result ? (
        <Notice kind={result.configured ? "info" : "warn"}>{result.message}</Notice>
      ) : (
        <form onSubmit={submit} noValidate>
          <ErrorBox>{error}</ErrorBox>
          <Field id="fp-email" label="Your email">
            <input id="fp-email" type="email" className="input" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
          </Field>
          <Button type="submit" variant="primary" busy={busy} className="btn--block" disabled={!email}>
            Send reset link
          </Button>
        </form>
      )}
      <p className="auth__links">
        <Link to="/login">Back to sign in</Link>
      </p>
    </AuthShell>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (pw !== pw2) return setError("The two passwords don't match.");
    setBusy(true);
    setError(null);
    try {
      const r = await post("/auth/reset-password", { token: params.get("token") || "", newPassword: pw });
      setDone(r.message);
      setTimeout(() => navigate("/login", { replace: true }), 2500);
    } catch (err) {
      setError(err.fieldErrors?.newPassword || err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthShell title="Choose a new password">
      {done ? (
        <Notice kind="info">{done}</Notice>
      ) : (
        <form onSubmit={submit} noValidate>
          <ErrorBox>{error}</ErrorBox>
          <Field id="rp-1" label="New password" help="At least 10 characters with a letter and a number.">
            <input id="rp-1" type="password" className="input" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
          </Field>
          <Field id="rp-2" label="New password again">
            <input id="rp-2" type="password" className="input" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
          </Field>
          <Button type="submit" variant="primary" busy={busy} className="btn--block" disabled={!pw}>
            Save new password
          </Button>
        </form>
      )}
      <p className="auth__links">
        <Link to="/login">Back to sign in</Link>
      </p>
    </AuthShell>
  );
}

/** Shown when an account has a temporary password: nothing else is reachable until it's changed. */
export function ForcePasswordChange() {
  const { changePassword, signOut, user } = useAuth();
  const [v, setV] = useState({ current: "", next: "", confirm: "" });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (v.next !== v.confirm) return setErrors({ confirm: "The two new passwords don't match." });
    setBusy(true);
    setErrors({});
    try {
      await changePassword(v.current, v.next);
    } catch (err) {
      setErrors({ ...err.fieldErrors, form: Object.keys(err.fieldErrors || {}).length ? null : err.message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthShell title={`Welcome, ${user?.name?.split(" ")[0] || ""}`} sub="Please choose your own password before you continue.">
      <form onSubmit={submit} noValidate>
        <ErrorBox>{errors.form}</ErrorBox>
        <Field id="fc-cur" label="Temporary password" error={errors.currentPassword}>
          <input id="fc-cur" type="password" className="input" autoComplete="current-password" value={v.current} onChange={(e) => setV((x) => ({ ...x, current: e.target.value }))} autoFocus />
        </Field>
        <Field id="fc-new" label="New password" error={errors.newPassword} help="At least 10 characters with a letter and a number.">
          <input id="fc-new" type="password" className="input" autoComplete="new-password" value={v.next} onChange={(e) => setV((x) => ({ ...x, next: e.target.value }))} />
        </Field>
        <Field id="fc-conf" label="New password again" error={errors.confirm}>
          <input id="fc-conf" type="password" className="input" autoComplete="new-password" value={v.confirm} onChange={(e) => setV((x) => ({ ...x, confirm: e.target.value }))} />
        </Field>
        <Button type="submit" variant="primary" busy={busy} className="btn--block">
          Save and continue
        </Button>
      </form>
      <p className="auth__links">
        <button type="button" className="link-btn" onClick={signOut}>
          Sign out
        </button>
      </p>
    </AuthShell>
  );
}
