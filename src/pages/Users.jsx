import { useState } from "react";
import { Badge, Button, ErrorBox, Field, Modal, PageHeader, Spinner, useConfirm } from "../components/ui.jsx";
import { get, patch, post } from "../lib/api.js";
import { useAuth } from "../lib/auth.jsx";
import { useLoad } from "../lib/hooks.js";
import { useToast } from "../lib/toast.jsx";
import { fmtDateTime, timeAgo } from "../lib/util.js";

export default function Users() {
  const users = useLoad(() => get("/users"), []);
  const roles = useLoad(() => get("/users/roles"), []);
  const { user: me } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(null); // user object or "new"
  const [resetting, setResetting] = useState(null);

  const toggleActive = async (u) => {
    if (u.active && !(await confirm({ title: `Turn off ${u.name}'s access?`, message: "They'll be signed out and won't be able to sign in until you turn access back on.", confirm: "Turn off access", danger: true }))) return;
    try {
      const r = await patch(`/users/${u.id}`, { active: !u.active });
      toast.success(r.message);
      users.reload();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const signOut = async (u) => {
    if (!(await confirm({ title: `Sign ${u.name} out everywhere?`, message: "They'll need to sign in again on every device.", confirm: "Sign out" }))) return;
    try {
      const r = await post(`/users/${u.id}/sign-out`);
      toast.success(r.message);
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div>
      <PageHeader
        title="Users"
        description="People who can sign in to Swastam Studio, and what each of them can do."
        actions={
          <Button variant="primary" icon="plus" onClick={() => setEditing("new")}>
            Add user
          </Button>
        }
      />
      <ErrorBox onRetry={users.reload}>{users.error}</ErrorBox>
      {roles.data && (
        <div className="role-cards">
          {roles.data.map((r) => (
            <div key={r.key} className="role-card">
              <strong>{r.label}</strong>
              <span className="muted small">{r.description}</span>
            </div>
          ))}
        </div>
      )}
      {users.loading && !users.data ? (
        <Spinner />
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Role</th>
              <th>Status</th>
              <th>Last sign-in</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {users.data?.map((u) => (
              <tr key={u.id}>
                <td>
                  <strong>{u.name}</strong>
                  {u.id === me?.id && <span className="muted"> (you)</span>}
                  <div className="muted small">{u.email}</div>
                </td>
                <td>{u.roleLabel}</td>
                <td>
                  {u.active ? <Badge tone="ok">Active</Badge> : <Badge tone="muted">No access</Badge>}
                  {u.mustChangePassword && <Badge tone="accent">Must set password</Badge>}
                </td>
                <td title={fmtDateTime(u.lastLoginAt)}>{u.lastLoginAt ? timeAgo(u.lastLoginAt) : "Never"}</td>
                <td>
                  <div className="row-actions row-actions--wrap">
                    <Button size="sm" onClick={() => setEditing(u)}>
                      Edit
                    </Button>
                    {u.id !== me?.id && (
                      <>
                        <Button size="sm" onClick={() => setResetting(u)}>
                          Set password
                        </Button>
                        <Button size="sm" onClick={() => signOut(u)}>
                          Sign out
                        </Button>
                        <Button size="sm" variant={u.active ? "danger-ghost" : "default"} onClick={() => toggleActive(u)}>
                          {u.active ? "Turn off" : "Turn on"}
                        </Button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {editing && <UserForm user={editing === "new" ? null : editing} roles={roles.data || []} onClose={() => setEditing(null)} onSaved={() => (setEditing(null), users.reload())} />}
      {resetting && <PasswordForm user={resetting} onClose={() => setResetting(null)} />}
    </div>
  );
}

function UserForm({ user, roles, onClose, onSaved }) {
  const toast = useToast();
  const [v, setV] = useState({ name: user?.name || "", email: user?.email || "", role: user?.role || "content", password: "" });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = user ? await patch(`/users/${user.id}`, { name: v.name, email: v.email, role: v.role }) : await post("/users", v);
      toast.success(user ? r.message : `${v.name} added. Share the temporary password privately; they'll choose their own when they first sign in.`);
      onSaved();
    } catch (err) {
      setErrors(err.fieldErrors || {});
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }));
  return (
    <Modal
      title={user ? `Edit ${user.name}` : "Add a user"}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="user-form" busy={busy}>
            {user ? "Save" : "Add user"}
          </Button>
        </>
      }
    >
      <form id="user-form" onSubmit={submit} noValidate>
        <ErrorBox>{error}</ErrorBox>
        <Field id="u-name" label="Name" error={errors.name} required>
          <input id="u-name" className="input" value={v.name} onChange={set("name")} autoComplete="off" />
        </Field>
        <Field id="u-email" label="Email (used to sign in)" error={errors.email} required>
          <input id="u-email" type="email" className="input" value={v.email} onChange={set("email")} autoComplete="off" />
        </Field>
        <Field id="u-role" label="Role" error={errors.role}>
          <select id="u-role" className="input" value={v.role} onChange={set("role")}>
            {roles.map((r) => (
              <option key={r.key} value={r.key}>
                {r.label} — {r.description}
              </option>
            ))}
          </select>
        </Field>
        {!user && (
          <Field id="u-pass" label="Temporary password" help="At least 10 characters with a letter and a number. They must change it when they first sign in." error={errors.password} required>
            <input id="u-pass" type="text" className="input" value={v.password} onChange={set("password")} autoComplete="new-password" />
          </Field>
        )}
      </form>
    </Modal>
  );
}

function PasswordForm({ user, onClose }) {
  const toast = useToast();
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await post(`/users/${user.id}/reset-password`, { password });
      toast.success(r.message);
      onClose();
    } catch (err) {
      setError(err.fieldErrors?.password || err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={`Set a temporary password for ${user.name}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="pw-form" busy={busy}>
            Set password
          </Button>
        </>
      }
    >
      <form id="pw-form" onSubmit={submit}>
        <p className="muted">They'll be signed out everywhere and must choose a new password when they next sign in.</p>
        <Field id="pw-new" label="Temporary password" error={error} help="At least 10 characters with a letter and a number.">
          <input id="pw-new" type="text" className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
        </Field>
      </form>
    </Modal>
  );
}
