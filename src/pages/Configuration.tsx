import { ReactNode, useEffect, useId, useState } from "react";
import { notify } from "../components/toast";
import { del, Doc, DocTypeFull, FieldType, get, patch, post } from "../api";
import { useAuth } from "../auth";
import { ErrorBox, Field, FormModal, IconAction, IconActionBlocked, Loading, Switch } from "../components/ui";
import { FINAL_ACTION, plural, useLoad } from "../lib";

const FIELD_TYPE: Record<FieldType, string> = { text: "Texte", number: "Nombre", date: "Date", boolean: "Oui / non", select: "Liste", multiselect: "Liste (plusieurs)" };

/** Document types as a table (fields, pieces, retention, folders), with edit and delete; the chosen type's details below. */
export default function Configuration() {
  const { user } = useAuth();
  const admin = user?.role === "admin";
  const [selected, setSelected] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<DocTypeFull | null>(null);
  const setNotice = notify;

  const list = useLoad(async () => {
    const [types, docs] = await Promise.all([get<{ id: string; name: string }[]>("/document-types"), get<Doc[]>("/documents")]);
    const full = await Promise.all(types.map((t) => get<DocTypeFull>(`/document-types/${t.id}`)));
    full.sort((x, y) => x.name.localeCompare(y.name, "fr"));
    const used = new Map<string, number>();
    for (const d of docs) used.set(d.documentTypeId, (used.get(d.documentTypeId) ?? 0) + 1);
    return { types: full, used };
  });

  if (list.loading && !list.data) return <div className="page"><Loading /></div>;
  if (!list.data) return <div className="page"><ErrorBox error={list.error} /></div>;
  const { types, used } = list.data;
  const current = types.find((t) => t.id === selected) ?? types[0] ?? null;

  return (
    <div className="page stack" style={{ paddingTop: 24 }}>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="title">Types de dossiers</h1>
          <p className="muted" style={{ margin: "6px 0 0", fontSize: 14 }}>Pour chaque type : les champs à saisir, les pièces attendues et la durée de conservation.</p>
        </div>
        {admin && <button type="button" className="btn primary" onClick={() => setCreating(true)}>+ Nouveau type de dossier</button>}
      </div>

      <div className="types-layout">
        <section className="card flush types-list" aria-label="Types de dossiers">
          {types.length === 0 ? (
            <div className="empty">Aucun type de dossier pour l'instant.{admin ? " Cliquez sur « + Nouveau type de dossier » pour créer le premier." : " Un admin peut en créer un."}</div>
          ) : (
            <table className="t">
              <thead><tr><th>Type de dossier</th>{admin && <th style={{ width: 92, textAlign: "right" }}>Actions</th>}</tr></thead>
              <tbody>
                {types.map((t) => {
                  const n = used.get(t.id) ?? 0;
                  const on = t.id === current?.id;
                  return (
                    <tr key={t.id} aria-selected={on} className={on ? "row-on" : undefined}>
                      <th scope="row">
                        <button type="button" className="tree-name" style={{ fontWeight: 600 }} aria-current={on} onClick={() => { if (t.id !== current?.id) setEditingId(null); setSelected(t.id); }}>{t.name}</button>
                      </th>
                      {admin && (
                        <td><span className="icon-actions" style={{ justifyContent: "flex-end" }}>
                          <IconAction icon="edit" tone="edit" tip={`Modifier ${t.name}`} onClick={() => { setSelected(t.id); setEditingId(t.id); }} />
                          {n === 0
                            ? <IconAction icon="trash" tone="danger" tip={`Supprimer ${t.name}`} onClick={() => setDeleting(t)} />
                            : <IconActionBlocked icon="trash" reason={`« ${t.name} » est utilisé par ${plural(n, "dossier")} : il ne peut pas être supprimé.`} />}
                        </span></td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>

        <div className="types-detail stack">
          {current && editingId === current.id
            ? <TypeEditor key={`edit-${current.id}`} inline initial={current} used={used.get(current.id) ?? 0}
                onCancel={() => setEditingId(null)} onSaved={() => { setEditingId(null); setNotice("Type de dossier modifié."); list.reload(); }} />
            : current
            ? <TypeView key={current.id} type={current} used={used.get(current.id) ?? 0} onEdit={admin ? () => setEditingId(current.id) : undefined} />
            : <div className="card empty">Choisissez un type à gauche pour voir ses champs, ses pièces et sa conservation.</div>}
        </div>
      </div>

      {creating && <NewType onClose={() => setCreating(false)}
        onCreated={(id) => { setNotice("Type de dossier créé. Ajoutez maintenant ses champs, ses pièces et sa conservation."); list.reload(); setSelected(id); setEditingId(id); }} />}
      {deleting && (
        <FormModal title={`Supprimer « ${deleting.name} » ?`} submitLabel="Supprimer" danger onClose={() => setDeleting(null)}
          intro={<>Ses {plural(deleting.fields.length, "champ")}, ses {plural(deleting.requiredPieces.length, "pièce attendue", "pièces attendues")} et sa règle de conservation seront supprimés. Aucun dossier n'utilise ce type.</>}
          onSubmit={async () => {
            await del(`/document-types/${deleting.id}`).catch((e: any) => { throw new Error(/in use/i.test(e.message) ? "Ce type est utilisé par des dossiers : il ne peut pas être supprimé." : e.message); });
            if (selected === deleting.id) setSelected(null);
            setNotice(`Type « ${deleting.name} » supprimé.`); list.reload();
          }} />
      )}
    </div>
  );
}

/** Pop-up to add a type: its name and description only; the rest is set in the detail panel right after. */
function NewType({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  return (
    <FormModal title="Nouveau type de dossier" submitLabel="Créer le type" onClose={onClose}
      intro="Donnez-lui un nom. Ses champs, ses pièces attendues et sa conservation se règlent juste après, dans le détail."
      onSubmit={async () => {
        if (!name.trim()) throw new Error("Le nom est obligatoire.");
        const t = await post<{ id: string }>("/document-types", { name: name.trim(), description: description.trim() || undefined });
        onCreated(t.id);
      }}>
      <Field label="Nom"><input className="input" autoFocus required value={name} onChange={(e) => setName(e.target.value)} placeholder="Inscription" /></Field>
      <Field label="Description (facultative)"><input className="input" value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
    </FormModal>
  );
}

type Tab = "fields" | "pieces" | "retention";

/** The three sections of a type, shown one at a time. */
function Tabs({ tab, onTab, counts, idp }: { tab: Tab; onTab: (t: Tab) => void; counts: Partial<Record<Tab, number>>; idp: string }) {
  const items: [Tab, string][] = [["fields", "Champs de métadonnées"], ["pieces", "Pièces attendues"], ["retention", "Conservation"]];
  return (
    <div className="tabs" role="tablist" aria-label="Sections du type de dossier">
      {items.map(([id, label]) => (
        <button key={id} type="button" role="tab" id={`${idp}tab-${id}`} aria-selected={tab === id} aria-controls={`${idp}panel-${id}`} onClick={() => onTab(id)}>
          {label}{counts[id] !== undefined && <span className="tab-count">{counts[id]}</span>}
        </button>
      ))}
    </div>
  );
}

function TypeView({ type, used, onEdit }: { type: DocTypeFull; used: number; onEdit?: () => void }) {
  const [tab, setTab] = useState<Tab>("fields");
  const idp = useId();
  return (
    <>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>{type.name}</h2>
          <p className="muted" style={{ margin: "6px 0 0", fontSize: 14 }}>
            Utilisé par {plural(used, "dossier")}.{type.description ? ` ${type.description}` : ""}
          </p>
        </div>
        {onEdit && <button className="btn" onClick={onEdit}>Modifier</button>}
      </div>

      <Tabs idp={idp} tab={tab} onTab={setTab} counts={{ fields: type.fields.length, pieces: type.requiredPieces.length }} />

      {tab === "fields" && <section className="card flush" role="tabpanel" id={`${idp}panel-fields`} aria-labelledby={`${idp}tab-fields`}>
        <div className="card-head"><p className="s13 muted" style={{ margin: 0 }}>Ce qu'on saisit pour chaque dossier de ce type.</p></div>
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
                    <td style={f.required ? { color: "#166534", fontWeight: 500 } : { color: "var(--muted)" }}>{f.required ? "Oui" : "Non"}</td>
                    <td>{f.searchable ? "Oui" : "Non"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>}

      {tab === "pieces" && <section className="card" role="tabpanel" id={`${idp}panel-pieces`} aria-labelledby={`${idp}tab-pieces`}>
        <p className="s13 muted" style={{ margin: "0 0 12px" }}>Un dossier est complet quand toutes les pièces obligatoires sont classées.</p>
        <div className="stack" style={{ gap: 8 }}>
          {type.requiredPieces.length === 0 && <span className="muted s13">Aucune pièce attendue.</span>}
          {type.requiredPieces.map((p) => (
            <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 12px", border: "1px solid var(--line)", borderRadius: 8 }}>
              <span style={{ flex: 1, fontSize: 14 }}>{p.label}</span>
              <span className="s13" style={{ color: p.mandatory ? "var(--accent-dark)" : "var(--muted)", fontWeight: 500 }}>{p.mandatory ? "Obligatoire" : "Facultative"}</span>
            </div>
          ))}
        </div>
      </section>}

      {tab === "retention" && <section className="card" role="tabpanel" id={`${idp}panel-retention`} aria-labelledby={`${idp}tab-retention`}>
        <p className="s13 muted" style={{ margin: "0 0 12px" }}>Sert à proposer les lots de destruction. Un dossier gelé n'est jamais proposé.</p>
        {type.retention ? (
          <p style={{ margin: 0, fontSize: 14 }}>
            {type.retention.finalAction === "keep_forever" ? "Conservation définitive" : `${type.retention.keepYears} ans à partir de la date du document, ${FINAL_ACTION[type.retention.finalAction]}`}
            {type.retention.legalBasis ? ` · ${type.retention.legalBasis}` : ""}
          </p>
        ) : <p className="muted" style={{ margin: 0, fontSize: 14 }}>Pas de règle : ces dossiers ne sont jamais proposés à la destruction.</p>}
      </section>}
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
function TypeEditor({ initial, used = 0, onSaved, onCancel, inline = false }: { initial?: DocTypeFull; used?: number; onSaved: (id: string) => void; onCancel: () => void; inline?: boolean }) {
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
  const [tab, setTab] = useState<Tab>("fields");
  const idp = useId();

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

  const title = initial ? `Modifier : ${initial.name}` : "Nouveau type de dossier";
  return (
    <Frame inline={inline} title={title} onClose={onCancel} footer={<>
      <button type="button" className="btn" onClick={onCancel}>Annuler</button>
      <button type="button" className="btn primary" onClick={save} disabled={busy || !name.trim()}>{busy ? "…" : "Enregistrer"}</button>
    </>}>
      {initial && used > 0 && (
        <p className="muted s13" style={{ margin: "0 0 14px", lineHeight: 1.5 }}>
          {plural(used, "dossier")} {used > 1 ? "utilisent" : "utilise"} ce type : une nouvelle pièce leur est ajoutée comme manquante, et leur date de fin de conservation est recalculée.
          La clé et le type d'un champ existant ne changent pas.
        </p>
      )}
      <div className="form-grid" style={{ marginBottom: 16 }}>
        <Field label="Nom"><input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Inscription" /></Field>
        <Field label="Description (facultative)"><input className="input" value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
      </div>

      <Tabs idp={idp} tab={tab} onTab={setTab} counts={{ fields: fields.filter((f) => f.label.trim()).length, pieces: pieces.length }} />

      {tab === "fields" && <section className="tab-panel flush" role="tabpanel" id={`${idp}panel-fields`} aria-labelledby={`${idp}tab-fields`}>
        <div className="card-head">
          <p className="s13 muted" style={{ margin: 0 }}>Ce qu'on saisit pour chaque dossier de ce type.</p>
          <button type="button" className="btn sm" onClick={() => setFields([...fields, { label: "", key: "", dataType: "text", required: false, searchable: true, options: "" }])}>+ Ajouter un champ</button>
        </div>
        <div className="scroll-x">
          <table className="t">
            <thead><tr><th style={{ width: "28%" }}>Libellé</th><th style={{ width: "20%" }}>Clé</th><th style={{ width: "26%" }}>Type</th><th>Obligatoire</th><th>Recherche</th><th aria-label="Supprimer" /></tr></thead>
            <tbody>
              {fields.length === 0 && <tr><td colSpan={6} className="muted s13" style={{ textAlign: "center", padding: 18 }}>Aucun champ. Cliquez sur « + Ajouter un champ ».</td></tr>}
              {fields.map((f, i) => (
                <tr key={i}>
                  <td><input className="input" aria-label="Libellé" value={f.label} onChange={(e) => setField(i, { label: e.target.value })} placeholder="Nom de l'élève" /></td>
                  <td><input className="input mono" aria-label="Clé" value={f.key || slugKey(f.label)} readOnly={!!f.id} title={f.id ? "La clé d'un champ existant ne change pas" : undefined}
                    style={f.id ? { background: "var(--soft)", color: "var(--muted)" } : undefined} onChange={(e) => setField(i, { key: e.target.value })} /></td>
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
      </section>}

      {tab === "pieces" && <section className="tab-panel" role="tabpanel" id={`${idp}panel-pieces`} aria-labelledby={`${idp}tab-pieces`}>
        <p className="s13 muted" style={{ margin: "0 0 12px" }}>Un dossier est complet quand toutes les pièces obligatoires sont classées.</p>
        <div className="stack" style={{ gap: 8 }}>
          {pieces.map((p, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "0 12px", border: "1px solid var(--line)", borderRadius: 8 }}>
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
      </section>}

      {tab === "retention" && <section className="tab-panel" role="tabpanel" id={`${idp}panel-retention`} aria-labelledby={`${idp}tab-retention`} style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "flex-end" }}>
        <div style={{ flex: "1 1 100%" }}>
          <p className="s13 muted" style={{ margin: 0 }}>Compté à partir de la date du document. Sert à proposer les lots de destruction.</p>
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
      </section>}
      {error && <div style={{ marginTop: 14 }}><ErrorBox error={error} /></div>}
    </Frame>
  );
}

/** The editor sits in a pop-up to add a type, and in the detail panel to change one. */
function Frame({ inline, title, onClose, footer, children }: { inline: boolean; title: string; onClose: () => void; footer: ReactNode; children: ReactNode }) {
  if (!inline) return <Popup title={title} onClose={onClose} footer={footer}>{children}</Popup>;
  return (
    <section className="card flush edit-panel" aria-label={title}>
      <div className="popup-head"><h2 style={{ fontSize: 20 }}>{title}</h2></div>
      <div className="popup-body">{children}</div>
      <div className="foot popup-foot">{footer}</div>
    </section>
  );
}

/** Wide pop-up for the type editor: closes on Escape or a click outside, keeps its footer in view. */
function Popup({ title, onClose, footer, children }: { title: string; onClose: () => void; footer: ReactNode; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal popup-wide" role="dialog" aria-modal="true" aria-label={title}>
        <div className="popup-head"><h2>{title}</h2><button type="button" className="icon-btn" aria-label="Fermer" onClick={onClose}>✕</button></div>
        <div className="popup-body">{children}</div>
        <div className="foot popup-foot">{footer}</div>
      </div>
    </div>
  );
}
