import { FormEvent, ReactNode, useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { Alerts, get, SearchResult } from "../api";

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
  search: <><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></>,
  bell: <><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></>,
  printer: <><path d="M7 9V3h10v6" /><rect x="3" y="9" width="18" height="8" rx="1.5" /><path d="M7 14h10v7H7z" /></>,
  upload: <><path d="M12 15V4M7.5 8.5L12 4l4.5 4.5" /><path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" /></>,
  download: <><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5" /><path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" /></>,
  box: <><path d="M3 8l9-4 9 4v9l-9 4-9-4z" /><path d="M3 8l9 4 9-4M12 12v9" /></>,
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
        <GlobalSearch />
        <AlertsBell />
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
export function IconAction({ icon, tip, onClick, to, tone = "info", newTab = false }: {
  icon: keyof typeof ICONS; tip: string; onClick?: () => void; to?: string; tone?: "add" | "edit" | "danger" | "info"; newTab?: boolean;
}) {
  const cls = "icon-action " + tone;
  return to
    ? <Link to={to} className={cls} aria-label={tip} data-tip={tip} target={newTab ? "_blank" : undefined}><Icon name={icon} size={18} /></Link>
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

/**
 * Search box in the header: a cote, a name, a series or a QR code (a USB scanner types it and presses Enter).
 * Places and folders come back together; an exact cote or QR comes first, so Enter jumps straight to it.
 */
function GlobalSearch() {
  const navigate = useNavigate();
  const location = useLocation();
  const [q, setQ] = useState("");
  const [res, setRes] = useState<SearchResult | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => { setOpen(false); setQ(""); setRes(null); }, [location.pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /input|textarea|select/i.test((e.target as HTMLElement)?.tagName ?? "");
      if ((e.key === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !typing)) { e.preventDefault(); input.current?.focus(); }
    };
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("keydown", onKey); window.addEventListener("mousedown", onDown);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("mousedown", onDown); };
  }, []);
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setRes(null); return; }
    let live = true;
    const t = setTimeout(() => {
      get<SearchResult>(`/search?q=${encodeURIComponent(term)}`).then((r) => { if (live) { setRes(r); setActive(0); setOpen(true); } }).catch(() => {});
    }, 220);
    return () => { live = false; clearTimeout(t); };
  }, [q]);

  type Hit = { key: string; to: string; title: string; sub: string; kind: "place" | "folder" | "all" };
  const hits: Hit[] = [
    ...(res?.places ?? []).map((p): Hit => ({
      key: "p" + p.id, kind: "place", title: p.cote, sub: [p.level, p.label].filter(Boolean).join(" · "),
      to: p.holdsFolders && p.qrCode ? `/scan/${encodeURIComponent(p.qrCode)}` : "/salles",
    })),
    ...(res?.folders ?? []).map((f): Hit => ({ key: "f" + f.id, kind: "folder", title: f.cote, sub: f.title ?? f.series ?? "", to: `/dossiers/${f.id}` })),
  ];
  if (q.trim().length >= 2) hits.push({ key: "all", kind: "all", title: `Tous les dossiers pour « ${q.trim()} »`, sub: "", to: `/dossiers?q=${encodeURIComponent(q.trim())}` });
  const go = (h: Hit | undefined) => { if (h) { setOpen(false); navigate(h.to); input.current?.blur(); } };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, hits.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Escape") { setOpen(false); input.current?.blur(); }
    else if (e.key === "Enter") {
      e.preventDefault();
      if (res && res.query === q.trim()) go(hits[active]);
      else if (q.trim().length >= 2) {
        // Enter before the answer came back (a scanner is that fast): search now, then jump to the first hit.
        get<SearchResult>(`/search?q=${encodeURIComponent(q.trim())}`).then((r) => {
          const p = r.places[0], f = r.folders[0];
          if (p && (p.qrCode?.toLowerCase() === q.trim().toLowerCase() || p.cote.toLowerCase() === q.trim().toLowerCase()))
            navigate(p.holdsFolders && p.qrCode ? `/scan/${encodeURIComponent(p.qrCode)}` : "/salles");
          else if (f) navigate(`/dossiers/${f.id}`);
          else navigate(`/dossiers?q=${encodeURIComponent(q.trim())}`);
        }).catch(() => {});
      }
    }
  };

  let index = -1;
  const row = (h: Hit) => {
    index++;
    const i = index;
    return (
      <li key={h.key} role="option" aria-selected={i === active} className={"gs-hit" + (i === active ? " active" : "") + (h.kind === "all" ? " all" : "")}
        onMouseEnter={() => setActive(i)} onMouseDown={(e) => { e.preventDefault(); go(h); }}>
        <span className="gs-ico" aria-hidden="true"><Icon name={h.kind === "place" ? "box" : h.kind === "folder" ? "folders" : "search"} size={16} /></span>
        <span className="gs-text"><span className={"gs-title" + (h.kind === "all" ? "" : " mono")}>{h.title}</span>{h.sub && <span className="gs-sub">{h.sub}</span>}</span>
      </li>
    );
  };
  const places = hits.filter((h) => h.kind === "place"), folders = hits.filter((h) => h.kind === "folder"), all = hits.filter((h) => h.kind === "all");

  return (
    <div className="gsearch" ref={box}>
      <span className="gs-icon" aria-hidden="true"><Icon name="search" size={17} /></span>
      <input ref={input} type="search" className="gs-input" placeholder="Rechercher une cote, un nom, un code QR…" value={q}
        onChange={(e) => setQ(e.target.value)} onFocus={() => res && setOpen(true)} onKeyDown={onKeyDown}
        role="combobox" aria-expanded={open} aria-controls="gs-list" aria-label="Recherche globale" autoComplete="off" />
      <kbd className="gs-kbd" aria-hidden="true">Ctrl K</kbd>
      {open && res && (
        <ul id="gs-list" className="gs-pop" role="listbox">
          {places.length > 0 && <li className="gs-group" role="presentation">Emplacements</li>}
          {places.map(row)}
          {folders.length > 0 && <li className="gs-group" role="presentation">Dossiers</li>}
          {folders.map(row)}
          {!places.length && !folders.length && <li className="gs-empty" role="presentation">Aucun résultat pour « {res.query} »</li>}
          {all.map(row)}
        </ul>
      )}
    </div>
  );
}

