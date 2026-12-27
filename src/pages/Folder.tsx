import { useState } from "react";
import { notify } from "../components/toast";
import { Link, useParams } from "react-router-dom";
import { ClassNode, DocCard, DocTypeFull, get, LevelType, Organisation, Piece, post, TreeNode } from "../api";
import { flattenPlan } from "./Classification";
import { canWrite, useAuth } from "../auth";
import { Chip, ErrorBox, Field, FormModal, Icon, Loading } from "../components/ui";
import { BoxSpine, Cabinet, CabinetRow, FolderArt } from "../components/Furniture";
import { DOC_STATUS, EVENT_LABEL, FINAL_ACTION, flatten, fmtDate, fmtDateTime, orgColors, PIECE_STATUS, useLoad } from "../lib";

type Request = {
  id: string; type: string; status: string; reason: string | null; dueAt: string | null; visitorName: string | null;
  consultedFrom: string | null; consultedUntil: string | null; requestedAt: string; requestedBy: string;
};
const REQUEST_TYPE: Record<string, string> = { copy: "Copie", original: "Consultation sur place", loan: "Prêt", transfer: "Transfert", restitution: "Restitution" };
const REQUEST_STATUS: Record<string, { label: string; bg: string; fg: string }> = {
  pending: { label: "En attente", bg: "#FEF3C7", fg: "#92400E" }, approved: { label: "Approuvée", bg: "#DBEAFE", fg: "#1E40AF" },
  delivered: { label: "En cours", bg: "#DBEAFE", fg: "#1E40AF" }, returned: { label: "Rendu", bg: "#DCFCE7", fg: "#166534" },
  closed: { label: "Terminée", bg: "#DCFCE7", fg: "#166534" }, rejected: { label: "Refusée", bg: "#FEE2E2", fg: "#991B1B" },
  cancelled: { label: "Annulée", bg: "var(--line)", fg: "var(--ink-2)" },
};

type Dialog =
  | { kind: "file"; piece: Piece } | { kind: "withdraw"; piece: Piece } | { kind: "addPiece" }
  | { kind: "consult" } | { kind: "loan" } | { kind: "move" } | { kind: "hold" } | { kind: "reject"; id: string };

