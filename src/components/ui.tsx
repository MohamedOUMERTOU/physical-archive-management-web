import { FormEvent, ReactNode, useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";

const ROLE_LABEL = { admin: "Admin", archivist: "Archiviste", viewer: "Lecteur" } as const;

/** 24px line icons for the menu (same stroke style as the mockup's scan icon). */
const ICONS: Record<string, ReactNode> = {
  dashboard: <><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>,
  rooms: <><path d="M3 21V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v16" /><path d="M3 9h18M3 15h18M9 9v6M15 15v6M15 3v6" /></>,
  folders: <><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></>,
  scan: <path d="M4 7V4h3M17 4h3v3M20 17v3h-3M7 20H4v-3M7 12h10" />,
  config: <><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></>,
  admin: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M17 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6" /></>,
  destruction: <><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /><path d="M10 11v6M14 11v6" /></>,
  incident: <><path d="M12 3l9.5 17H2.5z" /><path d="M12 10v4M12 17.5v.01" /></>,
  check: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8l1.5 1.5L12 7M8 14l1.5 1.5L12 13M14.5 8.5h2M14.5 14.5h2" /></>,
  plan: <><path d="M5 4h5v5H5zM14 15h5v5h-5zM5 15h5v5H5z" /><path d="M7.5 9v6M10 17.5h4M7.5 12h9v3" /></>,
  logout: <><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="M10 17l5-5-5-5M15 12H4" /></>,
  collapse: <path d="M15 6l-6 6 6 6" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
};
export const Icon = ({ name, size = 20 }: { name: keyof typeof ICONS; size?: number }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{ICONS[name]}</svg>
);

/** Sidebar menu of the desktop screens. Collapses to icons; on small screens it is a drawer. */
export function Layout() {
  const { user, logout } = useAuth();
  const writer = user?.role === "admin" || user?.role === "archivist";
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("archives.sidebar") === "collapsed");
  const [open, setOpen] = useState(false); // drawer on small screens
  useEffect(() => setOpen(false), [location.pathname]);
  const toggle = () => { localStorage.setItem("archives.sidebar", collapsed ? "open" : "collapsed"); setCollapsed(!collapsed); };

  const initials = (user?.fullName ?? "?").split(/[\s.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
  const item = (to: string, icon: keyof typeof ICONS, label: string, end = false) => (
    <NavLink to={to} end={end} className={({ isActive }) => "side-link" + (isActive ? " active" : "")} title={collapsed ? label : undefined}>
      <Icon name={icon} /><span className="side-label">{label}</span>
    </NavLink>
  );

  return (
    <div className={"shell" + (collapsed ? " collapsed" : "") + (open ? " open" : "")}>
      <header className="topbar">
        <button type="button" className="icon-btn" aria-label="Ouvrir le menu" aria-expanded={open} onClick={() => setOpen(true)}><Icon name="menu" /></button>
        <NavLink to="/" className="brand">Archives<span>.</span></NavLink>
      </header>
      <div className="scrim" onClick={() => setOpen(false)} aria-hidden="true" />

      <aside className="sidebar">
        <div className="side-head">
          <NavLink to="/" className="brand">{collapsed ? <>A<span>.</span></> : <>Archives<span>.</span></>}</NavLink>
          <button type="button" className="icon-btn collapse-btn" onClick={toggle} aria-label={collapsed ? "Déplier le menu" : "Replier le menu"} title={collapsed ? "Déplier" : "Replier"}>
            <Icon name="collapse" size={18} />
          </button>
        </div>

        <nav aria-label="Navigation principale" className="side-nav">
          <div className="side-group">Archives</div>
          {item("/", "dashboard", "Tableau de bord", true)}
          {item("/salles", "rooms", "Salles")}
          {item("/dossiers", "folders", "Dossiers")}
          <NavLink to="/scan" className="side-link" title={collapsed ? "Scanner une boîte" : undefined}><Icon name="scan" /><span className="side-label">Scanner une boîte</span></NavLink>
          {writer && <>
            <div className="side-group">Suivi</div>
            {item("/incidents", "incident", "Incidents")}
            {item("/recolement", "check", "Récolement")}
          </>}
          {item("/destruction", "destruction", "Destruction")}
          <div className="side-group">Paramètres</div>
          {item("/configuration", "config", "Types de dossiers")}
          {item("/plan", "plan", "Plan de classement")}
          {user?.role === "admin" && item("/administration", "admin", "Administration")}
        </nav>

        <div className="side-foot">
          <span className="avatar" aria-hidden="true">{initials}</span>
          <div className="side-label side-user">
            <div className="name">{user?.fullName}</div>
            <div className="role">{user ? ROLE_LABEL[user.role] : ""}</div>
          </div>
          <button type="button" className="icon-btn" aria-label="Déconnexion" title="Déconnexion" onClick={() => { logout(); navigate("/login"); }}>
            <Icon name="logout" size={18} />
          </button>
        </div>
      </aside>

      <main className="content"><Outlet /></main>
    </div>
  );
}

export function Chip({ bg, fg, children }: { bg: string; fg: string; children: ReactNode }) {
  return <span className="chip" style={{ background: bg, color: fg }}>{children}</span>;
}

export function ErrorBox({ error }: { error: string | null | undefined }) {
  return error ? <div className="error" role="alert">{error}</div> : null;
}

export function Loading() {
  return <div className="empty">Chargement…</div>;
}

/** Dialog with a form: calls onSubmit, shows the API's refusal message if it fails, closes on success. */
export function FormModal({ title, intro, submitLabel, onClose, onSubmit, children, danger }: {
  title: string; intro?: ReactNode; submitLabel: string; danger?: boolean;
  onClose: () => void; onSubmit: () => Promise<void>; children?: ReactNode;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try { await onSubmit(); onClose(); } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal" role="dialog" aria-modal="true" aria-label={title} onSubmit={submit}>
        <h2>{title}</h2>
        {intro && <p className="muted s13" style={{ margin: "0 0 16px", lineHeight: 1.5 }}>{intro}</p>}
        <div className="stack" style={{ gap: 14 }}>{children}</div>
        {error && <div style={{ marginTop: 14 }}><ErrorBox error={error} /></div>}
        <div className="foot">
          <button type="button" className="btn" onClick={onClose}>Annuler</button>
          <button type="submit" className={"btn " + (danger ? "blue" : "primary")} disabled={busy}>{busy ? "…" : submitLabel}</button>
        </div>
      </form>
    </div>
  );
}

export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return <label className={"field " + (className ?? "")}><span className="s13 muted">{label}</span>{children}</label>;
}

/** Inline on/off switch, as in the mockup's "Obligatoire / Facultative" toggles. */
export function Switch({ on, onToggle, label, onText, offText }: { on: boolean; onToggle: () => void; label: string; onText: string; offText: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className="switch" onClick={onToggle}>
      <span className="track"><span className="knob" /></span>{on ? onText : offText}
    </button>
  );
}