const BATCH_STEP: Record<string, string> = {
  proposed: "attend la validation du responsable",
  approved_internal: "attend l'accord de la société",
  approved_client: "prêt à être exécuté",
};
const REQUEST_KIND: Record<string, string> = {
  copy: "Copie", original: "Original", loan: "Prêt", destruction: "Destruction", transfer: "Transfert", restitution: "Restitution",
};
const daysFrom = (d: string) => Math.round((new Date(d).getTime() - Date.now()) / 86_400_000);

/** Header bell: what needs attention now (loans late or due soon, folders to destroy, requests and batches waiting). */
function AlertsBell() {
  const location = useLocation();
  const [data, setData] = useState<Alerts | null>(null);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const load = () => get<Alerts>("/alerts").then(setData).catch(() => {});
  // Fresh on every page change and every 2 minutes.
  useEffect(() => { load(); setOpen(false); }, [location.pathname]);
  useEffect(() => { const t = setInterval(load, 120_000); return () => clearInterval(t); }, []);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown); document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);
  const total = data?.total ?? 0;
  const urgent = (data?.overdueLoans.length ?? 0) > 0;
  type Row = { key: string; to: string; tone: "danger" | "warn" | "info"; title: string; sub: string };
  const groups: { title: string; rows: Row[] }[] = data ? [
    { title: "Prêts en retard", rows: data.overdueLoans.map((l) => ({
      key: l.requestId, to: `/dossiers/${l.documentId}`, tone: "danger" as const, title: l.cote,
      sub: `Retour attendu le ${new Date(l.dueAt).toLocaleDateString("fr-FR")} (${-daysFrom(l.dueAt)} j de retard)${l.requestedByName ? " · " + l.requestedByName : ""}` })) },
    { title: `Retours dans les ${data.dueSoonDays} jours`, rows: data.dueSoonLoans.map((l) => ({
      key: l.requestId, to: `/dossiers/${l.documentId}`, tone: "warn" as const, title: l.cote,
      sub: `Retour attendu le ${new Date(l.dueAt).toLocaleDateString("fr-FR")}${l.requestedByName ? " · " + l.requestedByName : ""}` })) },
    { title: "Fin de conservation atteinte", rows: data.retention.map((r) => ({
      key: r.organisationId, to: "/destruction", tone: "warn" as const, title: `${r.organisationName} · ${r.count} dossier${r.count > 1 ? "s" : ""}`,
      sub: `Depuis le ${new Date(r.oldest).toLocaleDateString("fr-FR")} · à proposer à la destruction` })) },
    { title: "Lots de destruction", rows: data.batches.map((b) => ({
      key: b.batchId, to: "/destruction", tone: "info" as const, title: `${b.organisationName} · ${b.count} dossier${b.count > 1 ? "s" : ""}`,
      sub: `Lot du ${new Date(b.proposedAt).toLocaleDateString("fr-FR")} · ${BATCH_STEP[b.status]}` })) },
    { title: "Demandes à valider", rows: data.pendingRequests.map((r) => ({
      key: r.requestId, to: r.documentId ? `/dossiers/${r.documentId}` : "/administration", tone: "info" as const,
      title: `${REQUEST_KIND[r.type] ?? r.type}${r.cote ? " · " + r.cote : ""}`,
      sub: `Demandée le ${new Date(r.requestedAt).toLocaleDateString("fr-FR")}${r.requestedByName ? " par " + r.requestedByName : ""}` })) },
  ].filter((g) => g.rows.length) : [];

  return (
    <div className="bell" ref={ref}>
      <button type="button" className={"bell-btn" + (open ? " open" : "")} aria-haspopup="dialog" aria-expanded={open}
        aria-label={total ? `${total} alerte${total > 1 ? "s" : ""}` : "Aucune alerte"} title="Alertes" onClick={() => setOpen(!open)}>
        <Icon name="bell" size={20} />
        {total > 0 && <span className={"bell-count" + (urgent ? " urgent" : "")}>{total > 99 ? "99+" : total}</span>}
      </button>
      {open && (
        <div className="bell-panel" role="dialog" aria-label="Alertes">
          <div className="bell-head">Alertes{total ? <span className="muted"> · {total}</span> : null}</div>
          {!groups.length && <div className="bell-empty">Rien à signaler pour le moment.</div>}
          {groups.map((g) => (
            <div key={g.title} className="bell-group">
              <div className="bell-title">{g.title}</div>
              {g.rows.slice(0, 6).map((r) => (
                <Link key={r.key} to={r.to} className="bell-row" onClick={() => setOpen(false)}>
                  <span className={"bell-dot " + r.tone} aria-hidden="true" />
                  <span style={{ minWidth: 0 }}><span className="bell-main">{r.title}</span><span className="bell-sub">{r.sub}</span></span>
                </Link>
              ))}
              {g.rows.length > 6 && <div className="bell-more">et {g.rows.length - 6} autre{g.rows.length - 6 > 1 ? "s" : ""}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
