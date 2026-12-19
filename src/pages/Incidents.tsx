import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Doc, get, Incident, LevelType, Organisation, post, TreeNode } from "../api";
import { canWrite, useAuth } from "../auth";
import { Chip, ErrorBox, Field, FormModal, Loading, Switch } from "../components/ui";
import { boxesOf, flatten, fmtDate, INCIDENT_STATUS, INCIDENT_TYPE, plural, useLoad } from "../lib";

const isOpen = (i: Incident) => i.status === "open" || i.status === "investigating";

/** Lost or damaged boxes and folders. Never deleted: an incident follows them until it is closed. */
export default function Incidents() {
  const { user } = useAuth();
  const writer = canWrite(user);
  const [params, setParams] = useSearchParams();
  const [showAll, setShowAll] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [resolving, setResolving] = useState<Incident | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reporting = params.get("signaler") !== null;

  const { data, error: loadError, loading, reload } = useLoad(async () => {
    const [incidents, docs, tree, levels, orgs] = await Promise.all([
      get<Incident[]>("/incidents"), get<Doc[]>("/documents"), get<TreeNode[]>("/nodes/tree"),
      get<LevelType[]>("/level-types"), get<Organisation[]>("/organisations"),
    ]);
    return { incidents, docs, nodes: flatten(tree), levels, orgs };
  }, [writer]);

  if (!writer) return <div className="page"><div className="card empty">Les incidents sont réservés aux archivistes et aux admins.</div></div>;
  if (loading && !data) return <div className="page"><Loading /></div>;
  if (!data) return <div className="page"><ErrorBox error={loadError} /></div>;

  const rows = data.incidents.filter((i) => showAll || isOpen(i));
  const openCount = data.incidents.filter(isOpen).length;

  const act = async (path: string, msg: string) => {
    setError(null);
    try { await post(path); setNotice(msg); reload(); } catch (e: any) { setError(e.message); }
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <p className="eyebrow">Archives physiques</p>
          <h1 className="title">Incidents</h1>
          <p className="muted" style={{ margin: "6px 0 0", fontSize: 14 }}>
            {openCount ? `${plural(openCount, "incident ouvert", "incidents ouverts")}.` : "Aucun incident ouvert."} Une boîte ou un dossier n'est jamais supprimé : il garde son historique.
          </p>
        </div>
        <button className="btn primary" onClick={() => setParams({ signaler: "" })}>Signaler un incident</button>
      </div>
      {notice && <div className="notice" role="status" style={{ marginBottom: 16 }}>{notice}</div>}
      <ErrorBox error={error} />

      <div className="tabs" role="tablist" style={{ maxWidth: 360 }}>
        <button role="tab" aria-selected={!showAll} onClick={() => setShowAll(false)}>Ouverts ({openCount})</button>
        <button role="tab" aria-selected={showAll} onClick={() => setShowAll(true)}>Tous ({data.incidents.length})</button>
      </div>

      <section className="card flush">
        {rows.length === 0 ? <div className="empty">{showAll ? "Aucun incident." : "Aucun incident ouvert."}</div> : (
          <div className="scroll-x">
            <table className="t">
              <thead><tr><th>Incident</th><th>Concerne</th><th>Description</th><th>Signalé</th><th>Statut</th><th>Société</th><th /></tr></thead>
              <tbody>
                {rows.map((i) => {
                  const st = INCIDENT_STATUS[i.status];
                  return (
                    <tr key={i.id}>
                      <th scope="row">{INCIDENT_TYPE[i.type] ?? i.type}</th>
                      <td className="mono s13">
                        {i.documentId ? <Link to={`/dossiers/${i.documentId}`}>Dossier {i.documentCote}</Link>
                          : <Link to={`/salles?q=${encodeURIComponent(i.boxCote ?? "")}`}>Boîte {i.boxCote}</Link>}
                      </td>
                      <td className="s13" style={{ maxWidth: 280 }}>{i.description}</td>
                      <td>{fmtDate(i.reportedAt)}</td>
                      <td><Chip bg={st.bg} fg={st.fg}>{st.label}</Chip></td>
                      <td className="s13">{i.clientNotifiedAt ? `Prévenue le ${fmtDate(i.clientNotifiedAt)}` : <span className="muted">Pas encore prévenue</span>}</td>
                      <td>
                        {isOpen(i) && (
                          <div className="actions" style={{ justifyContent: "flex-end", flexWrap: "nowrap" }}>
                            {i.status === "open" && <button className="btn sm" onClick={() => act(`/incidents/${i.id}/investigate`, "Recherche commencée.")}>Rechercher</button>}
                            {!i.clientNotifiedAt && <button className="btn sm" onClick={() => act(`/incidents/${i.id}/notify-client`, "Société prévenue : la date est enregistrée.")}>Société prévenue</button>}
                            <button className="btn sm primary" onClick={() => setResolving(i)}>Clore</button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {reporting && <ReportModal data={data} preset={params.get("signaler") ?? ""} onClose={() => setParams({})}
        onDone={(msg) => { setNotice(msg); reload(); }} />}
      {resolving && <ResolveModal incident={resolving} onClose={() => setResolving(null)} onDone={(msg) => { setNotice(msg); reload(); }} />}
    </div>
  );
}

/** preset: "doc:<id>" or "box:<id>" when opened from a folder or a box. */
function ReportModal({ data, preset, onClose, onDone }: {
  data: { docs: Doc[]; nodes: TreeNode[]; levels: LevelType[] }; preset: string; onClose: () => void; onDone: (m: string) => void;
}) {
  const [kind, setKind] = useState<"box" | "doc">(preset.startsWith("box:") ? "box" : "doc");
  const holders = new Set(data.levels.filter((l) => l.canHoldDocuments).map((l) => l.id));
  const boxes = boxesOf(data.nodes, holders).filter((b) => b.status === "active" || b.status === "damaged");
  const docs = data.docs.filter((d) => d.status === "in_place" || d.status === "damaged");
  const presetCote = preset.startsWith("doc:") ? data.docs.find((d) => d.id === preset.slice(4))?.cote
    : preset.startsWith("box:") ? data.nodes.find((n) => n.id === preset.slice(4))?.cote : "";
  const [cote, setCote] = useState(presetCote ?? "");
  const [type, setType] = useState("lost");
  const [description, setDescription] = useState("");

  return (
    <FormModal title="Signaler un incident" submitLabel="Signaler" onClose={onClose}
      intro="La boîte ou le dossier est marqué perdu ou abîmé jusqu'à la clôture de l'incident."
      onSubmit={async () => {
        const target = kind === "box" ? boxes.find((b) => b.cote === cote.trim()) : docs.find((d) => d.cote === cote.trim());
        if (!target) throw new Error(`Aucun${kind === "box" ? "e boîte" : " dossier"} en place avec la cote ${cote}`);
        await post("/incidents", { type, description, ...(kind === "box" ? { nodeId: target.id } : { documentId: target.id }) });
        onDone(`Incident signalé sur ${cote}.`);
      }}>
      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={kind === "doc"} onClick={() => { setKind("doc"); setCote(""); }}>Un dossier</button>
        <button type="button" role="tab" aria-selected={kind === "box"} onClick={() => { setKind("box"); setCote(""); }}>Une boîte entière</button>
      </div>
      <Field label={kind === "box" ? "Cote de la boîte" : "Cote du dossier"}>
        <input className="input mono" required list="incident-targets" value={cote} onChange={(e) => setCote(e.target.value)} placeholder={kind === "box" ? "S1-E05-B03" : "NV-INS-2025-152"} />
        <datalist id="incident-targets">
          {(kind === "box" ? boxes.map((b) => b.cote) : docs.map((d) => d.cote)).map((c) => <option key={c} value={c} />)}
        </datalist>
      </Field>
      <Field label="Type">
        <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
          {Object.entries(INCIDENT_TYPE).filter(([k]) => k !== "found_again").map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </Field>
      <Field label="Ce qui s'est passé"><textarea className="input" required rows={3} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
    </FormModal>
  );
}

function ResolveModal({ incident, onClose, onDone }: { incident: Incident; onClose: () => void; onDone: (m: string) => void }) {
  const [restored, setRestored] = useState(true);
  const [resolution, setResolution] = useState("");
  const target = incident.boxCote ? `la boîte ${incident.boxCote}` : `le dossier ${incident.documentCote}`;
  return (
    <FormModal title="Clore l'incident" submitLabel="Clore" onClose={onClose}
      intro={restored ? `${target[0]!.toUpperCase()}${target.slice(1)} est remis en service.` : `${target[0]!.toUpperCase()}${target.slice(1)} reste marqué perdu ou abîmé, définitivement.`}
      onSubmit={async () => {
        await post(`/incidents/${incident.id}/resolve`, { resolution, restored });
        onDone(restored ? "Incident résolu : remis en service." : "Incident clos sans solution.");
      }}>
      <Switch on={restored} onToggle={() => setRestored(!restored)} label="Remis en service" onText="Retrouvé ou réparé : remis en service" offText="Perdu ou détruit pour de bon" />
      <Field label="Ce qui a été fait"><input className="input" required value={resolution} onChange={(e) => setResolution(e.target.value)} placeholder={restored ? "Retrouvée sur l'étagère E07" : "Recherches sans résultat"} /></Field>
    </FormModal>
  );
}
