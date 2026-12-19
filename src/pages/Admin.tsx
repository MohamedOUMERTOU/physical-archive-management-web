import { FormEvent, ReactNode, useState } from "react";
import { Link } from "react-router-dom";
import { Access, AccessLevel, ArchiveRequest, del, DocType, get, LevelType, Organisation, post, Role, TreeNode, UserRow } from "../api";
import { useAuth } from "../auth";
import { Chip, ErrorBox, FormModal, Loading } from "../components/ui";
import { fmtDate, orgColors, plural, REQUEST_STATUS, useLoad } from "../lib";

const ROLE: Record<Role, string> = { admin: "Admin", archivist: "Archiviste", viewer: "Lecteur" };
const LEVEL: Record<AccessLevel, string> = { read: "Lecture", write: "Écriture", manage: "Gestion" };

/** Everything an admin enters before the archive can be used: companies, users, access, levels, rooms. */
export default function Admin() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useLoad(async () => {
    const [orgs, users, access, levels, tree, types, restitutions] = await Promise.all([
      get<Organisation[]>("/organisations"), get<UserRow[]>("/users"), get<Access[]>("/access"),
      get<LevelType[]>("/level-types"), get<TreeNode[]>("/nodes/tree"), get<DocType[]>("/document-types"),
      get<ArchiveRequest[]>("/requests?type=restitution"),
    ]);
    return { orgs, users, access, levels, tree, types, restitutions };
  });

  if (user?.role !== "admin") return <div className="page"><div className="card empty">Cette page est réservée aux administrateurs.</div></div>;
  if (loading && !data) return <div className="page"><Loading /></div>;
  if (!data) return <div className="page"><ErrorBox error={error} /></div>;

  const { orgs, users, access, levels, tree, types, restitutions } = data;
  const color = orgColors(orgs);
  const rooms = tree.filter((n) => n.kind !== "transit");
  const transit = tree.filter((n) => n.kind === "transit");
  const shelves = rooms.flatMap((r) => r.children);
  const boxes = shelves.flatMap((s) => s.children);
  const rootLevel = levels.find((l) => l.depth === 0);
  const userName = new Map(users.map((u) => [u.id, u.fullName]));

  const steps: { done: boolean; label: string; where: ReactNode }[] = [
    { done: orgs.length > 0, label: "Saisir les sociétés clientes", where: <a href="#societes">Sociétés</a> },
    { done: levels.some((l) => l.canHoldDocuments) && levels.length >= 2, label: "Définir les niveaux (salle, étagère, boîte)", where: <a href="#niveaux">Niveaux</a> },
    { done: rooms.length > 0, label: "Créer une salle", where: <a href="#salles">Salles</a> },
    { done: transit.length > 0, label: "Créer le bureau d'ordre", where: <a href="#salles">Salles</a> },
    { done: shelves.length > 0 && boxes.length > 0, label: "Ajouter étagères et boîtes", where: <Link to="/salles">Plan des salles</Link> },
    { done: types.length > 0, label: "Créer les types de dossiers", where: <Link to="/configuration">Configuration</Link> },
    { done: users.length > 1, label: "Inviter les archivistes et lecteurs", where: <a href="#utilisateurs">Utilisateurs</a> },
  ];
  const left = steps.filter((s) => !s.done).length;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <p className="eyebrow">Cabinet · Administration</p>
          <h1 className="title">Administration</h1>
        </div>
      </div>
      <ErrorBox error={error} />

      <div className="row">
        <div className="grow stack">
          {/* ---------- companies ---------- */}
          <Section id="societes" title="Sociétés" hint="Les clients dont vous gardez les archives. Une société « interne » pour les archives du cabinet lui-même.">
            <Table head={["Nom", "Type", "Statut"]} empty="Aucune société." rows={orgs.map((o) => [
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><span className="dot" style={{ width: 12, height: 12, background: color(o.id).color }} />{o.name}</span>,
              o.isInternal ? "Interne" : "Cliente",
              o.status === "left" ? <Chip bg="#E2E8F0" fg="#334155">Partie</Chip> : <Chip bg="#DCFCE7" fg="#166534">Active</Chip>,
            ])} />
            <InlineForm submit="Ajouter la société" onSubmit={async (v) => { await post("/organisations", { name: v.name, isInternal: v.internal === "on" }); await reload(); }}>
              <input name="name" className="input" required placeholder="Nom de la société" aria-label="Nom de la société" style={{ flex: "1 1 220px" }} />
              <label className="s13" style={{ display: "inline-flex", gap: 6, alignItems: "center" }}><input type="checkbox" name="internal" /> Interne</label>
            </InlineForm>
          </Section>

          {/* ---------- levels ---------- */}
          <Section id="niveaux" title="Niveaux" hint="Les niveaux physiques, du plus grand au plus petit. Le niveau qui reçoit les dossiers est la boîte.">
            <Table head={["Profondeur", "Nom", "Reçoit des dossiers"]} empty="Aucun niveau. Commencez par Salle (0), Étagère (1), Boîte (2)." rows={levels.map((l) => [
              <span className="mono">{l.depth}</span>, l.name, l.canHoldDocuments ? "Oui" : "Non",
            ])} />
            {levels.length === 0 && (
              <div style={{ padding: "0 18px 12px" }}>
                <button type="button" className="btn sm" onClick={async () => {
                  await post("/level-types", { name: "Salle", depth: 0 });
                  await post("/level-types", { name: "Étagère", depth: 1 });
                  await post("/level-types", { name: "Boîte", depth: 2, canHoldDocuments: true });
                  await reload();
                }}>Créer Salle › Étagère › Boîte</button>
              </div>
            )}
            <InlineForm submit="Ajouter le niveau" onSubmit={async (v) => {
              await post("/level-types", { name: v.name, depth: Number(v.depth), canHoldDocuments: v.holds === "on" }); await reload();
            }}>
              <input name="name" className="input" required placeholder="Nom (ex. Rayonnage)" aria-label="Nom du niveau" style={{ flex: "1 1 180px" }} />
              <input name="depth" className="input" type="number" min={0} required placeholder="Profondeur" aria-label="Profondeur" defaultValue={levels.length} style={{ width: 120 }} />
              <label className="s13" style={{ display: "inline-flex", gap: 6, alignItems: "center" }}><input type="checkbox" name="holds" /> Reçoit des dossiers</label>
            </InlineForm>
          </Section>

          {/* ---------- rooms ---------- */}
          <Section id="salles" title="Salles et bureau d'ordre" hint="Le bureau d'ordre reçoit les pièces avant leur classement. Les étagères et les boîtes s'ajoutent ensuite sur le plan de la salle.">
            <Table head={["Cote", "Libellé", "Type", "Contenu"]} empty="Aucune salle." rows={tree.map((n) => [
              <span className="mono">{n.cote}</span>, n.label ?? "—", n.kind === "transit" ? "Bureau d'ordre" : "Salle",
              n.kind === "transit" ? "—" : `${n.children.length} étagère${n.children.length > 1 ? "s" : ""}, ${n.children.flatMap((s) => s.children).length} boîtes`,
            ])} />
            {rootLevel ? (
              <InlineForm submit="Ajouter" onSubmit={async (v) => {
                await post("/nodes", { levelTypeId: rootLevel.id, cote: v.cote, label: v.label || undefined, kind: v.kind }); await reload();
              }}>
                <input name="cote" className="input mono" required placeholder="Cote (ex. S2)" aria-label="Cote" style={{ width: 150 }} />
                <input name="label" className="input" placeholder="Libellé (ex. Salle 2)" aria-label="Libellé" style={{ flex: "1 1 160px" }} />
                <select name="kind" className="input" aria-label="Type" style={{ width: 170 }} defaultValue="standard">
                  <option value="standard">Salle</option><option value="transit">Bureau d'ordre</option>
                </select>
              </InlineForm>
            ) : <p className="muted s13" style={{ margin: "0 18px 16px" }}>Créez d'abord le niveau de profondeur 0 (Salle).</p>}
          </Section>

          {/* ---------- users ---------- */}
          <Section id="utilisateurs" title="Utilisateurs" hint="Admin : tout. Archiviste : saisit et range, seulement pour les sociétés auxquelles il a accès. Lecteur : consulte et demande.">
            <Table head={["Nom", "E-mail", "Rôle"]} empty="Aucun utilisateur." rows={users.map((u) => [u.fullName, <span className="s13">{u.email}</span>, ROLE[u.role]])} />
            <InlineForm submit="Créer l'utilisateur" onSubmit={async (v) => {
              await post("/users", { fullName: v.fullName, email: v.email, role: v.role, password: v.password }); await reload();
            }}>
              <input name="fullName" className="input" required placeholder="Nom complet" aria-label="Nom complet" style={{ flex: "1 1 160px" }} />
              <input name="email" className="input" type="email" required placeholder="E-mail" aria-label="E-mail" style={{ flex: "1 1 180px" }} />
              <select name="role" className="input" aria-label="Rôle" style={{ width: 140 }} defaultValue="archivist">
                <option value="archivist">Archiviste</option><option value="viewer">Lecteur</option><option value="admin">Admin</option>
              </select>
              <input name="password" className="input" type="password" required minLength={10} placeholder="Mot de passe (10+)" aria-label="Mot de passe" style={{ width: 180 }} />
            </InlineForm>
          </Section>

          {/* ---------- access ---------- */}
          <Section id="acces" title="Accès par société" hint="Un archiviste ou un lecteur ne voit que les sociétés listées ici. Les admins voient tout.">
            <Table head={["Utilisateur", "Société", "Niveau", ""]} empty="Aucun accès donné." rows={access.map((a) => [
              userName.get(a.userId) ?? "?", color(a.organisationId).name, LEVEL[a.level],
              <button type="button" className="btn sm" onClick={async () => { await del(`/access/${a.userId}/${a.organisationId}`); await reload(); }}>Retirer</button>,
            ])} />
            {users.some((u) => u.role !== "admin") && orgs.length > 0 ? (
              <InlineForm submit="Donner l'accès" onSubmit={async (v) => {
                await post("/access", { userId: v.userId, organisationId: v.organisationId, level: v.level }); await reload();
              }}>
                <select name="userId" className="input" required aria-label="Utilisateur" style={{ flex: "1 1 180px" }}>
                  {users.filter((u) => u.role !== "admin").map((u) => <option key={u.id} value={u.id}>{u.fullName} ({ROLE[u.role]})</option>)}
                </select>
                <select name="organisationId" className="input" required aria-label="Société" style={{ flex: "1 1 160px" }}>
                  {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
                <select name="level" className="input" aria-label="Niveau d'accès" style={{ width: 140 }} defaultValue="write">
                  <option value="read">Lecture</option><option value="write">Écriture</option><option value="manage">Gestion</option>
                </select>
              </InlineForm>
            ) : <p className="muted s13" style={{ margin: "0 18px 16px" }}>Il faut au moins une société et un utilisateur non admin.</p>}
          </Section>

          {/* ---------- restitution ---------- */}
          <Restitutions orgs={orgs} restitutions={restitutions} orgName={(id) => color(id).name} reload={reload} />
        </div>

        <aside className="side card" style={{ position: "sticky", top: 16 }}>
          <h2 style={{ marginBottom: 4 }}>Mise en route</h2>
          <p className="s13 muted" style={{ margin: "0 0 14px" }}>{left ? `${left} étape${left > 1 ? "s" : ""} restante${left > 1 ? "s" : ""}, dans cet ordre.` : "Tout est prêt : vous pouvez saisir les dossiers."}</p>
          <ol className="timeline">
            {steps.map((s, i) => (
              <li key={i}>
                <span className="tdot" style={{ background: s.done ? "#16A34A" : "#CBD5E1" }} />
                <div><div style={{ fontWeight: 500, textDecoration: s.done ? "line-through" : undefined, color: s.done ? "#64748B" : undefined }}>{i + 1}. {s.label}</div><div className="small">{s.where}</div></div>
              </li>
            ))}
          </ol>
          {!left && <Link to="/dossiers?nouveau=1" className="btn primary" style={{ width: "100%" }}>Saisir un dossier</Link>}
        </aside>
      </div>
    </div>
  );
}

