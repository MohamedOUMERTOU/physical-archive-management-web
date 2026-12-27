import { useEffect, useState } from "react";

/**
 * Toasts: short messages at the top centre, under the header, that close by themselves (save, change, delete).
 * toast("…") can be called from anywhere; <Toaster /> is mounted once at the root.
 */
export type ToastKind = "success" | "delete" | "info";
type Item = { id: number; text: string; kind: ToastKind };

let items: Item[] = [];
let nextId = 1;
const listeners = new Set<(list: Item[]) => void>();
const emit = () => listeners.forEach((l) => l(items));

export function dismiss(id: number) { items = items.filter((t) => t.id !== id); emit(); }

/** Shows a toast. The kind is guessed from the words when not given: "supprim…" → delete. */
export function toast(text: string, kind?: ToastKind) {
  const k = kind ?? (/supprim|retir|annul/i.test(text) ? "delete" : "success");
  const id = nextId++;
  items = [...items.slice(-3), { id, text, kind: k }];
  emit();
  window.setTimeout(() => dismiss(id), 4500);
}

/** Drop-in for a page's old `setNotice`: a message becomes a toast, null does nothing. */
export const notify = (text: string | null) => { if (text) toast(text); };

const ICON: Record<ToastKind, string> = {
  success: "M5 13l4 4L19 7",
  delete: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  info: "M12 8h.01M11 12h1v5h1",
};

export function Toaster() {
  const [list, setList] = useState<Item[]>(items);
  useEffect(() => { listeners.add(setList); return () => { listeners.delete(setList); }; }, []);
  return (
    <div className="toasts" aria-live="polite" aria-atomic="false">
      {list.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`} role="status">
          <span className="toast-icon" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={ICON[t.kind]} /></svg>
          </span>
          <span className="toast-text">{t.text}</span>
          <button type="button" className="toast-close" aria-label="Fermer le message" onClick={() => dismiss(t.id)}>✕</button>
        </div>
      ))}
    </div>
  );
}
