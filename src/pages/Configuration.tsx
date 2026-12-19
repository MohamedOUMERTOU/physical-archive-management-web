import { useState } from "react";
import { Doc, DocType, DocTypeFull, FieldType, get, patch, post } from "../api";
import { useAuth } from "../auth";
import { ErrorBox, Field, Loading, Switch } from "../components/ui";
import { FINAL_ACTION, plural, useLoad } from "../lib";

const FIELD_TYPE: Record<FieldType, string> = { text: "Texte", number: "Nombre", date: "Date", boolean: "Oui / non", select: "Liste", multiselect: "Liste (plusieurs)" };

/** Document types: their metadata fields, expected pieces and retention rule. */
export default function Configuration() {
  const { user } = useAuth();
  const admin = user?.role === "admin";
  const [selected, setSelected] = useState<string | "new" | null>(null);
  const [editing, setEditing] = useState(false);

  const list = useLoad(async () => {
    const [types, docs] = await Promise.all([get<DocType[]>("/document-types"), get<Doc[]>("/documents")]);
    return { types, docs };
  });
  const current = selected ?? list.data?.types[0]?.id ?? (admin ? "new" : null);
  const full = useLoad(() => (current && current !== "new" ? get<DocTypeFull>(`/document-types/${current}`) : Promise.resolve(null)), [current]);

  if (list.loading && !list.data) return <div className="page"><Loading /></div>;
  if (!list.data) return <div className="page"><ErrorBox error={list.error} /></div>;

  return (
    <div className="page" style={{ paddingTop: 24, display: "flex", flexWrap: "wrap", gap: 24, alignItems: "flex-start" }}>
      <aside style={{ flex: "1 1 220px", maxWidth: 260, minWidth: 0 }}>
        <h2 className="small muted" style={{ margin: "0 0 10px", fontWeight: 600 }}>Types de dossiers</h2>
        <div className="stack" style={{ gap: 4 }}>
          {list.data.types.map((t) => (
            <button key={t.id} type="button" onClick={() => { setSelected(t.id); setEditing(false); }} aria-current={current === t.id}
              style={{ textAlign: "left", padding: "11px 12px", borderRadius: 8, fontSize: 14, cursor: "pointer", color: current === t.id ? "#0F172A" : "#334155",
                fontWeight: current === t.id ? 600 : 400, background: current === t.id ? "#fff" : "transparent", border: current === t.id ? "1px solid #CBD5E1" : "1px solid transparent" }}>
              {t.name}
            </button>
          ))}
        </div>
        {admin && <button type="button" className="btn dashed" style={{ marginTop: 12, width: "100%" }} onClick={() => { setSelected("new"); setEditing(false); }}>+ Nouveau type</button>}
      </aside>

      <main style={{ flex: "999 1 640px", minWidth: 0 }} className="stack">
        {current === "new" ? (
          <TypeEditor onSaved={(id) => { list.reload(); setSelected(id); }} />
        ) : !current ? (
          <div className="card empty">Aucun type de dossier. Un admin peut en créer un.</div>
        ) : full.data && editing ? (
          <TypeEditor key={full.data.id} initial={full.data} used={list.data.docs.filter((d) => d.documentTypeId === current).length}
            onCancel={() => setEditing(false)} onSaved={() => { setEditing(false); list.reload(); full.reload(); }} />
        ) : full.data ? (
          <TypeView type={full.data} used={list.data.docs.filter((d) => d.documentTypeId === current).length} onEdit={admin ? () => setEditing(true) : undefined} />
        ) : full.error ? <ErrorBox error={full.error} /> : <Loading />}
      </main>
    </div>
  );
}

