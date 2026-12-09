/**
 * Unsaved edits kept on this device (survive a refresh, a lost connection or a
 * closed tab). Only website content is stored here — never leads or account data —
 * and everything is removed on sign-out.
 */
const PREFIX = "swastam-studio:draft:";

export function saveLocalDraft(resource, id, data, baseRevision) {
  try {
    localStorage.setItem(PREFIX + `${resource}:${id}`, JSON.stringify({ data, baseRevision, savedAt: Date.now() }));
  } catch {
    /* storage full or blocked: editing still works */
  }
}

export function readLocalDraft(resource, id) {
  try {
    const v = JSON.parse(localStorage.getItem(PREFIX + `${resource}:${id}`) || "null");
    return v && v.data ? v : null;
  } catch {
    return null;
  }
}

export function clearLocalDraft(resource, id) {
  try {
    localStorage.removeItem(PREFIX + `${resource}:${id}`);
  } catch {
    /* ignore */
  }
}

export function clearLocalDrafts() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIX))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}