const OPEN_REQ = ["pending", "approved", "delivered"];

/**
 * A company leaves the firm: all its boxes and folders are handed over in one go. History stays.
 * While the restitution is open, nothing new can be stored for the company.
 */
function Restitutions({ orgs, restitutions, orgName, reload }: {
  orgs: Organisation[]; restitutions: ArchiveRequest[]; orgName: (id: string) => string; reload: () => Promise<void>;
}) {
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [handing, setHanding] = useState<ArchiveRequest | null>(null);
  const busyOrgs = new Set(restitutions.filter((r) => OPEN_REQ.includes(r.status)).map((r) => r.organisationId));
  const candidates = orgs.filter((o) => o.status === "active" && !o.isInternal && !busyOrgs.has(o.id));
  const act = async (path: string, msg: string) => {
    setError(null);
    try { await post(path); setNotice(msg); await reload(); } catch (e: any) { setError(e.message); }
  };
  return (
    <Section id="restitutions" title="Restitutions" hint="Une société qui quitte le cabinet récupère toutes ses boîtes et ses dossiers. Leur historique reste consultable.">
      {(notice || error) && <div style={{ padding: "0 18px 12px" }}>{notice && <div className="notice" role="status">{notice}</div>}<ErrorBox error={error} /></div>}
      <Table head={["Société", "Demandée le", "Statut", ""]} empty="Aucune restitution." rows={restitutions.map((r) => {
        const st = REQUEST_STATUS[r.status] ?? { label: r.status, bg: "#F1F5F9", fg: "#475569" };
        return [
          orgName(r.organisationId ?? ""), fmtDate(r.requestedAt), <Chip bg={st.bg} fg={st.fg}>{st.label}</Chip>,
          <div className="actions" style={{ justifyContent: "flex-end" }}>
            {r.status === "pending" && <button type="button" className="btn sm" onClick={() => act(`/requests/${r.id}/approve`, "Restitution approuvée.")}>Approuver</button>}
            {r.status === "approved" && <button type="button" className="btn sm primary" onClick={() => setHanding(r)}>Remettre les archives</button>}
            {(r.status === "pending" || r.status === "approved") && <button type="button" className="btn sm" onClick={() => act(`/requests/${r.id}/cancel`, "Restitution annulée.")}>Annuler</button>}
          </div>,
        ];
      })} />
      {candidates.length > 0 ? (
        <InlineForm submit="Préparer la restitution" onSubmit={async (v) => {
          const r = await post<{ boxes: number; folders: number }>("/requests/restitution", { organisationId: v.organisationId, reason: v.reason || undefined });
          setNotice(`Restitution préparée : ${plural(r.boxes, "boîte")} et ${plural(r.folders, "dossier")} à remettre. Elle doit être approuvée.`);
          await reload();
        }}>
          <select name="organisationId" className="input" required aria-label="Société qui part" style={{ flex: "1 1 180px" }}>
            {candidates.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
          <input name="reason" className="input" placeholder="Motif (facultatif)" aria-label="Motif" style={{ flex: "1 1 200px" }} />
        </InlineForm>
      ) : <p className="muted s13" style={{ margin: "0 18px 16px" }}>Aucune société cliente active sans restitution en cours.</p>}
      {handing && (
        <FormModal title={`Remettre les archives de ${orgName(handing.organisationId ?? "")}`} submitLabel="Archives remises" danger onClose={() => setHanding(null)}
          intro="À faire quand la société a récupéré ses boîtes. Elles passent à « Restitué », la société à « Partie ». Les dossiers prêtés doivent être rendus avant ; un dossier détruit entre-temps reste détruit."
          onSubmit={async () => { await post(`/requests/${handing.id}/deliver`); setNotice("Archives remises : la société est marquée comme partie."); await reload(); }} />
      )}
    </Section>
  );
}

function Section({ id, title, hint, children }: { id: string; title: string; hint: string; children: ReactNode }) {
  return (
    <section id={id} className="card flush" style={{ scrollMarginTop: 16 }}>
      <div className="card-head" style={{ display: "block" }}><h2>{title}</h2><p className="s13 muted" style={{ margin: "2px 0 0" }}>{hint}</p></div>
      {children}
    </section>
  );
}

function Table({ head, rows, empty }: { head: string[]; rows: ReactNode[][]; empty: string }) {
  if (!rows.length) return <div className="empty" style={{ paddingTop: 8 }}>{empty}</div>;
  return (
    <div className="scroll-x">
      <table className="t">
        <thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

/** One-line entry form under a list: reads its named fields, shows the API's refusal, clears on success. */
function InlineForm({ submit, onSubmit, children }: { submit: string; onSubmit: (v: Record<string, string>) => Promise<void>; children: ReactNode }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const handle = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const values = Object.fromEntries(Array.from(new FormData(form).entries()).map(([k, v]) => [k, String(v)]));
    setBusy(true); setError(null);
    try { await onSubmit(values); form.reset(); } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={handle} style={{ borderTop: "1px solid #E2E8F0", background: "#F8FAFC", padding: "12px 18px" }}>
      <div className="actions" style={{ gap: 10 }}>{children}<button className="btn primary" disabled={busy}>{busy ? "…" : submit}</button></div>
      {error && <div style={{ marginTop: 10 }}><ErrorBox error={error} /></div>}
    </form>
  );
}
