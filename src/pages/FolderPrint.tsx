import { Link, useParams } from "react-router-dom";
import { DocCard, DocTypeFull, get, Organisation, TreeNode } from "../api";
import { useAuth } from "../auth";
import { ErrorBox, Icon, Loading } from "../components/ui";
import { DOC_STATUS, EVENT_LABEL, FINAL_ACTION, flatten, fmtDate, fmtDateTime, PIECE_STATUS, useLoad } from "../lib";

/** A4 sheet of one folder (/dossiers/:id/imprimer): identity, location, fields, pieces and full history. */
export default function FolderPrint() {
  const { id } = useParams();
  const { user } = useAuth();
  const { data, error, loading } = useLoad(async () => {
    const doc = await get<DocCard>(`/documents/${id}`);
    const [type, orgs, tree] = await Promise.all([
      get<DocTypeFull>(`/document-types/${doc.documentTypeId}`), get<Organisation[]>("/organisations"), get<TreeNode[]>("/nodes/tree"),
    ]);
    return { doc, type, orgs, nodes: flatten(tree) };
  }, [id]);

  if (loading && !data) return <Loading />;
  if (!data) return <div className="page"><ErrorBox error={error} /></div>;
  const { doc, type, orgs, nodes } = data;
  const cote = new Map(nodes.map((n) => [n.id, n.cote]));
  const org = orgs.find((o) => o.id === doc.organisationId)?.name ?? "—";
  const value = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : Array.isArray(v) ? v.join(", ") : typeof v === "boolean" ? (v ? "Oui" : "Non") : String(v));
  const fields = type.fields.map((f) => ({ label: f.label, value: f.dataType === "date" && doc.metadata[f.key] ? fmtDate(String(doc.metadata[f.key])) : value(doc.metadata[f.key]) }));
  const ret = type.retention;

  return (
    <div className="print-root">
      <style>{`@page { size: A4 portrait; margin: 14mm 14mm 12mm; }`}</style>
      <div className="print-toolbar">
        <Link to={`/dossiers/${doc.id}`} className="btn sm">‹ Retour</Link>
        <span className="print-toolbar-title">Fiche et historique · {doc.cote}</span>
        <button className="btn primary sm" onClick={() => window.print()}><Icon name="printer" size={16} /> Imprimer ou enregistrer en PDF</button>
      </div>
      <article className="print-sheet doc-sheet">
        <header className="doc-head">
          <div><div className="doc-org">{user?.tenantName}</div><div className="doc-org-sub">Service des archives</div></div>
          <div className="doc-ref">
            <div><span>Cote</span><b className="mono">{doc.cote}</b></div>
            <div><span>Édité le</span><b>{fmtDate(new Date().toISOString())}</b></div>
          </div>
        </header>
        <h1 className="doc-title">Fiche du dossier</h1>
        <p className="doc-lead"><b>{doc.title || doc.cote}</b> · {type.name} · {org}</p>

        <section className="doc-grid">
          <div><span>État</span><b>{DOC_STATUS[doc.status]?.label ?? doc.status}</b></div>
          <div><span>Pièces</span><b>{doc.isComplete ? "Complet" : "Incomplet"}</b></div>
          <div><span>Fin de conservation</span><b>{doc.retentionUntil ? fmtDate(doc.retentionUntil) : ret?.finalAction === "keep_forever" ? "Conservation définitive" : "—"}</b></div>
          <div><span>Gel</span><b>{doc.legalHold ? `Oui${doc.legalHoldReason ? " · " + doc.legalHoldReason : ""}` : "Non"}</b></div>
        </section>

        <h2 className="doc-h2">Identification et emplacement</h2>
        <table className="doc-table compact"><tbody>
          <tr><th style={{ width: "30%" }}>Emplacement</th><td>{doc.location.map((l) => l.label ? `${l.label} (${l.cote})` : l.cote).join(" › ")}</td></tr>
          <tr><th>Série et numéro</th><td>{doc.series ?? "—"}{doc.number !== null ? ` · n° ${doc.number}` : ""}</td></tr>
          <tr><th>Date du document</th><td>{fmtDate(doc.documentDate)}</td></tr>
          {ret && <tr><th>Règle de conservation</th><td>{ret.finalAction === "keep_forever" ? "Conservation définitive" : `${ret.keepYears} an${ret.keepYears > 1 ? "s" : ""}, ${FINAL_ACTION[ret.finalAction] ?? ret.finalAction}`}{ret.legalBasis ? ` · ${ret.legalBasis}` : ""}</td></tr>}
          {fields.map((f) => <tr key={f.label}><th>{f.label}</th><td>{f.value}</td></tr>)}
        </tbody></table>

        <h2 className="doc-h2">Pièces ({doc.pieces.length})</h2>
        {doc.pieces.length ? (
          <table className="doc-table compact">
            <thead><tr><th>Pièce</th><th>État</th><th>Reçue le</th><th>Classée le</th><th>Remarque</th></tr></thead>
            <tbody>{doc.pieces.map((p) => (
              <tr key={p.id}>
                <td>{p.label}</td><td>{PIECE_STATUS[p.status]?.label ?? p.status}</td><td>{fmtDate(p.receivedAt)}</td><td>{fmtDate(p.filedAt)}</td>
                <td>{p.status === "withdrawn" ? `Retirée le ${fmtDate(p.withdrawnAt)}${p.withdrawnToName ? ` par ${p.withdrawnToName}` : ""}` : p.note ?? ""}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : <p className="doc-lead" style={{ textAlign: "left" }}>Aucune pièce attendue pour ce type de dossier.</p>}

        <h2 className="doc-h2">Historique ({doc.history.length} événement{doc.history.length > 1 ? "s" : ""})</h2>
        <table className="doc-table compact">
          <thead><tr><th style={{ width: "19%" }}>Date</th><th>Événement</th><th>Par</th><th>Détail</th></tr></thead>
          <tbody>{doc.history.map((e) => {
            const move = e.fromNodeId || e.toNodeId ? [e.fromNodeId && cote.get(e.fromNodeId), e.toNodeId && cote.get(e.toNodeId)].filter(Boolean).join(" → ") : "";
            const piece = e.pieceId ? doc.pieces.find((p) => p.id === e.pieceId)?.label : null;
            const reason = typeof e.details?.reason === "string" ? e.details.reason : null;
            return (
              <tr key={e.id}>
                <td>{fmtDateTime(e.occurredAt)}</td><td>{EVENT_LABEL[e.action]?.label ?? e.action}</td><td>{e.actorName ?? "—"}</td>
                <td>{[piece, move, reason].filter(Boolean).join(" · ")}</td>
              </tr>
            );
          })}</tbody>
        </table>

        <footer className="doc-foot">
          <span>Fiche du dossier {doc.cote}</span>
          <span>Document généré le {fmtDate(new Date().toISOString())} · l'historique ne peut être ni modifié ni effacé</span>
        </footer>
      </article>
    </div>
  );
}