export default function Folder() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const writer = canWrite(user);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const setNotice = notify;
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, error, loading, reload } = useLoad(async () => {
    const doc = await get<DocCard>(`/documents/${id}`);
    const [type, orgs, tree, levels, requests] = await Promise.all([
      get<DocTypeFull>(`/document-types/${doc.documentTypeId}`), get<Organisation[]>("/organisations"),
      get<TreeNode[]>("/nodes/tree"), get<LevelType[]>("/level-types"), get<Request[]>(`/requests?documentId=${id}`),
    ]);
    const plan = doc.classificationId ? await get<ClassNode[]>(`/classification?organisationId=${doc.organisationId}`).catch(() => []) : [];
    return { doc, type, orgs, nodes: flatten(tree), levels, requests, planNode: flattenPlan(plan).find((n) => n.id === doc.classificationId) };
  }, [id]);

  if (loading && !data) return <div className="page"><Loading /></div>;
  if (!data) return <div className="page"><ErrorBox error={error} /><p><Link to="/dossiers">← Retour aux dossiers</Link></p></div>;

  const { doc, type, orgs, nodes, levels, requests, planNode } = data;
  const org = orgColors(orgs)(doc.organisationId);
  const box = nodes.find((n) => n.id === doc.nodeId);
  const nodeCote = (nid: string | null) => nodes.find((n) => n.id === nid)?.cote ?? "?";
  const transit = nodes.find((n) => n.kind === "transit");
  const required = new Map(type.requiredPieces.map((r) => [r.id, r]));
  const mandatory = doc.pieces.filter((p) => p.requiredPieceId && required.get(p.requiredPieceId)?.mandatory);
  const done = mandatory.filter((p) => p.status === "filed" || p.status === "withdrawn").length;
  const pieceLabel = new Map(doc.pieces.map((p) => [p.id, p.label]));
  // Expected pieces in the type's order, then extra pieces and discharges in the order they were added.
  const rank = new Map(type.requiredPieces.map((r, i) => [r.id, i]));
  const pieces = [...doc.pieces].sort((a, b) =>
    (a.requiredPieceId ? rank.get(a.requiredPieceId) ?? 999 : 1000) - (b.requiredPieceId ? rank.get(b.requiredPieceId) ?? 999 : 1000)
    || a.createdAt.localeCompare(b.createdAt));
  const active = doc.status !== "destroyed" && doc.status !== "restituted";
  const st = DOC_STATUS[doc.status];

  /** Runs an action straight away (no form), then reloads the folder. */
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setActionError(null); setNotice(null);
    try { await fn(); setNotice(ok); await reload(); } catch (e: any) { setActionError(e.message); }
  };
  const after = (ok: string) => async () => { setNotice(ok); setActionError(null); await reload(); };

  const requiredLabel = (p: Piece) =>
    p.isDischarge ? "Décharge" : p.requiredPieceId ? (required.get(p.requiredPieceId)?.mandatory ? "Obligatoire" : "Facultative") : "Pièce ajoutée";
  const pieceDetail = (p: Piece) => {
    switch (p.status) {
      case "missing": return "Pas encore donnée";
      case "received": return `Au bureau d'ordre depuis le ${fmtDate(p.receivedAt)}`;
      case "filed": return p.isDischarge ? (p.note ?? "Signée") : `Classée le ${fmtDate(p.filedAt)}`;
      case "withdrawn": return `Retirée le ${fmtDate(p.withdrawnAt)} par ${p.withdrawnToName ?? "?"} (${p.withdrawnToRelation ?? "?"}) · voir décharge`;
    }
  };

  return (
    <div className="page" style={{ paddingTop: 24 }}>
      <p className="eyebrow" style={{ marginBottom: 10 }}>
        <Link to="/dossiers">Dossiers</Link> › {org.name} › {type.name}{doc.series ? ` › ${doc.series}` : ""}
      </p>
      <div className="card" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 24, padding: 24, marginBottom: 20 }}>
        <FolderArt color={org.color} cote={doc.cote.split("-").slice(-2).join("-")} />
        <div style={{ flex: "1 1 340px", minWidth: 0 }}>
          <div className="actions" style={{ gap: 8, marginBottom: 8 }}>
            <Chip bg={org.bg} fg={org.fg}>{org.name}</Chip>
            {doc.isComplete ? <Chip bg="#DCFCE7" fg="#166534">Complet</Chip> : <Chip bg="#FEF3C7" fg="#92400E">Incomplet</Chip>}
            {doc.status !== "in_place" && <Chip bg={st.bg} fg={st.fg}>{st.label}</Chip>}
            {doc.legalHold && <Chip bg="#E0E7FF" fg="#3730A3">Gelé</Chip>}
            <Link to={`/dossiers/${doc.id}/imprimer`} target="_blank" className="btn sm" style={{ marginLeft: "auto" }}><Icon name="printer" size={16} /> Fiche et historique</Link>
          </div>
          <h1 className="title" style={{ margin: 0 }}>{doc.title || `Dossier ${doc.cote}`}</h1>
          <p style={{ margin: "6px 0 0", fontSize: 14, color: "var(--muted)" }}>
            {type.fields.filter((f) => doc.metadata[f.key] !== undefined).slice(0, 3).map((f) => fmtValue(doc.metadata[f.key])).join(" · ") || type.name}
          </p>
        </div>
        {active && (
          <div className="actions">
            <button className="btn" onClick={() => run(() => post("/requests", { type: "copy", documentId: doc.id }), "Demande de copie créée. Elle attend d'être approuvée.")}>Demander une copie</button>
            <button className="btn" onClick={() => setDialog({ kind: "consult" })}>Consultation sur place</button>
            <button className="btn" onClick={() => setDialog({ kind: "loan" })}>Prêt</button>
            {writer && <button className="btn primary" onClick={() => setDialog({ kind: "move" })}>Déplacer le dossier</button>}
          </div>
        )}
      </div>

      {actionError && <div style={{ marginBottom: 16 }}><ErrorBox error={actionError} /></div>}

      <div className="stats" style={{ marginBottom: 20 }}>
        <div className="stat" style={{ padding: "14px 16px", display: "flex", gap: 14, alignItems: "center" }}>
          <Cabinet style={{ width: 84, flex: "none", padding: 5 }}>
            <CabinetRow>{[0, 1, 2, 3].map((i) => <BoxSpine key={i} small color="var(--grey)" />)}</CabinetRow>
            <CabinetRow>{[0, 1].map((i) => <BoxSpine key={i} small color="var(--grey)" />)}<span style={{ outline: "2px solid var(--ring)", outlineOffset: 1, borderRadius: 2, display: "inline-flex" }}><BoxSpine small color={org.color} /></span></CabinetRow>
          </Cabinet>
          <div style={{ minWidth: 0 }}>
            <div className="k small">Où est ce dossier ?</div>
            <div className="mono" style={{ marginTop: 4, fontWeight: 600, color: "var(--accent)" }}>{box?.cote}</div>
            <div className="small muted" style={{ marginTop: 2 }}>{doc.location.map((l) => l.label || l.cote).join(" › ")}</div>
          </div>
        </div>
        <div className="stat" style={{ padding: "14px 16px" }}>
          <div className="k small">Cote et série</div>
          <div className="mono" style={{ marginTop: 4, fontWeight: 600 }}>{doc.cote}</div>
          <div className="small muted" style={{ marginTop: 2 }}>{doc.series ? `Série ${doc.series}${doc.number ? ` · n° ${doc.number}` : ""}` : "Sans série"}</div>
        </div>
        <div className="stat" style={{ padding: "14px 16px" }}>
          <div className="k small">Pièces</div>
          <div style={{ marginTop: 4, fontWeight: 600 }}>{mandatory.length ? `${done} sur ${mandatory.length} obligatoire${mandatory.length > 1 ? "s" : ""} classée${done > 1 ? "s" : ""}` : "Aucune pièce obligatoire"}</div>
          <div className="bar" style={{ marginTop: 8, marginBottom: 0 }}>
            <div style={{ width: `${mandatory.length ? Math.round((done / mandatory.length) * 100) : 100}%`, background: doc.isComplete ? "#16A34A" : "#D97706" }} />
          </div>
        </div>
        <div className="stat" style={{ padding: "14px 16px" }}>
          <div className="k small">Conservation</div>
          <div style={{ marginTop: 4, fontWeight: 600 }}>
            {type.retention?.finalAction === "keep_forever" ? "Définitive" : doc.retentionUntil ? `Jusqu'au ${fmtDate(doc.retentionUntil)}` : "Non calculée"}
          </div>
          <div className="small muted" style={{ marginTop: 2 }}>
            {type.retention ? `${type.retention.keepYears} ans, ${FINAL_ACTION[type.retention.finalAction]}` : "Pas de règle pour ce type"}
          </div>
        </div>
      </div>

      <div className="row">
        <div className="grow stack" style={{ flexBasis: 600 }}>
          <section className="card flush">
            <div className="card-head">
              <h2>Pièces du dossier</h2>
              <div className="actions small" style={{ gap: 12, color: "var(--ink-2)" }}>
                {Object.values(PIECE_STATUS).map((s) => (
                  <span key={s.label} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                    <span style={{ width: 10, height: 10, borderRadius: "50%", background: s.dot }} />{s.label}
                  </span>
                ))}
                {writer && active && <button className="btn sm" onClick={() => setDialog({ kind: "addPiece" })}>+ Ajouter une pièce</button>}
              </div>
            </div>
            {doc.pieces.length === 0 ? <div className="empty">Ce type de dossier n'attend aucune pièce.</div> : (
              <div className="scroll-x">
                <table className="t">
                  <thead><tr><th style={{ width: "30%" }}>Pièce</th><th style={{ width: "16%" }}>Statut</th><th style={{ width: "34%" }}>Détail</th><th style={{ width: "20%" }}>Action</th></tr></thead>
                  <tbody>
                    {pieces.map((p) => {
                      const s = PIECE_STATUS[p.status];
                      return (
                        <tr key={p.id}>
                          <th scope="row">{p.label}<div className="small" style={{ color: "var(--faint)", fontWeight: 400 }}>{requiredLabel(p)}</div></th>
                          <td><Chip bg={s.bg} fg={s.fg}>{s.label}</Chip></td>
                          <td className="s13" style={{ color: "var(--ink-2)" }}>{pieceDetail(p)}</td>
                          <td>
                            {writer && active && p.status === "missing" && (
                              <button className="btn sm" onClick={() => run(() => post(`/documents/${doc.id}/pieces/${p.id}/receive`, { heldAtNodeId: transit?.id }),
                                `${p.label} reçue${transit ? ` au ${transit.label || transit.cote}` : ""}.`)}>Marquer reçue</button>
                            )}
                            {writer && active && p.status === "received" && <button className="btn sm" onClick={() => setDialog({ kind: "file", piece: p })}>Marquer classée</button>}
                            {writer && active && p.status === "filed" && !p.isDischarge && <button className="btn sm" onClick={() => setDialog({ kind: "withdraw", piece: p })}>Retirer</button>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card">
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h2>Métadonnées</h2>
              <div className="actions">
                {writer && (doc.status === "in_place" || doc.status === "damaged") && <Link className="btn sm" to={`/incidents?signaler=doc:${doc.id}`}>Signaler un incident</Link>}
                {user?.role === "admin" && active && <button className="btn sm" onClick={() => setDialog({ kind: "hold" })}>{doc.legalHold ? "Dégeler" : "Geler le dossier"}</button>}
              </div>
            </div>
            <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "14px 20px", fontSize: 14 }}>
              {type.fields.map((f) => (
                <div key={f.id}><dt className="small muted">{f.label}</dt><dd style={{ margin: "3px 0 0" }}>{fmtValue(doc.metadata[f.key])}</dd></div>
              ))}
              <div><dt className="small muted">Date du document</dt><dd style={{ margin: "3px 0 0" }}>{fmtDate(doc.documentDate)}</dd></div>
              <div><dt className="small muted">Plan de classement</dt><dd style={{ margin: "3px 0 0" }}>{planNode ? <><span className="mono s13">{planNode.code}</span> · {planNode.label}</> : "—"}</dd></div>
              <div><dt className="small muted">Gel</dt><dd style={{ margin: "3px 0 0" }}>{doc.legalHold ? `Oui · ${doc.legalHoldReason}` : "Non"}</dd></div>
            </dl>
          </section>

          <section className="card flush">
            <div className="card-head"><h2>Demandes</h2></div>
            {requests.length === 0 ? <div className="empty">Aucune demande sur ce dossier.</div> : (
              <div className="scroll-x">
                <table className="t">
                  <thead><tr><th>Type</th><th>Statut</th><th>Détail</th><th>Action</th></tr></thead>
                  <tbody>
                    {requests.map((r) => {
                      const s = REQUEST_STATUS[r.status] ?? { label: r.status, bg: "var(--line)", fg: "var(--ink-2)" };
                      return (
                        <tr key={r.id}>
                          <th scope="row">{REQUEST_TYPE[r.type] ?? r.type}</th>
                          <td><Chip bg={s.bg} fg={s.fg}>{s.label}</Chip></td>
                          <td className="s13" style={{ color: "var(--ink-2)" }}>
                            Demandée le {fmtDate(r.requestedAt)}
                            {r.visitorName && ` · ${r.visitorName}`}{r.dueAt && ` · retour prévu le ${fmtDate(r.dueAt)}`}
                            {r.consultedFrom && ` · ${fmtDateTime(r.consultedFrom)}${r.consultedUntil ? ` – ${fmtDateTime(r.consultedUntil)}` : ""}`}
                          </td>
                          <td>
                            <div className="actions" style={{ gap: 6 }}>
                              {writer && r.status === "pending" && <>
                                <button className="btn sm" onClick={() => run(() => post(`/requests/${r.id}/approve`), "Demande approuvée.")}>Approuver</button>
                                <button className="btn sm" onClick={() => setDialog({ kind: "reject", id: r.id })}>Refuser</button>
                              </>}
                              {writer && r.status === "approved" && <button className="btn sm" onClick={() => run(() => post(`/requests/${r.id}/deliver`), r.type === "copy" ? "Copie remise." : "Dossier remis.")}>Remettre</button>}
                              {writer && r.status === "delivered" && <button className="btn sm" onClick={() => run(() => post(`/requests/${r.id}/return`), "Dossier rendu.")}>{r.type === "original" ? "Fin de consultation" : "Retour"}</button>}
                              {(r.status === "pending" || r.status === "approved") && (writer || r.requestedBy === user?.id) &&
                                <button className="btn sm" onClick={() => run(() => post(`/requests/${r.id}/cancel`), "Demande annulée.")}>Annuler</button>}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <aside className="card side">
          <h2 style={{ marginBottom: 14 }}>Historique</h2>
          <ol className="timeline">
            {doc.history.map((e) => {
              const ev = EVENT_LABEL[e.action] ?? { label: e.action, color: "var(--grey)" };
              const bits = [fmtDateTime(e.occurredAt)];
              if (e.pieceId) bits.unshift(pieceLabel.get(e.pieceId) ?? "pièce");
              if (e.action === "moved") bits.push(`${nodeCote(e.fromNodeId)} → ${nodeCote(e.toNodeId)}`);
              if (e.action === "created") bits.push(`dans ${nodeCote(e.toNodeId)}`);
              if (e.details.visitor) bits.push(String(e.details.visitor));
              if (e.details.toName) bits.push(`remise à ${e.details.toName}`);
              if (e.details.reason) bits.push(String(e.details.reason));
              return (
                <li key={e.id}>
                  <span className="tdot" style={{ background: ev.color }} />
                  <div><div style={{ fontWeight: 500 }}>{ev.label}</div><div className="small muted">{bits.join(" · ")}</div></div>
                </li>
              );
            })}
          </ol>
        </aside>
      </div>

      {dialog?.kind === "file" && (
        <FormModal title={`Classer : ${dialog.piece.label}`} submitLabel="Classer la pièce" onClose={() => setDialog(null)}
          intro={<>Va à la boîte <b className="mono">{box?.cote}</b> et scanne son code QR. La pièce n'est classée que si c'est la bonne boîte.</>}
          onSubmit={async () => { await post(`/documents/${doc.id}/pieces/${dialog.piece.id}/file`, { scannedQr: (document.getElementById("qr") as HTMLInputElement).value.trim() }); await after(`${dialog.piece.label} classée.`)(); }}>
          <Field label="Code QR de la boîte scannée"><input id="qr" className="input mono" required autoFocus placeholder="QR-…" /></Field>
        </FormModal>
      )}
      {dialog?.kind === "withdraw" && <WithdrawModal piece={dialog.piece} docId={doc.id} onClose={() => setDialog(null)} onDone={after(`${dialog.piece.label} retirée, décharge classée.`)} />}
      {dialog?.kind === "addPiece" && (
        <FormModal title="Ajouter une pièce" submitLabel="Ajouter" onClose={() => setDialog(null)} intro="Une pièce hors de la liste du type. Elle commence au statut « manquante »."
          onSubmit={async () => { await post(`/documents/${doc.id}/pieces`, { label: (document.getElementById("pl") as HTMLInputElement).value }); await after("Pièce ajoutée.")(); }}>
          <Field label="Libellé"><input id="pl" className="input" required autoFocus /></Field>
        </FormModal>
      )}
      {dialog?.kind === "consult" && (
        <FormModal title="Consultation sur place" submitLabel="Créer la demande" onClose={() => setDialog(null)} intro="Le dossier ne quitte pas le cabinet. Un seul prêt ou consultation à la fois."
          onSubmit={async () => {
            const v = (k: string) => (document.getElementById(k) as HTMLInputElement).value;
            await post("/requests", { type: "original", documentId: doc.id, visitorName: v("vn"), visitorOrganisation: v("vo") || undefined, reason: v("vr") || undefined });
            await after("Demande de consultation créée.")();
          }}>
          <Field label="Visiteur"><input id="vn" className="input" required autoFocus /></Field>
          <Field label="Qualité ou organisme (facultatif)"><input id="vo" className="input" placeholder="Tuteur, avocat…" /></Field>
          <Field label="Motif (facultatif)"><input id="vr" className="input" /></Field>
        </FormModal>
      )}
      {dialog?.kind === "loan" && (
        <FormModal title="Prêt du dossier" submitLabel="Créer la demande" onClose={() => setDialog(null)} intro="Le dossier sort et doit revenir avant la date prévue."
          onSubmit={async () => {
            const v = (k: string) => (document.getElementById(k) as HTMLInputElement).value;
            await post("/requests", { type: "loan", documentId: doc.id, dueAt: v("ld"), reason: v("lr") || undefined });
            await after("Demande de prêt créée.")();
          }}>
          <Field label="Retour prévu le"><input id="ld" className="input" type="date" required min={new Date(Date.now() + 864e5).toISOString().slice(0, 10)} /></Field>
          <Field label="Motif (facultatif)"><input id="lr" className="input" /></Field>
        </FormModal>
      )}
      {dialog?.kind === "move" && (
        <MoveFolderModal doc={doc} nodes={nodes} levels={levels} onClose={() => setDialog(null)} onDone={after("Dossier déplacé.")} />
      )}
      {dialog?.kind === "hold" && (
        <FormModal title={doc.legalHold ? "Dégeler le dossier" : "Geler le dossier"} submitLabel={doc.legalHold ? "Dégeler" : "Geler"} onClose={() => setDialog(null)}
          intro={doc.legalHold ? "Le dossier pourra de nouveau être proposé à la destruction." : "Un dossier gelé (litige, contrôle fiscal) n'est jamais proposé à la destruction."}
          onSubmit={async () => {
            const reason = doc.legalHold ? undefined : (document.getElementById("hr") as HTMLInputElement).value;
            await post(`/documents/${doc.id}/legal-hold`, { hold: !doc.legalHold, reason });
            await after(doc.legalHold ? "Dossier dégelé." : "Dossier gelé.")();
          }}>
          {!doc.legalHold && <Field label="Motif"><input id="hr" className="input" required autoFocus placeholder="Contrôle fiscal 2026" /></Field>}
        </FormModal>
      )}
      {dialog?.kind === "reject" && (
        <FormModal title="Refuser la demande" submitLabel="Refuser" onClose={() => setDialog(null)}
          onSubmit={async () => { await post(`/requests/${dialog.id}/reject`, { reason: (document.getElementById("rr") as HTMLInputElement).value }); await after("Demande refusée.")(); }}>
          <Field label="Motif"><input id="rr" className="input" required autoFocus /></Field>
        </FormModal>
      )}
    </div>
  );
}

function fmtValue(v: unknown) {
  if (v === undefined || v === null || v === "") return "—";
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "boolean") return v ? "Oui" : "Non";
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) return fmtDate(v);
  return String(v);
}

function WithdrawModal({ piece, docId, onClose, onDone }: { piece: Piece; docId: string; onClose: () => void; onDone: () => Promise<void> }) {
  const [toName, setToName] = useState("");
  const [toRelation, setToRelation] = useState("");
  return (
    <FormModal title={`Retirer : ${piece.label}`} submitLabel="Retirer la pièce" onClose={onClose}
      intro="La pièce quitte le dossier pour de bon. Une décharge signée est classée à sa place."
      onSubmit={async () => { await post(`/documents/${docId}/pieces/${piece.id}/withdraw`, { toName, toRelation }); await onDone(); }}>
      <Field label="Remise à"><input className="input" required autoFocus value={toName} onChange={(e) => setToName(e.target.value)} placeholder="Salma Bennani" /></Field>
      <Field label="Qualité"><input className="input" required value={toRelation} onChange={(e) => setToRelation(e.target.value)} placeholder="élève, mandataire…" /></Field>
    </FormModal>
  );
}

function MoveFolderModal({ doc, nodes, levels, onClose, onDone }: { doc: DocCard; nodes: TreeNode[]; levels: LevelType[]; onClose: () => void; onDone: () => Promise<void> }) {
  const holders = new Set(levels.filter((l) => l.canHoldDocuments).map((l) => l.id));
  const boxes = nodes.filter((n) => n.id !== doc.nodeId && n.status === "active" && n.kind !== "transit"
    && (holders.has(n.levelTypeId) || n.kind === "virtual") && (!n.organisationId || n.organisationId === doc.organisationId));
  const [to, setTo] = useState("");
  return (
    <FormModal title="Déplacer le dossier" submitLabel="Déplacer" onClose={onClose} intro="Seulement vers une boîte de la même société."
      onSubmit={async () => { await post(`/documents/${doc.id}/move`, { toNodeId: to }); await onDone(); }}>
      <Field label="Nouvelle boîte">
        <select className="input" required value={to} onChange={(e) => setTo(e.target.value)}>
          <option value="" disabled>{boxes.length ? "Choisir…" : "Aucune autre boîte pour cette société"}</option>
          {boxes.map((b) => <option key={b.id} value={b.id}>{b.cote}</option>)}
        </select>
      </Field>
    </FormModal>
  );
}
