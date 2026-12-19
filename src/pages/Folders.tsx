import { useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ClassNode, Doc, DocType, DocTypeFull, get, LevelType, MetadataField, Organisation, post, TreeNode } from "../api";
import { flattenPlan } from "./Classification";
import { canWrite, useAuth } from "../auth";
import { Chip, ErrorBox, Field, FormModal, Loading } from "../components/ui";
import { DOC_STATUS, flatten, orgColors, plural, useLoad } from "../lib";

/** List of folders with filters, and creation of a new folder. */
export default function Folders() {
  const { user } = useAuth();
  const writer = canWrite(user);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState("");
  const [org, setOrg] = useState("");
  const [onlyIncomplete, setOnlyIncomplete] = useState(false);
  const creating = params.get("nouveau") === "1";
  const created = useRef<string | null>(null); // the dialog closes after onDone: go to the new folder, not back to the list

  const { data, error, loading } = useLoad(async () => {
    const [docs, orgs, types, tree, levels] = await Promise.all([
      get<Doc[]>("/documents"), get<Organisation[]>("/organisations"), get<DocType[]>("/document-types"),
      get<TreeNode[]>("/nodes/tree"), get<LevelType[]>("/level-types"),
    ]);
    return { docs, orgs, types, nodes: flatten(tree), levels };
  });

  const rows = useMemo(() => {
    if (!data) return [];
    const needle = q.trim().toLowerCase();
    return data.docs.filter((d) =>
      (!org || d.organisationId === org) && (!onlyIncomplete || !d.isComplete) &&
      (!needle || [d.cote, d.title, d.series, ...Object.values(d.metadata).map(String)].some((v) => v?.toLowerCase().includes(needle))));
  }, [data, q, org, onlyIncomplete]);

  if (loading && !data) return <div className="page"><Loading /></div>;
  if (!data) return <div className="page"><ErrorBox error={error} /></div>;
  const color = orgColors(data.orgs);
  const typeName = new Map(data.types.map((t) => [t.id, t.name]));
  const nodeById = new Map(data.nodes.map((n) => [n.id, n]));

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <p className="eyebrow">Archives physiques</p>
          <h1 className="title">Dossiers</h1>
        </div>
        {writer && <button className="btn primary" onClick={() => setParams({ nouveau: "1" })}>Nouveau dossier</button>}
      </div>

      <div className="actions" style={{ marginBottom: 16, gap: 12 }}>
        <input type="search" className="input" style={{ width: 300, maxWidth: "100%" }} placeholder="Cote, titre, série ou métadonnée…" value={q}
          onChange={(e) => setQ(e.target.value)} aria-label="Rechercher un dossier" />
        <select className="input" style={{ width: "auto" }} value={org} onChange={(e) => setOrg(e.target.value)} aria-label="Société">
          <option value="">Toutes les sociétés</option>
          {data.orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
        <label className="s13" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <input type="checkbox" checked={onlyIncomplete} onChange={(e) => setOnlyIncomplete(e.target.checked)} /> Incomplets seulement
        </label>
        <span className="s13 muted" style={{ marginLeft: "auto" }}>{plural(rows.length, "dossier")}</span>
      </div>

      <section className="card flush">
        {rows.length === 0 ? <div className="empty">Aucun dossier ne correspond.</div> : (
          <div className="scroll-x">
            <table className="t">
              <thead><tr><th>Cote</th><th>Titre</th><th>Société</th><th>Type</th><th>Boîte</th><th>Pièces</th><th>Statut</th></tr></thead>
              <tbody>
                {rows.map((d) => {
                  const c = color(d.organisationId);
                  const st = DOC_STATUS[d.status];
                  return (
                    <tr key={d.id} className="clickable" onClick={() => navigate(`/dossiers/${d.id}`)}>
                      <th scope="row" className="mono s13"><a href={`/dossiers/${d.id}`} onClick={(e) => e.preventDefault()}>{d.cote}</a></th>
                      <td>{d.title ?? <span className="muted">—</span>}</td>
                      <td><Chip bg={c.bg} fg={c.fg}>{c.name}</Chip></td>
                      <td>{typeName.get(d.documentTypeId)}</td>
                      <td className="mono s13">{nodeById.get(d.nodeId)?.cote}</td>
                      <td>{d.isComplete ? <Chip bg="#DCFCE7" fg="#166534">Complet</Chip> : <Chip bg="#FEF3C7" fg="#92400E">Incomplet</Chip>}</td>
                      <td>
                        <Chip bg={st.bg} fg={st.fg}>{st.label}</Chip>
                        {d.legalHold && <> <Chip bg="#E0E7FF" fg="#3730A3">Gelé</Chip></>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {creating && (
        <NewFolderModal orgs={data.orgs.filter((o) => o.status === "active")} types={data.types} nodes={data.nodes} levels={data.levels}
          onClose={() => (created.current ? navigate(`/dossiers/${created.current}`) : setParams({}))}
          onDone={(id) => { created.current = id; }} />
      )}
    </div>
  );
}

function NewFolderModal({ orgs, types, nodes, levels, onClose, onDone }: {
  orgs: Organisation[]; types: DocType[]; nodes: TreeNode[]; levels: LevelType[]; onClose: () => void; onDone: (id: string) => void;
}) {
  const [f, setF] = useState({ organisationId: orgs[0]?.id ?? "", documentTypeId: types[0]?.id ?? "", nodeId: "", classificationId: "", cote: "", series: "", number: "", title: "", documentDate: "" });
  const plan = useLoad(() => (f.organisationId ? get<ClassNode[]>(`/classification?organisationId=${f.organisationId}`) : Promise.resolve([])), [f.organisationId]);
  const [meta, setMeta] = useState<Record<string, unknown>>({});
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const type = useLoad(() => (f.documentTypeId ? get<DocTypeFull>(`/document-types/${f.documentTypeId}`) : Promise.resolve(null)), [f.documentTypeId]);
  const holders = new Set(levels.filter((l) => l.canHoldDocuments).map((l) => l.id));
  const boxes = nodes.filter((n) => n.status === "active" && n.kind !== "transit" && (holders.has(n.levelTypeId) || n.kind === "virtual")
    && (!n.organisationId || n.organisationId === f.organisationId));

  return (
    <FormModal title="Nouveau dossier" submitLabel="Créer le dossier" onClose={onClose}
      intro="Une ligne de suivi est ouverte pour chaque pièce attendue par le type de dossier."
      onSubmit={async () => {
        const doc = await post<{ id: string }>("/documents", {
          organisationId: f.organisationId, documentTypeId: f.documentTypeId, nodeId: f.nodeId, cote: f.cote,
          classificationId: f.classificationId || undefined,
          series: f.series || undefined, number: f.number ? Number(f.number) : undefined, title: f.title || undefined,
          documentDate: f.documentDate || undefined, metadata: meta,
        });
        onDone(doc.id);
      }}>
      <div className="form-grid">
        <Field label="Société">
          <select className="input" required value={f.organisationId} onChange={(e) => setF({ ...f, organisationId: e.target.value, nodeId: "", classificationId: "" })}>
            {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </Field>
        <Field label="Type de dossier">
          <select className="input" required value={f.documentTypeId} onChange={(e) => { setF({ ...f, documentTypeId: e.target.value }); setMeta({}); }}>
            {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </Field>
        <Field label="Boîte" className="full">
          <select className="input" required value={f.nodeId} onChange={set("nodeId")}>
            <option value="" disabled>{boxes.length ? "Choisir…" : "Aucune boîte pour cette société"}</option>
            {boxes.map((b) => <option key={b.id} value={b.id}>{b.cote}{b.kind === "virtual" ? " (boîte virtuelle)" : ""}</option>)}
          </select>
        </Field>
        <Field label="Plan de classement (facultatif)" className="full">
          <select className="input" value={f.classificationId} onChange={set("classificationId")}>
            <option value="">{plan.data?.length ? "—" : "Pas de plan pour cette société"}</option>
            {flattenPlan(plan.data ?? []).map((n) => <option key={n.id} value={n.id}>{"\u00a0\u00a0".repeat(n.depth)}{n.code} · {n.label}</option>)}
          </select>
        </Field>
        <Field label="Cote"><input className="input mono" required value={f.cote} onChange={set("cote")} placeholder="NV-INS-2025-152" /></Field>
        <Field label="Titre"><input className="input" value={f.title} onChange={set("title")} placeholder="Inscription n° 152" /></Field>
        <Field label="Série"><input className="input" value={f.series} onChange={set("series")} placeholder="INSCRIPTIONS-2025" /></Field>
        <Field label="Numéro"><input className="input" type="number" min={1} value={f.number} onChange={set("number")} /></Field>
        <Field label="Date du document (calcule la conservation)" className="full"><input className="input" type="date" value={f.documentDate} onChange={set("documentDate")} /></Field>
        {type.data?.fields.map((field) => (
          <MetaInput key={field.id} field={field} value={meta[field.key]} onChange={(v) => setMeta({ ...meta, [field.key]: v })} />
        ))}
      </div>
    </FormModal>
  );
}

/** One input per custom field of the type, with the right control for its data type. */
export function MetaInput({ field, value, onChange }: { field: MetadataField; value: unknown; onChange: (v: unknown) => void }) {
  const label = field.label + (field.required ? "" : " (facultatif)");
  const clear = (v: unknown) => onChange(v === "" ? undefined : v);
  switch (field.dataType) {
    case "select":
      return <Field label={label}><select className="input" required={field.required} value={(value as string) ?? ""} onChange={(e) => clear(e.target.value)}>
        <option value="">—</option>{field.options?.map((o) => <option key={o}>{o}</option>)}</select></Field>;
    case "multiselect":
      return <Field label={label} className="full"><select className="input" multiple style={{ height: 96 }} value={(value as string[]) ?? []}
        onChange={(e) => clear(Array.from(e.target.selectedOptions, (o) => o.value))}>{field.options?.map((o) => <option key={o}>{o}</option>)}</select></Field>;
    case "boolean":
      return <Field label={label}><select className="input" value={value === undefined ? "" : String(value)} onChange={(e) => clear(e.target.value === "" ? "" : e.target.value === "true")}>
        <option value="">—</option><option value="true">Oui</option><option value="false">Non</option></select></Field>;
    case "number":
      return <Field label={label}><input className="input" type="number" required={field.required} value={(value as number) ?? ""} onChange={(e) => clear(e.target.value === "" ? "" : Number(e.target.value))} /></Field>;
    case "date":
      return <Field label={label}><input className="input" type="date" required={field.required} value={(value as string) ?? ""} onChange={(e) => clear(e.target.value)} /></Field>;
    default:
      return <Field label={label}><input className="input" required={field.required} value={(value as string) ?? ""} onChange={(e) => clear(e.target.value)} /></Field>;
  }
}
