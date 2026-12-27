import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ClassNode, Doc, DocType, DocTypeFull, get, LevelType, MetadataField, Organisation, Paged, post, TreeNode } from "../api";
import { flattenPlan } from "./Classification";
import { canWrite, useAuth } from "../auth";
import { Chip, ErrorBox, Field, FormModal, Icon, Loading } from "../components/ui";
import { exportFolders } from "../exports";
import ImportDialog from "../components/ImportDialog";
import { DOC_STATUS, flatten, orgColors, plural, useLoad } from "../lib";

/** List of folders with filters, and creation of a new folder. */
export default function Folders() {
  const { user } = useAuth();
  const writer = canWrite(user);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [term, setTerm] = useState(q.trim()); // q, 250 ms after the last key
  const [org, setOrg] = useState("");
  const [onlyIncomplete, setOnlyIncomplete] = useState(false);
  const [page, setPage] = useState(1);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const creating = params.get("nouveau") === "1";
  useEffect(() => { const t = setTimeout(() => setTerm(q.trim()), 250); return () => clearTimeout(t); }, [q]);
  useEffect(() => { setPage(1); }, [term, org, onlyIncomplete]);
  // The header search sends here with ?q=…: take it when the URL changes.
  const urlQ = params.get("q");
  useEffect(() => { if (urlQ !== null) setQ(urlQ); }, [urlQ]);
  const created = useRef<string | null>(null); // the dialog closes after onDone: go to the new folder, not back to the list

  const { data, error, loading } = useLoad(async () => {
    const [orgs, types, tree, levels] = await Promise.all([
      get<Organisation[]>("/organisations"), get<DocType[]>("/document-types"),
      get<TreeNode[]>("/nodes/tree"), get<LevelType[]>("/level-types"),
    ]);
    return { orgs, types, nodes: flatten(tree), levels };
  });
  // One page of folders, searched and filtered by the API: fast whatever the number of folders.
  const list = useLoad(() => {
    const p = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
    if (term) p.set("q", term);
    if (org) p.set("organisationId", org);
    if (onlyIncomplete) p.set("incomplete", "true");
    return get<Paged<Doc>>(`/documents?${p}`);
  }, [page, term, org, onlyIncomplete]);

  if (loading && !data) return <div className="page"><Loading /></div>;
  if (!data) return <div className="page"><ErrorBox error={error} /></div>;
  const rows = list.data?.items ?? [];
  const total = list.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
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
        <div className="actions">
          {/* Exports the whole filtered list (all pages), not only the page on screen. */}
          <button className="btn" disabled={exporting || !total} title="Toute la liste filtrée, pas seulement cette page" onClick={async () => {
            setExporting(true); setExportError(null);
            try {
              const p = new URLSearchParams();
              if (term) p.set("q", term);
              if (org) p.set("organisationId", org);
              if (onlyIncomplete) p.set("incomplete", "true");
              const all = await get<Doc[]>(`/documents?${p}`);
              await exportFolders(all, { orgs: data.orgs, types: data.types, nodes: data.nodes });
            } catch (e: any) { setExportError(e.message); } finally { setExporting(false); }
          }}><Icon name="download" size={17} /> {exporting ? "Export…" : "Exporter (Excel)"}</button>
          {writer && <button className="btn" onClick={() => setImporting(true)}><Icon name="upload" size={17} /> Importer (Excel)</button>}
          {writer && <button className="btn primary" onClick={() => setParams({ nouveau: "1" })}>Nouveau dossier</button>}
        </div>
      {exportError && <div style={{ marginBottom: 12 }}><ErrorBox error={exportError} /></div>}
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
        <span className="s13 muted" style={{ marginLeft: "auto" }}>{list.loading && !list.data ? "…" : plural(total, "dossier")}</span>
      </div>

      {list.error && <ErrorBox error={list.error} />}
      <section className="card flush" style={{ opacity: list.loading && list.data ? 0.6 : 1, transition: "opacity .15s" }}>
        {list.loading && !list.data ? <Loading /> : rows.length === 0 ? <div className="empty">Aucun dossier ne correspond.</div> : (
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
        {total > PAGE_SIZE && (
          <nav className="pager" aria-label="Pages de résultats">
            <span className="s13 muted">{(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} sur {total}</span>
            <div className="pager-btns">
              <button className="btn sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Précédente</button>
              {pageNumbers(page, pages).map((n, i) => n === 0
                ? <span key={"gap" + i} className="pager-gap">…</span>
                : <button key={n} className={"btn sm" + (n === page ? " primary" : "")} aria-current={n === page ? "page" : undefined} onClick={() => setPage(n)}>{n}</button>)}
              <button className="btn sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Suivante ›</button>
            </div>
          </nav>
        )}
      </section>

      {importing && <ImportDialog kind="dossiers" onClose={() => setImporting(false)} onDone={() => list.reload()} />}

      {creating && (
        <NewFolderModal orgs={data.orgs.filter((o) => o.status === "active")} types={data.types} nodes={data.nodes} levels={data.levels}
          onClose={() => (created.current ? navigate(`/dossiers/${created.current}`) : setParams({}))}
          onDone={(id) => { created.current = id; }} />
      )}
    </div>
  );
}

const PAGE_SIZE = 50;

/** 1 … 4 5 [6] 7 8 … 20 — 0 stands for a gap. */
function pageNumbers(page: number, pages: number): number[] {
  const set = new Set([1, pages, page - 2, page - 1, page, page + 1, page + 2].filter((n) => n >= 1 && n <= pages));
  const sorted = [...set].sort((a, b) => a - b);
  return sorted.flatMap((n, i) => (i && n - sorted[i - 1] > 1 ? [0, n] : [n]));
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
