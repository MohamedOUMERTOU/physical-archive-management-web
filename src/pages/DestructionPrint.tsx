import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { get, PrintBatch } from "../api";
import { useAuth } from "../auth";
import { ErrorBox, Icon, Loading } from "../components/ui";
import { fmtDate, useLoad } from "../lib";

const METHODS: Record<string, string> = { broyage: "Broyage", incineration: "Incinération", "incinération": "Incinération", pilonnage: "Pilonnage" };

/**
 * A4 document to print or save as PDF from a destruction batch:
 * - before execution: the bordereau d'élimination, the list submitted for approval (and visa when required);
 * - once executed: the procès-verbal de destruction, with the PV number, method and provider.
 */
export default function DestructionPrint() {
  const { id } = useParams();
  const { user } = useAuth();
  const { data: b, error, loading } = useLoad(() => get<PrintBatch>(`/destruction-batches/${id}`), [id]);
  const executed = b?.status === "executed";
  const title = executed ? "Procès-verbal de destruction d'archives" : "Bordereau d'élimination d'archives";
  useEffect(() => { if (b) document.title = `${executed ? "PV" : "Bordereau"} — ${b.organisationName ?? ""}`; }, [b, executed]);

  if (loading && !b) return <Loading />;
  if (!b) return <div className="page"><ErrorBox error={error} /></div>;
  const kept = b.items.filter((i) => !i.excluded);
  const excluded = b.items.filter((i) => i.excluded);
  const ref = executed && b.pvNumber ? b.pvNumber : `BE-${b.id.slice(0, 8).toUpperCase()}`;
  const years = kept.map((i) => i.documentDate?.slice(0, 4)).filter(Boolean).sort() as string[];
  const boxes = new Set(kept.map((i) => i.boxCote));

  return (
    <div className="print-root">
      <style>{`@page { size: A4 portrait; margin: 14mm 14mm 12mm; }`}</style>
      <div className="print-toolbar">
        <Link to="/destruction" className="btn sm">‹ Retour</Link>
        <span className="print-toolbar-title">{title}</span>
        <button className="btn primary sm" onClick={() => window.print()}><Icon name="printer" size={16} /> Imprimer ou enregistrer en PDF</button>
      </div>

      <article className="print-sheet doc-sheet">
        <header className="doc-head">
          <div>
            <div className="doc-org">{user?.tenantName}</div>
            <div className="doc-org-sub">Service des archives</div>
          </div>
          <div className="doc-ref">
            <div><span>Référence</span><b className="mono">{ref}</b></div>
            <div><span>Date</span><b>{fmtDate(executed ? b.executedAt : b.proposedAt)}</b></div>
          </div>
        </header>

        <h1 className="doc-title">{title}</h1>
        <p className="doc-lead">
          {executed
            ? <>Les dossiers listés ci-dessous, arrivés au terme de leur durée de conservation, ont été détruits le <b>{fmtDate(b.executedAt)}</b>. Aucun n'était gelé ni sorti au moment de la destruction.</>
            : <>Les dossiers listés ci-dessous sont arrivés au terme de leur durée de conservation. Leur élimination est soumise aux validations figurant en fin de document.</>}
        </p>

        <section className="doc-grid">
          <div><span>Société</span><b>{b.organisationName ?? "—"}</b></div>
          <div><span>Dossiers</span><b>{kept.length}</b></div>
          <div><span>Boîtes concernées</span><b>{boxes.size}</b></div>
          <div><span>Années des documents</span><b>{years.length ? (years[0] === years.at(-1) ? years[0] : `${years[0]} – ${years.at(-1)}`) : "—"}</b></div>
        </section>

        <table className="doc-table">
          <thead>
            <tr><th style={{ width: 34 }}>N°</th><th>Cote</th><th>Type</th><th>Intitulé</th><th>Date du document</th><th>Fin de conservation</th><th>Boîte</th></tr>
          </thead>
          <tbody>
            {kept.map((i, n) => (
              <tr key={i.itemId}>
                <td className="num">{n + 1}</td>
                <td className="mono">{i.cote}</td>
                <td>{i.documentType}</td>
                <td>{i.title ?? (i.series ? `${i.series}${i.number ? ` n° ${i.number}` : ""}` : "—")}</td>
                <td>{fmtDate(i.documentDate)}</td>
                <td>{fmtDate(i.retentionUntil)}</td>
                <td className="mono">{i.boxCote}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {excluded.length > 0 && (
          <>
            <h2 className="doc-h2">Dossiers retirés du lot ({excluded.length})</h2>
            <table className="doc-table compact">
              <thead><tr><th>Cote</th><th>Intitulé</th><th>Motif</th></tr></thead>
              <tbody>{excluded.map((i) => <tr key={i.itemId}><td className="mono">{i.cote}</td><td>{i.title ?? "—"}</td><td>{i.exclusionReason ?? "—"}</td></tr>)}</tbody>
            </table>
          </>
        )}

        <h2 className="doc-h2">{executed ? "Validations et exécution" : "Circuit de validation"}</h2>
        <table className="doc-table compact steps-table">
          <tbody>
            <tr><th>Proposition</th><td>{b.proposedByName ?? "—"}</td><td>{fmtDate(b.proposedAt)}</td></tr>
            <tr><th>Validation du responsable des archives</th><td>{b.approvedByName ?? "En attente"}</td><td>{fmtDate(b.approvedAt)}</td></tr>
            <tr><th>Accord de la société</th><td>{b.clientApproverName ?? "En attente"}</td><td>{fmtDate(b.clientApprovedAt)}</td></tr>
            {executed && <tr><th>Destruction</th><td>{[METHODS[b.method ?? ""] ?? b.method, b.provider].filter(Boolean).join(" · ") || "—"} {b.executedByName ? `· enregistrée par ${b.executedByName}` : ""}</td><td>{fmtDate(b.executedAt)}</td></tr>}
          </tbody>
        </table>

        <section className="doc-signs">
          <div className="sign"><span>Le responsable des archives</span><i>Nom, date et signature</i></div>
          <div className="sign"><span>Pour la société {b.organisationName}</span><i>Nom, date et signature</i></div>
          {executed
            ? <div className="sign"><span>Le prestataire{b.provider ? ` (${b.provider})` : ""}</span><i>Certifie la destruction · cachet</i></div>
            : <div className="sign"><span>Visa de l'autorité compétente</span><i>Le cas échéant (archives publiques)</i></div>}
        </section>

        <footer className="doc-foot">
          <span>{title} · {ref}</span>
          <span>{kept.length} dossier{kept.length > 1 ? "s" : ""} · document généré le {new Date().toLocaleDateString("fr-FR")}</span>
        </footer>
      </article>
    </div>
  );
}
