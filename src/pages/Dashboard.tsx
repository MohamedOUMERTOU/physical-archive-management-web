import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Doc, get, Incident, Organisation, PendingPiece } from "../api";
import { canWrite, useAuth } from "../auth";
import { Chip, ErrorBox, Icon, Loading } from "../components/ui";
import { DestructionModal } from "./Destruction";
import { INCIDENT_TYPE, orgColors, plural, since, useLoad } from "../lib";

const ScanIcon = () => (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 7V4h3M17 4h3v3M20 17v3h-3M7 20H4v-3M7 12h10" /></svg>
);

const SOON_DAYS = 60;
const gone = (d: Doc) => d.status === "destroyed" || d.status === "restituted";

export default function Dashboard() {
  const { user } = useAuth();
  const writer = canWrite(user);
  const navigate = useNavigate();
  const [batchOpen, setBatchOpen] = useState(false);

  const { data, error, loading } = useLoad(async () => {
    const [orgs, docs, pending, incidents] = await Promise.all([
      get<Organisation[]>("/organisations"),
      get<Doc[]>("/documents"),
      get<PendingPiece[]>("/pieces/pending"),
      writer ? get<Incident[]>("/incidents") : Promise.resolve([] as Incident[]),
    ]);
    return { orgs, docs, pending, incidents };
  }, [writer]);

  if (loading && !data) return <div className="page"><Loading /></div>;
  if (!data) return <div className="page"><ErrorBox error={error} /></div>;

  const { orgs, docs, pending, incidents } = data;
  const color = orgColors(orgs);
  const docById = new Map(docs.map((d) => [d.id, d]));
  const kept = docs.filter((d) => !gone(d));
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const thisMonth = kept.filter((d) => new Date(d.createdAt) >= monthStart).length;
  const incomplete = kept.filter((d) => !d.isComplete).length;
  const open = incidents.filter((i) => i.status === "open" || i.status === "investigating");
  const lost = open.filter((i) => i.type === "lost").length;
  const limit = Date.now() + SOON_DAYS * 864e5;
  const due = kept.filter((d) => d.status === "in_place" && d.retentionUntil && new Date(d.retentionUntil).getTime() <= limit);
  const frozen = due.filter((d) => d.legalHold).length;
  const holdings = orgs.map((org) => ({ org, count: kept.filter((d) => d.organisationId === org.id).length }));
  const day = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  const today = day.charAt(0).toUpperCase() + day.slice(1);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <p className="eyebrow">{today}</p>
          <h1 className="title">
            {pending.length ? `${plural(pending.length, "pièce")} ${pending.length > 1 ? "attendent" : "attend"} d'être classée${pending.length > 1 ? "s" : ""}` : "Aucune pièce à classer"}
          </h1>
        </div>
        <div className="actions">
          {writer && <Link to="/dossiers?nouveau=1" className="btn">Nouveau dossier</Link>}
          <Link to="/scan" className="btn primary"><ScanIcon />Scanner une boîte</Link>
        </div>
      </div>

      <ErrorBox error={error} />

      <div className="stats">
        <div className="stat with-icon"><span className="stat-icon"><Icon name="folders" /></span><div><div className="k">Dossiers archivés</div><div className="v">{kept.length.toLocaleString("fr-FR")}</div><div className="n">+{thisMonth} ce mois</div></div></div>
        <div className="stat with-icon"><span className="stat-icon"><Icon name="scan" /></span><div><div className="k">Pièces à classer</div><div className="v">{pending.length}</div><div className="n">Au bureau d'ordre</div></div></div>
        <div className="stat with-icon"><span className="stat-icon"><Icon name="check" /></span><div><div className="k">Dossiers incomplets</div><div className="v">{incomplete}</div><div className="n">Pièce obligatoire manquante</div></div></div>
        <div className={"stat with-icon" + (open.length ? " bad" : "")}><span className="stat-icon"><Icon name="incident" /></span><div>
          <div className="k">Incidents ouverts</div><div className="v">{writer ? open.length : "—"}</div>
          <div className="n">{writer ? (open.length ? `${lost} perdu${lost > 1 ? "s" : ""}, ${open.length - lost} abîmé${open.length - lost > 1 ? "s" : ""}` : "Rien à signaler") : "Réservé aux archivistes"}</div>
        </div></div>
      </div>

      <div className="row">
        <section className="card flush grow">
          <div className="card-head">
            <h2>À classer : pièces au bureau d'ordre</h2>
            <Link to="/scan" className="s13" style={{ fontWeight: 500 }}>Classer en scannant une boîte</Link>
          </div>
          {pending.length === 0 ? <div className="empty">Rien n'attend au bureau d'ordre.</div> : (
            <div className="scroll-x">
              <table className="t">
                <thead><tr><th style={{ width: "28%" }}>Pièce</th><th style={{ width: "22%" }}>Dossier</th><th style={{ width: "16%" }}>Société</th><th style={{ width: "18%" }}>Boîte</th><th style={{ width: "16%" }}>Reçue</th></tr></thead>
                <tbody>
                  {pending.map((p) => {
                    const doc = docById.get(p.documentId);
                    const c = color(doc?.organisationId);
                    const old = Date.now() - new Date(p.receivedAt).getTime() > 864e5 * 2;
                    return (
                      <tr key={p.pieceId}>
                        <td>{p.label}</td>
                        <td><Link to={`/dossiers/${p.documentId}`}>{doc?.title || p.documentCote}</Link></td>
                        <td><Chip bg={c.bg} fg={c.fg}>{c.name}</Chip></td>
                        <td className="mono s13">{p.boxCote}</td>
                        <td style={{ color: old ? "#92400E" : undefined }}>{since(p.receivedAt)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside className="side stack">
          <section className="card">
            <h2 style={{ marginBottom: 14 }}>Sociétés suivies</h2>
            <div className="stack" style={{ gap: 12, fontSize: 14 }}>
              {orgs.length === 0 && <span className="muted">Aucune société pour l'instant.</span>}
              {holdings.map(({ org: o, count }) => (
                <div key={o.id} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span className="dot" style={{ width: 12, height: 12, background: color(o.id).color }} />
                  <span style={{ flex: 1 }}>{o.name}{o.isInternal ? " (interne)" : ""}{o.status === "left" ? " (partie)" : ""}</span>
                  <span className="muted">{plural(count, "dossier")}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="card">
            <h2 style={{ marginBottom: 6 }}>Fin de conservation</h2>
            <p className="muted" style={{ margin: "0 0 14px", fontSize: 14, lineHeight: 1.5 }}>
              {due.length
                ? <>{plural(due.length, "dossier")} {due.length > 1 ? "arrivent" : "arrive"} à échéance dans les {SOON_DAYS} jours.{frozen ? ` ${frozen} ${frozen > 1 ? "sont gelés et ne seront pas proposés" : "est gelé et ne sera pas proposé"}.` : ""}</>
                : `Aucun dossier n'arrive à échéance dans les ${SOON_DAYS} jours.`}
            </p>
            {writer && <button className="btn" style={{ width: "100%" }} onClick={() => setBatchOpen(true)}>Préparer un lot de destruction</button>}
            <Link to="/destruction" className="s13" style={{ display: "block", marginTop: 10, fontWeight: 500 }}>Voir les lots en cours</Link>
          </section>

          {writer && (
            <section className="card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 12 }}>
                <h2>Incidents</h2><Link to="/incidents" className="s13" style={{ fontWeight: 500 }}>Tout voir</Link>
              </div>
              <div className="stack" style={{ gap: 10, fontSize: 14 }}>
                {open.length === 0 && <span className="muted">Aucun incident ouvert.</span>}
                {open.map((i) => {
                  const isLost = i.type === "lost";
                  const target = i.boxCote ? `Boîte ${i.boxCote}` : `Dossier ${i.documentCote}`;
                  return (
                    <div key={i.id} style={{ padding: 12, borderRadius: 8, background: isLost ? "#FEF2F2" : "#FFF7ED", cursor: "pointer" }}
                      onClick={() => navigate(i.documentId ? `/dossiers/${i.documentId}` : "/incidents")}>
                      <b style={{ color: isLost ? "#991B1B" : "#9A3412", fontWeight: 600 }}>{INCIDENT_TYPE[i.type] ?? i.type}</b> · <span className="mono s13">{target}</span>
                      <div className="small" style={{ color: isLost ? "#991B1B" : "#9A3412", marginTop: 2 }}>
                        {i.description}{i.clientNotifiedAt ? ` · société prévenue le ${new Date(i.clientNotifiedAt).toLocaleDateString("fr-FR")}` : ""}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </aside>
      </div>

      {batchOpen && <DestructionModal orgs={orgs.filter((o) => o.status === "active")} onClose={() => setBatchOpen(false)}
        onDone={() => navigate("/destruction")} />}
    </div>
  );
}
