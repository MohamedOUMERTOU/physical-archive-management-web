import { ReactNode, useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { Alerts, get, SearchResult } from "../api";
import { Icon, IconName } from "./shared/icon";
import { Badge } from "./ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "./ui/dropdown-menu";
import { STYLES, StyleId, useStyle } from "../style";

// The shared components live in ./shared (built on shadcn/ui, in ./ui). Pages import them from here.
export { Icon } from "./shared/icon";
export { IconAction, IconActionBlocked, IconSlot } from "./shared/icon-action";
export { Field, Switch } from "./shared/form";
export { FormModal, Modal, ModalFooter } from "./shared/modal";
export { PageHeader } from "./shared/page-header";
export { EmptyState, ErrorBox, Loading, LoadingRows, SuccessBox } from "./shared/states";

const ROLE_LABEL = { admin: "Admin", archivist: "Archiviste", viewer: "Lecteur" } as const;

/** Two-letter initials of a person or company name ("Cabinet Idrissi" → "CI"). */
export const initialsOf = (name: string | undefined) =>
  (name ?? "?").split(/[\s.'’-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";

/** Account button of the header and its menu (name, e-mail, role, log out). */
function AccountMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [style, setStyle] = useStyle(user?.id);
  if (!user) return null;
  const me = initialsOf(user.fullName);
  return (
    <div className="account">
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button type="button" className="account-btn group">
            <span className="avatar" aria-hidden="true">{me}</span>
            <span className="account-who">
              <span className="name">{user.fullName}</span>
              <span className="role">{ROLE_LABEL[user.role]}</span>
            </span>
            <svg className="group-data-[state=open]:rotate-180" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={8} className="w-[280px] rounded-xl p-0 shadow-xl">
          <DropdownMenuLabel className="flex items-center gap-3 border-b bg-muted p-4 font-normal">
            <span className="avatar lg" aria-hidden="true">{me}</span>
            <div className="min-w-0">
              <div className="text-base font-semibold">{user.fullName}</div>
              <div className="truncate text-xs text-muted-foreground" title={user.email}>{user.email}</div>
              <span className="role-chip">{ROLE_LABEL[user.role]}</span>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuLabel className="px-4 pt-3 pb-1 text-[13px] font-normal text-muted-foreground">Style de l'écran</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={style} onValueChange={(v) => setStyle(v as StyleId)} className="px-1.5 pb-1.5">
            {STYLES.map((s) => (
              // The menu stays open, to see the change and be able to go back.
              <DropdownMenuRadioItem key={s.id} value={s.id} className="min-h-10 cursor-pointer" onSelect={(e) => e.preventDefault()}>{s.label}</DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator className="my-0" />
          <DropdownMenuItem variant="destructive" className="cursor-pointer gap-2.5 rounded-none px-4 py-3" onSelect={() => { logout(); navigate("/login"); }}>
            <Icon name="logout" size={18} />Se déconnecter
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

/** App frame: menu on the left with the cabinet's name, slim header (search, alerts, account). The menu collapses to icons; on small screens it is a drawer. */
export function Layout() {
  const { user } = useAuth();
  const writer = user?.role === "admin" || user?.role === "archivist";
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("archives.sidebar") === "collapsed");
  const [open, setOpen] = useState(false); // drawer on small screens
  useEffect(() => setOpen(false), [location.pathname]);
  const toggle = () => { localStorage.setItem("archives.sidebar", collapsed ? "open" : "collapsed"); setCollapsed(!collapsed); };

  const item = (to: string, icon: IconName, label: string, end = false) => (
    <NavLink to={to} end={end} className={({ isActive }) => "side-link" + (isActive ? " active" : "")} title={collapsed ? label : undefined}>
      <Icon name={icon} /><span className="side-label">{label}</span>
    </NavLink>
  );

  return (
    <div className={"shell" + (collapsed ? " collapsed" : "") + (open ? " open" : "")}>
      <header className="apphead">
        <button type="button" className="icon-btn drawer-btn" aria-label="Ouvrir le menu" aria-expanded={open} onClick={() => setOpen(true)}><Icon name="menu" /></button>
        <button type="button" className="icon-btn collapse-btn" onClick={toggle} aria-label={collapsed ? "Déplier le menu" : "Replier le menu"} title={collapsed ? "Déplier le menu" : "Replier le menu"}>
          <Icon name="collapse" size={18} />
        </button>
        <div className="company">
          <span className="brand-logo" aria-hidden="true"><Icon name="folders" size={18} /></span>
          <span className="company-name" title={user?.tenantName}>{user?.tenantName}</span>
        </div>
        <GlobalSearch />
        <AlertsBell />
        <AccountMenu />
      </header>
      <div className="scrim" onClick={() => setOpen(false)} aria-hidden="true" />

      <aside className="sidebar">
        <div className="side-brand">
          <NavLink to="/" className="brand" aria-label={`${user?.tenantName ?? "Archives"}, tableau de bord`}>
            <span className="brand-logo" aria-hidden="true"><Icon name="folders" size={18} /></span>
            <span className="brand-text side-label"><b title={user?.tenantName}>{user?.tenantName}</b><span>Archives physiques</span></span>
          </NavLink>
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

/** Small coloured label. The colours come from the data (company, status); for fixed meanings use Badge's variants. */
export function Chip({ bg, fg, children }: { bg: string; fg: string; children: ReactNode }) {
  return <Badge style={{ background: bg, color: fg }}>{children}</Badge>;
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
