import { FormEvent, ReactNode, useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";

const ROLE_LABEL = { admin: "Admin", archivist: "Archiviste", viewer: "Lecteur" } as const;

/** 24px line icons for the menu (same stroke style as the mockup's scan icon). */
const ICONS: Record<string, ReactNode> = {
  // the first ones are the mockup's menu icons, same paths
  dashboard: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  rooms: <path d="M3 7h18M3 7v12h18V7M3 7l2-3h14l2 3M10 11h4" />,
  folders: <path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4" />,
  scan: <path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 12h8" />,
  config: <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4" />,
  admin: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M17 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6" /></>,
  destruction: <path d="M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z" />,
  incident: <path d="M12 4l9 16H3zM12 10v4M12 17v.5" />,
  check: <path d="M9 4h6v3H9zM6 6h12v15H6zM9 12l2 2 4-4" />,
  plan: <><path d="M5 4h5v5H5zM14 15h5v5h-5zM5 15h5v5H5z" /><path d="M7.5 9v6M10 17.5h4M7.5 12h9v3" /></>,
  structure: <><rect x="4" y="3" width="16" height="18" rx="1.5" /><path d="M12 3v18M10 11v2M14 11v2" /></>,
  logout: <><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="M10 17l5-5-5-5M15 12H4" /></>,
  collapse: <path d="M15 6l-6 6 6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  edit: <><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></>,
  trash: <><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /><path d="M10 11v6M14 11v6" /></>,
  floorplan: <><rect x="3" y="4" width="18" height="16" rx="1" /><path d="M3 10h6M13 4v6M9 14h3v6M16 14h5" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
};
export const Icon = ({ name, size = 20 }: { name: keyof typeof ICONS; size?: number }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{ICONS[name]}</svg>
);

/** Two-letter initials of a person or company name ("Cabinet Idrissi" → "CI"). */
export const initialsOf = (name: string | undefined) =>
  (name ?? "?").split(/[\s.'’-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";

/** Account button of the header and its menu (name, e-mail, role, log out). */
function AccountMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);
  if (!user) return null;
  const me = initialsOf(user.fullName);
  return (
    <div className="account" ref={ref}>
      <button type="button" className="account-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="avatar" aria-hidden="true">{me}</span>
        <span className="account-who">
          <span className="name">{user.fullName}</span>
          <span className="role">{ROLE_LABEL[user.role]}</span>
        </span>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={open ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} /></svg>
      </button>
      {open && (
        <div className="account-menu" role="menu">
          <div className="account-card">
            <span className="avatar lg" aria-hidden="true">{me}</span>
            <div style={{ minWidth: 0 }}>
              <div className="name">{user.fullName}</div>
              <div className="mail" title={user.email}>{user.email}</div>
              <span className="role-chip">{ROLE_LABEL[user.role]}</span>
            </div>
          </div>
          <button type="button" role="menuitem" className="account-item danger" onClick={() => { logout(); navigate("/login"); }}>
            <Icon name="logout" size={18} />Se déconnecter
          </button>
        </div>
      )}
    </div>
  );
}

/** App frame: header across the top (company, account), dark menu on the left. The menu collapses to icons; on small screens it is a drawer. */
export function Layout() {
  const { user } = useAuth();
  const writer = user?.role === "admin" || user?.role === "archivist";
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("archives.sidebar") === "collapsed");
  const [open, setOpen] = useState(false); // drawer on small screens
  useEffect(() => setOpen(false), [location.pathname]);
  const toggle = () => { localStorage.setItem("archives.sidebar", collapsed ? "open" : "collapsed"); setCollapsed(!collapsed); };

  const item = (to: string, icon: keyof typeof ICONS, label: string, end = false) => (
    <NavLink to={to} end={end} className={({ isActive }) => "side-link" + (isActive ? " active" : "")} title={collapsed ? label : undefined}>
      <Icon name={icon} /><span className="side-label">{label}</span>
    </NavLink>
  );

  return (
    <div className={"shell" + (collapsed ? " collapsed" : "") + (open ? " open" : "")}>
      <header className="apphead">
        <div className="apphead-brand">
          <NavLink to="/" className="brand" aria-label="Archives, tableau de bord">
            <span className="brand-logo" aria-hidden="true" /><span className="side-label">Archives</span>
          </NavLink>
        </div>
        <button type="button" className="icon-btn drawer-btn" aria-label="Ouvrir le menu" aria-expanded={open} onClick={() => setOpen(true)}><Icon name="menu" /></button>
        <button type="button" className="icon-btn collapse-btn" onClick={toggle} aria-label={collapsed ? "Déplier le menu" : "Replier le menu"} title={collapsed ? "Déplier le menu" : "Replier le menu"}>
          <Icon name="collapse" size={18} />
        </button>
        <div className="company">
          <span className="company-logo" aria-hidden="true">{initialsOf(user?.tenantName)}</span>
          <span className="company-text">
            <span className="company-name" title={user?.tenantName}>{user?.tenantName}</span>
            <span className="company-sub">Archives physiques</span>
          </span>
        </div>
        <AccountMenu />
      </header>
      <div className="scrim" onClick={() => setOpen(false)} aria-hidden="true" />

      <aside className="sidebar">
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
          <div className="side-group">Paramétrage du cabinet</div>
          {user?.role === "admin" && item("/structure", "structure", "Structure de l'archive")}
          {item("/configuration", "config", "Types de dossiers")}
          {item("/plan", "plan", "Plan de classement")}
          {user?.role === "admin" && item("/administration", "admin", "Sociétés et utilisateurs")}
        </nav>
      </aside>

      <main className="content"><Outlet /></main>
    </div>
  );
}

/** Square icon button with a tooltip on hover and keyboard focus. Renders a link when `to` is given.
 *  tone: add = green, edit = orange, danger = red, info = blue. */
export function IconAction({ icon, tip, onClick, to, tone = "info" }: {
  icon: keyof typeof ICONS; tip: string; onClick?: () => void; to?: string; tone?: "add" | "edit" | "danger" | "info";
}) {
  const cls = "icon-action " + tone;
  return to
    ? <Link to={to} className={cls} aria-label={tip} data-tip={tip}><Icon name={icon} size={18} /></Link>
    : <button type="button" className={cls} aria-label={tip} data-tip={tip} onClick={onClick}><Icon name={icon} size={18} /></button>;
}
/** Empty slot the size of an IconAction, so the icons of every row stay in the same columns. */
export const IconSlot = () => <span className="icon-action-slot" aria-hidden="true" />;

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
