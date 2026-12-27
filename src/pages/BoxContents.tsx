import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Doc, DocType, get, LevelType, Organisation, TreeNode } from "../api";
import { useAuth } from "../auth";
import { ErrorBox, Icon, Loading } from "../components/ui";
import { exportFolders } from "../exports";
import { DOC_STATUS, flatten, fmtDate, useLoad } from "../lib";

/** A4 list of what one box holds (/boites/:id/contenu), to print or save as PDF, and the same list as Excel. */
export default function BoxContents() {
  const { id } = useParams();
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const { data, error, loading } = useLoad(async () => {
    const [tree, orgs, types, levels, docs] = await Promise.all([
      get<TreeNode[]>("/nodes/tree"), get<Organisation[]>("/organisations"), get<DocType[]>("/document-types"),
      get<LevelType[]>("/level-types"), get<Doc[]>(`/documents?nodeId=${id}`),
    ]);
    return { nodes: flatten(tree), orgs, types, levels, docs };
  }, [id]);

  if (loading && !data) return <Loading />;
  if (!data) return <div className="page"><ErrorBox error={error} /></div>;
  const byId = new Map(data.nodes.map((n) => [n.id, n]));
  const box = byId.get(id!);
  if (!box) return <div className="page"><ErrorBox error="Boîte introuvable." /></div>;
  const path = box.path.split("/").slice(0, -1).map((i) => byId.get(i)).filter(Boolean).map((n) => n!.label || n!.cote).join(" › ");
  const org = data.orgs.find((o) => o.id === box.organisationId)?.name ?? "—";
  const type = new Map(data.types.map((t) => [t.id, t.name]));
  const level = data.levels.find((l) => l.id === box.levelTypeId)?.name ?? "Boîte";
  const docs = data.docs;
  const incomplete = docs.filter((d) => !d.isComplete).length;
  const out = docs.filter((d) => d.status !== "in_place").length;

  return (
    <div className="print-root">
      <style>{`@page { size: A4 portrait; margin: 14mm 14mm 12mm; }`}</style>
      <div className="print-toolbar">
        <Link to="/salles" className="btn sm">‹ Retour</Link>
        <span className="print-toolbar-title">Contenu · {box.cote} — {docs.length} dossier{docs.length > 1 ? "s" : ""}</span>
        {err && <span style={{ color: "#FCA5A5", fontSize: 13 }}>{err}</span>}
        <button className="btn sm" disabled={busy || !docs.length} onClick={async () => {
          setBusy(true); setErr(null);
          try { await exportFolders(docs, { orgs: data.orgs, types: data.types, nodes: data.nodes }, `boite-${box.cote}`); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
        }}><Icon name="download" size={16} /> Excel</button>
        <button className="btn primary sm" onClick={() => window.print()}><Icon name="printer" size={16} /> Imprimer ou enregistrer en PDF</button>
      </div>
      <article className="print-sheet doc-sheet">
        <header className="doc-head">
          <div><div className="doc-org">{user?.tenantName}</div><div className="doc-org-sub">Service des archives</div></div>
          <div className="doc-ref">
            <div><span>{level}</span><b className="mono">{box.cote}</b></div>
            <div><span>Édité le</span><b>{fmtDate(new Date().toISOString())}</b></div>
          </div>
        </header>
        <h1 className="doc-title">Contenu de la boîte</h1>
        <p className="doc-lead">{box.label ? <><b>{box.label}</b> · </> : null}{path}</p>
        <section className="doc-grid">
          <div><span>Société</span><b>{org}</b></div>
          <div><span>Dossiers</span><b>{docs.length}{box.capacity ? ` / ${box.capacity}` : ""}</b></div>
          <div><span>Incomplets</span><b>{incomplete}</b></div>
          <div><span>Sortis ou absents</span><b>{out}</b></div>
        </section>
        {docs.length ? (
          <table className="doc-table">
            <thead><tr><th className="num">N°</th><th>Cote</th><th>Intitulé</th><th>Type</th><th>Date</th><th>État</th><th>Pièces</th><th>Fin de conservation</th></tr></thead>
            <tbody>{docs.map((d, i) => (
              <tr key={d.id}>
                <td className="num">{i + 1}</td><td className="mono">{d.cote}</td><td>{d.title ?? ""}</td><td>{type.get(d.documentTypeId)}</td>
                <td>{fmtDate(d.documentDate)}</td><td>{DOC_STATUS[d.status]?.label ?? d.status}{d.legalHold ? " · gelé" : ""}</td>
                <td>{d.isComplete ? "Complet" : "Incomplet"}</td><td>{fmtDate(d.retentionUntil)}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : <p className="doc-lead">Cette boîte ne contient aucun dossier.</p>}
        <footer className="doc-foot">
          <span>Contenu de la boîte {box.cote}</span>
          <span>{docs.length} dossier{docs.length > 1 ? "s" : ""} · document généré le {fmtDate(new Date().toISOString())}</span>
        </footer>
      </article>
    </div>
  );
}
