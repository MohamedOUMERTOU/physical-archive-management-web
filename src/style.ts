import { useCallback, useLayoutEffect, useSyncExternalStore } from "react";

/**
 * Look of the screen, chosen by each person in the account menu: A (white and blue) or C (dark menu).
 * Kept in this browser only, per user, so two people sharing a computer each keep theirs.
 * The colours, corners and fonts of each style are the variables at the top of styles.css. Paper never changes.
 */
export const STYLES = [{ id: "a", label: "Clair" }, { id: "c", label: "Menu sombre" }] as const;
export type StyleId = (typeof STYLES)[number]["id"];

const LAST = "archives.style"; // last one shown: index.html applies it before the first paint, and for the login page
const listeners = new Set<() => void>();

const read = (key: string): StyleId => { try { return localStorage.getItem(key) === "c" ? "c" : "a"; } catch { return "a"; } };
const save = (key: string, id: StyleId) => { try { localStorage.setItem(key, id); } catch { /* storage blocked: the default style stays */ } };

const subscribe = (f: () => void) => {
  listeners.add(f); window.addEventListener("storage", f); // "storage": changed in another tab
  return () => { listeners.delete(f); window.removeEventListener("storage", f); };
};

/** The signed-in user's style and how to change it. Also puts it on the page. */
export function useStyle(userId: string | undefined): [StyleId, (id: StyleId) => void] {
  const key = userId ? `${LAST}.${userId}` : LAST;
  const style = useSyncExternalStore(subscribe, () => read(key));
  useLayoutEffect(() => {
    if (userId) { document.documentElement.dataset.style = style; save(LAST, style); }
  }, [userId, style]);
  const change = useCallback((id: StyleId) => { save(key, id); listeners.forEach((f) => f()); }, [key]);
  return [style, change];
}