function TypeView({ type, used, onEdit }: { type: DocTypeFull; used: number; onEdit?: () => void }) {
  return (
    <>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <p className="eyebrow">Configuration</p>
          <h1 className="title">Type de dossier : {type.name}</h1>
          <p className="muted" style={{ margin: "6px 0 0", fontSize: 14 }}>
            Utilisé par {plural(used, "dossier")}.{type.description ? ` ${type.description}` : ""}
          </p>
        </div>
        {onEdit && <button className="btn" onClick={onEdit}>Modifier</button>}
      </div>

      <section className="card flush">
        <div className="card-head"><div><h2>Champs de métadonnées</h2><p className="s13 muted" style={{ margin: "2px 0 0" }}>Ce qu'on saisit pour chaque dossier de ce type.</p></div></div>
        {type.fields.length === 0 ? <div className="empty">Aucun champ.</div> : (
          <div className="scroll-x">
            <table className="t">
              <thead><tr><th style={{ width: "30%" }}>Libellé</th><th style={{ width: "22%" }}>Clé</th><th style={{ width: "20%" }}>Type</th><th style={{ width: "16%" }}>Obligatoire</th><th style={{ width: "12%" }}>Recherche</th></tr></thead>
              <tbody>
                {type.fields.map((f) => (
                  <tr key={f.id}>
                    <th scope="row">{f.label}</th>
                    <td className="mono s13 muted">{f.key}</td>
                    <td>{FIELD_TYPE[f.dataType]}{f.options?.length ? ` : ${f.options.slice(0, 3).join(", ")}${f.options.length > 3 ? "…" : ""}` : ""}</td>
                    <td style={f.required ? { color: "#166534", fontWeight: 500 } : { color: "#475569" }}>{f.required ? "Oui" : "Non"}</td>
                    <td>{f.searchable ? "Oui" : "Non"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card">
        <h2>Pièces attendues</h2>
        <p className="s13 muted" style={{ margin: "2px 0 12px" }}>Un dossier est complet quand toutes les pièces obligatoires sont classées.</p>
        <div className="stack" style={{ gap: 8 }}>
          {type.requiredPieces.length === 0 && <span className="muted s13">Aucune pièce attendue.</span>}
          {type.requiredPieces.map((p) => (
            <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 12px", border: "1px solid #E2E8F0", borderRadius: 8 }}>
              <span style={{ flex: 1, fontSize: 14 }}>{p.label}</span>
              <span className="s13" style={{ color: p.mandatory ? "#1E40AF" : "#475569", fontWeight: 500 }}>{p.mandatory ? "Obligatoire" : "Facultative"}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>Conservation</h2>
        <p className="s13 muted" style={{ margin: "2px 0 12px" }}>Sert à proposer les lots de destruction. Un dossier gelé n'est jamais proposé.</p>
        {type.retention ? (
          <p style={{ margin: 0, fontSize: 14 }}>
            {type.retention.finalAction === "keep_forever" ? "Conservation définitive" : `${type.retention.keepYears} ans à partir de la date du document, ${FINAL_ACTION[type.retention.finalAction]}`}
            {type.retention.legalBasis ? ` · ${type.retention.legalBasis}` : ""}
          </p>
        ) : <p className="muted" style={{ margin: 0, fontSize: 14 }}>Pas de règle : ces dossiers ne sont jamais proposés à la destruction.</p>}
      </section>
    </>
  );
}

type FieldDraft = { id?: string; label: string; key: string; dataType: FieldType; required: boolean; searchable: boolean; options: string };
type PieceDraft = { id?: string; label: string; mandatory: boolean };
const slugKey = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/^(\d)/, "f_$1");

/**
 * Creates a type, or changes one (initial given). On a type in use, the API protects the folders:
 * a field keeps its key and data type, a piece already tracked in a folder cannot be removed,
 * a new piece is added as missing to the existing folders, retention ends are recomputed.
 */
function TypeEditor({ initial, used = 0, onSaved, onCancel }: { initial?: DocTypeFull; used?: number; onSaved: (id: string) => void; onCancel?: () => void }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [fields, setFields] = useState<FieldDraft[]>(initial
    ? initial.fields.map((f) => ({ id: f.id, label: f.label, key: f.key, dataType: f.dataType, required: f.required, searchable: f.searchable, options: (f.options ?? []).join(", ") }))
    : [{ label: "", key: "", dataType: "text", required: true, searchable: true, options: "" }]);
  const [pieces, setPieces] = useState<PieceDraft[]>(initial ? initial.requiredPieces.map((p) => ({ id: p.id, label: p.label, mandatory: p.mandatory })) : []);
  const [newPiece, setNewPiece] = useState("");
  const [retention, setRetention] = useState(initial
    ? { enabled: !!initial.retention, keepYears: String(initial.retention?.keepYears ?? 10), finalAction: initial.retention?.finalAction ?? "review", legalBasis: initial.retention?.legalBasis ?? "" }
    : { enabled: true, keepYears: "10", finalAction: "review", legalBasis: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const setField = (i: number, patch: Partial<FieldDraft>) => setFields(fields.map((f, j) => (j === i ? { ...f, ...patch } : f)));

  const save = async () => {
    setBusy(true); setError(null);
    try {
      const body = {
        name, description: description || undefined,
        fields: fields.filter((f) => f.label.trim()).map((f) => ({
          id: f.id, key: f.key || slugKey(f.label), label: f.label.trim(), dataType: f.dataType, required: f.required, searchable: f.searchable,
          options: f.dataType === "select" || f.dataType === "multiselect" ? f.options.split(",").map((o) => o.trim()).filter(Boolean) : undefined,
        })),
        requiredPieces: pieces,
        retention: retention.enabled ? { keepYears: Number(retention.keepYears), finalAction: retention.finalAction, legalBasis: retention.legalBasis || undefined } : null,
      };
      const t = initial
        ? await patch<{ id: string }>(`/document-types/${initial.id}`, body)
        : await post<{ id: string }>("/document-types", { ...body, retention: body.retention ?? undefined });
      onSaved(t.id);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <p className="eyebrow">Configuration</p>
          <h1 className="title">{initial ? `Modifier : ${initial.name}` : "Nouveau type de dossier"}</h1>
          {initial && used > 0 && (
            <p className="muted" style={{ margin: "6px 0 0", fontSize: 14, maxWidth: 640, lineHeight: 1.5 }}>
              {plural(used, "dossier")} {used > 1 ? "utilisent" : "utilise"} ce type : une nouvelle pièce leur est ajoutée comme manquante, et leur date de fin de conservation est recalculée.
              La clé et le type d'un champ existant ne changent pas.
            </p>
          )}
        </div>
        <div className="actions">
          {onCancel && <button className="btn" onClick={onCancel}>Annuler</button>}
          <button className="btn primary" onClick={save} disabled={busy || !name.trim()}>{busy ? "…" : "Enregistrer"}</button>
        </div>
      </div>
      <ErrorBox error={error} />

      <section className="card form-grid">
        <Field label="Nom"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Inscription" /></Field>
        <Field label="Description (facultative)"><input className="input" value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
      </section>

      <section className="card flush">
        <div className="card-head">
          <div><h2>Champs de métadonnées</h2><p className="s13 muted" style={{ margin: "2px 0 0" }}>Ce qu'on saisit pour chaque dossier de ce type.</p></div>
          <button type="button" className="btn sm" onClick={() => setFields([...fields, { label: "", key: "", dataType: "text", required: false, searchable: true, options: "" }])}>+ Ajouter un champ</button>
        </div>
        <div className="scroll-x">
          <table className="t">
            <thead><tr><th style={{ width: "28%" }}>Libellé</th><th style={{ width: "20%" }}>Clé</th><th style={{ width: "26%" }}>Type</th><th>Obligatoire</th><th>Recherche</th><th aria-label="Supprimer" /></tr></thead>
            <tbody>
              {fields.map((f, i) => (
                <tr key={i}>
                  <td><input className="input" aria-label="Libellé" value={f.label} onChange={(e) => setField(i, { label: e.target.value })} placeholder="Nom de l'élève" /></td>
                  <td><input className="input mono" aria-label="Clé" value={f.key || slugKey(f.label)} readOnly={!!f.id} title={f.id ? "La clé d'un champ existant ne change pas" : undefined}
                    style={f.id ? { background: "#F8FAFC", color: "#475569" } : undefined} onChange={(e) => setField(i, { key: e.target.value })} /></td>
                  <td>
                    <select className="input" aria-label="Type" value={f.dataType} disabled={!!f.id} onChange={(e) => setField(i, { dataType: e.target.value as FieldType })}>
                      {Object.entries(FIELD_TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                    {(f.dataType === "select" || f.dataType === "multiselect") &&
                      <input className="input" style={{ marginTop: 6 }} aria-label="Choix" value={f.options} onChange={(e) => setField(i, { options: e.target.value })} placeholder="Choix séparés par des virgules" />}
                  </td>
                  <td><input type="checkbox" aria-label="Obligatoire" checked={f.required} onChange={(e) => setField(i, { required: e.target.checked })} /></td>
                  <td><input type="checkbox" aria-label="Recherche" checked={f.searchable} onChange={(e) => setField(i, { searchable: e.target.checked })} /></td>
                  <td><button type="button" className="btn sm" aria-label="Supprimer le champ" onClick={() => setFields(fields.filter((_, j) => j !== i))}>✕</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2>Pièces attendues</h2>
        <p className="s13 muted" style={{ margin: "2px 0 12px" }}>Un dossier est complet quand toutes les pièces obligatoires sont classées.</p>
        <div className="stack" style={{ gap: 8 }}>
          {pieces.map((p, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "0 12px", border: "1px solid #E2E8F0", borderRadius: 8 }}>
              <span style={{ flex: 1, fontSize: 14 }}>{p.label}</span>
              <Switch on={p.mandatory} label={`${p.label} obligatoire`} onText="Obligatoire" offText="Facultative"
                onToggle={() => setPieces(pieces.map((x, j) => (j === i ? { ...x, mandatory: !x.mandatory } : x)))} />
              <button type="button" className="btn sm" aria-label={`Retirer ${p.label}`} onClick={() => setPieces(pieces.filter((_, j) => j !== i))}>✕</button>
            </div>
          ))}
          <form className="actions" onSubmit={(e) => { e.preventDefault(); if (newPiece.trim()) { setPieces([...pieces, { label: newPiece.trim(), mandatory: true }]); setNewPiece(""); } }}>
            <input className="input" style={{ flex: 1 }} value={newPiece} onChange={(e) => setNewPiece(e.target.value)} placeholder="Acte de naissance" aria-label="Nouvelle pièce" />
            <button className="btn">+ Ajouter une pièce</button>
          </form>
        </div>
      </section>

      <section className="card" style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "flex-end" }}>
        <div style={{ flex: "1 1 100%" }}>
          <h2>Conservation</h2>
          <p className="s13 muted" style={{ margin: "2px 0 0" }}>Compté à partir de la date du document. Sert à proposer les lots de destruction.</p>
          <label className="s13" style={{ display: "inline-flex", gap: 8, alignItems: "center", marginTop: 10 }}>
            <input type="checkbox" checked={retention.enabled} onChange={(e) => setRetention({ ...retention, enabled: e.target.checked })} /> Ce type a une durée de conservation
          </label>
        </div>
        {retention.enabled && <>
          <Field label="Durée (ans)"><input className="input" type="number" min={1} style={{ width: 140 }} value={retention.keepYears} onChange={(e) => setRetention({ ...retention, keepYears: e.target.value })} /></Field>
          <Field label="À la fin">
            <select className="input" style={{ width: 260 }} value={retention.finalAction} onChange={(e) => setRetention({ ...retention, finalAction: e.target.value })}>
              <option value="review">Tri, puis destruction ou garde</option>
              <option value="destroy">Destruction</option>
              <option value="keep_forever">Conservation définitive</option>
            </select>
          </Field>
          <Field label="Base légale (facultative)"><input className="input" style={{ width: 260 }} value={retention.legalBasis} onChange={(e) => setRetention({ ...retention, legalBasis: e.target.value })} /></Field>
        </>}
      </section>
    </>
  );
}
