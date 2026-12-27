import { useState } from "react";
import { notify } from "../components/toast";
import { Link } from "react-router-dom";
import { del, Doc, get, LevelType, Organisation, patch, post, TreeNode } from "../api";
import { useAuth } from "../auth";
import { Chip, ErrorBox, Field, FormModal, Icon, IconAction, IconSlot, Loading } from "../components/ui";
import { flatten, orgColors, plural, useLoad } from "../lib";
import { LevelIcon, levelKind } from "../components/levelIcon";
import ImportDialog from "../components/ImportDialog";
import { ActionMenu } from "../components/shared/action-menu";

/** Ready-made level sets: the cabinet admin picks the one that looks like the archive, then adjusts. */
const PRESETS: { label: string; levels: string[] }[] = [
  { label: "Salle › Étagère › Boîte", levels: ["Salle", "Étagère", "Boîte"] },
  { label: "Salle › Armoire › Boîte", levels: ["Salle", "Armoire", "Boîte"] },
  { label: "Salle › Armoire › Étagère › Boîte", levels: ["Salle", "Armoire", "Étagère", "Boîte"] },
  { label: "Salle › Rayonnage › Étagère › Boîte", levels: ["Salle", "Rayonnage", "Étagère", "Boîte"] },
];

const live = (n: TreeNode) => n.status !== "restituted" && n.status !== "destroyed";
const byCote = (a: TreeNode, b: TreeNode) => a.cote.localeCompare(b.cote, "fr", { numeric: true });
/** "Étagère" → "E", "Armoire" → "A": the letter used in generated cotes (S1-E01, S1-A02…). */
const initial = (name: string) => name.normalize("NFD").replace(/[̀-ͯ]/g, "").charAt(0).toUpperCase() || "X";
const pad = (n: number) => String(n).padStart(2, "0");
const escapeRe = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Next number after the highest one already used as `<prefix><number>` anywhere in the archive (cotes are unique). */
const nextFree = (prefix: string, cotes: Set<string>) => {
  const re = new RegExp(`^${escapeRe(prefix)}(\\d+)$`, "i");
  let max = 0;
  for (const c of cotes) { const m = re.exec(c); if (m) max = Math.max(max, Number(m[1])); }
  return max + 1;
};

type Dialog =
  | { kind: "add"; parent: TreeNode | null; transit?: boolean }
  | { kind: "edit"; node: TreeNode }
  | { kind: "delete"; node: TreeNode }
  | { kind: "renameLevel"; level: LevelType };

/**
 * Paramétrage du cabinet: the shape of this cabinet's archive. First the levels (from the biggest
 * to the smallest: room, cabinet, shelf, box…), then the places themselves, room by room.
 */
export default function Structure() {
  const { user } = useAuth();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const setNotice = notify;
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [importing, setImporting] = useState(false);

  const { data, error: loadError, loading, reload } = useLoad(async () => {
    const [levels, tree, orgs, docs] = await Promise.all([
      get<LevelType[]>("/level-types"), get<TreeNode[]>("/nodes/tree"), get<Organisation[]>("/organisations"), get<Doc[]>("/documents"),
    ]);
    return { levels: [...levels].sort((a, b) => a.depth - b.depth), tree, orgs, docs };
  });

  if (user?.role !== "admin") return <div className="page"><div className="card empty">Le paramétrage du cabinet est réservé à son administrateur.</div></div>;
  if (loading && !data) return <div className="page"><Loading /></div>;
  if (!data) return <div className="page"><ErrorBox error={loadError} /></div>;

  const { levels, tree, orgs, docs } = data;
  const levelById = new Map(levels.map((l) => [l.id, l]));
  const holder = levels.find((l) => l.canHoldDocuments);
  const color = orgColors(orgs);
  const folders = new Map<string, number>();
  for (const d of docs) if (d.status !== "destroyed" && d.status !== "restituted") folders.set(d.nodeId, (folders.get(d.nodeId) ?? 0) + 1);
  const done = (msg: string) => { setNotice(msg); setError(null); reload(); };
  const toggle = (id: string) => { const s = new Set(open); s.has(id) ? s.delete(id) : s.add(id); setOpen(s); };

  const applyPreset = async (names: string[]) => {
    setError(null);
    try {
      for (const [i, name] of names.entries()) await post("/level-types", { name, depth: i, canHoldDocuments: i === names.length - 1 });
      done(`Niveaux créés : ${names.join(" › ")}. Ajoutez maintenant vos salles.`);
    } catch (e: any) { setError(e.message); }
  };

  const rooms = tree.filter((n) => n.kind !== "transit").sort(byCote);
  const transits = tree.filter((n) => n.kind === "transit");

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="title">Structure de l'archive</h1>
          <p className="muted" style={{ margin: "6px 0 0", fontSize: 14, maxWidth: 720, lineHeight: 1.5 }}>
            Décrivez votre archive telle qu'elle est : d'abord les niveaux de rangement, du plus grand au plus petit, puis vos salles et ce qu'elles contiennent.
          </p>
        </div>
      </div>
      <ErrorBox error={error} />

      {/* ---------- 1. levels ---------- */}
      <section className="card" style={{ marginBottom: 20, marginTop: error ? 16 : 0 }}>
        <h2>1. Niveaux de rangement</h2>
        <p className="s13 muted" style={{ margin: "2px 0 14px" }}>Le dernier niveau reçoit les dossiers (en général la boîte). Chaque cabinet choisit les siens.</p>
        {levels.length === 0 ? (
          <>
            <p className="s13" style={{ margin: "0 0 10px" }}>Choisissez le modèle le plus proche de votre archive, vous pourrez l'ajuster ensuite :</p>
            <div className="actions">{PRESETS.map((p) => <button key={p.label} className="btn" onClick={() => applyPreset(p.levels)}>{p.label}</button>)}</div>
          </>
        ) : (
          <>
            <div className="actions" style={{ gap: 6, marginBottom: 14 }}>
              {levels.map((l, i) => (
                <span key={l.id} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  {i > 0 && <span className="muted" aria-hidden="true">›</span>}
                  <button type="button" className="btn sm" onClick={() => setDialog({ kind: "renameLevel", level: l })} title="Renommer" style={{ gap: 8 }}>
                    <LevelIcon kind={levelKind(l)} size={24} />{l.name}{l.canHoldDocuments && <Chip bg="#DCFCE7" fg="#166534">reçoit les dossiers</Chip>}
                  </button>
                </span>
              ))}
            </div>
            <AddLevel levels={levels} hasHolder={!!holder} onDone={done} onError={setError} />
          </>
        )}
      </section>

      {/* ---------- 2. places ---------- */}
      <section className="card flush">
        <div className="card-head" style={{ flexWrap: "nowrap" }}>
          <div>
            <h2>2. Salles et emplacements</h2>
            <p className="s13 muted" style={{ margin: "2px 0 0" }}>Ajoutez dans chaque salle ses armoires, étagères ou rayonnages, puis les boîtes. Plusieurs d'un coup si besoin.</p>
          </div>
          {levels.length > 0 && (
            <ActionMenu label="Actions sur les salles et emplacements" className="self-start" actions={[
              { label: "Nouvelle salle", icon: "plus", iconClass: "text-green-700", onSelect: () => setDialog({ kind: "add", parent: null }) },
              transits.length === 0 && { label: "Nouveau bureau d'ordre", icon: "plus", iconClass: "text-green-700", onSelect: () => setDialog({ kind: "add", parent: null, transit: true }) },
              { label: "Importer des boîtes", icon: "upload", iconClass: "text-primary", onSelect: () => setImporting(true) },
              { label: "Imprimer les étiquettes", icon: "printer", to: "/etiquettes", newTab: true },
            ]} />
          )}
        </div>
        {levels.length === 0 ? <div className="empty">Choisissez d'abord vos niveaux.</div> : rooms.length + transits.length === 0 ? (
          <div className="empty">
            <p style={{ margin: "0 0 12px" }}>Aucune salle pour le moment.</p>
            <button type="button" className="btn primary" onClick={() => setDialog({ kind: "add", parent: null })}>+ Nouvelle salle</button>
          </div>
        ) : (
          <div role="tree" aria-label="Structure de l'archive">
            {[...rooms, ...transits].map((n) => (
              <NodeRow key={n.id} node={n} depth={0} levelById={levelById} levels={levels} open={open} toggle={toggle}
                folders={folders} orgName={(id) => color(id).name} onAction={setDialog} />
            ))}
          </div>
        )}
      </section>

      <p className="s13 muted" style={{ marginTop: 14 }}>
        Les boîtes se voient aussi, couleur par société, sur le <Link to="/salles">plan des salles</Link>. Une place qui a déjà servi (dossiers, déplacements, contrôles) ne se supprime plus : son historique la garde.
      </p>

      {dialog?.kind === "add" && <AddPlaces parent={dialog.parent} transit={dialog.transit} levels={levels} levelById={levelById}
        orgs={orgs.filter((o) => o.status === "active")} cotes={new Set(flatten(tree).map((n) => n.cote.toUpperCase()))} onClose={() => setDialog(null)}
        onDone={(msg, parentId) => {
          // show what was just added: open the parent (a room is open when it is NOT in the set)
          if (parentId) { const s = new Set(open); tree.some((r) => r.id === parentId) ? s.delete(parentId) : s.add(parentId); setOpen(s); }
          done(msg);
        }} />}
      {dialog?.kind === "edit" && <EditPlace node={dialog.node} isHolder={!!levelById.get(dialog.node.levelTypeId)?.canHoldDocuments}
        onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === "delete" && (
        <FormModal title={`Supprimer ${dialog.node.label || dialog.node.cote}`} submitLabel="Supprimer" onClose={() => setDialog(null)}
          intro="Seulement pour une place créée par erreur : vide, et qui n'a encore jamais servi."
          onSubmit={async () => { await del(`/nodes/${dialog.node.id}`); done(`${dialog.node.cote} supprimé.`); }} />
      )}
      {dialog?.kind === "renameLevel" && <RenameLevel level={dialog.level} onClose={() => setDialog(null)} onDone={done} />}
      {importing && <ImportDialog kind="boites" onClose={() => setImporting(false)} onDone={() => reload()} />}
    </div>
  );
}

function NodeRow({ node, depth, levelById, levels, open, toggle, folders, orgName, onAction }: {
  node: TreeNode; depth: number; levelById: Map<string, LevelType>; levels: LevelType[]; open: Set<string>; toggle: (id: string) => void;
  folders: Map<string, number>; orgName: (id: string | null) => string; onAction: (d: Dialog) => void;
}) {
  const level = levelById.get(node.levelTypeId);
  const children = node.children.filter(live).sort(byCote);
  const holderChildren = children.filter((c) => levelById.get(c.levelTypeId)?.canHoldDocuments || c.kind === "virtual");
  const placeChildren = children.filter((c) => !holderChildren.includes(c));
  const canAdd = node.kind === "standard" && !level?.canHoldDocuments && levels.some((l) => l.depth > (level?.depth ?? 0));
  // rooms start open, everything below starts closed; a click flips either
  const expanded = depth === 0 ? !open.has(node.id) : open.has(node.id);
  const used = children.length;
  const canToggle = children.length > 0;

  return (
    <div role="treeitem" aria-expanded={canToggle ? expanded : undefined}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 18px", paddingLeft: 18 + depth * 28, borderTop: "1px solid var(--line)", flexWrap: "wrap" }}>
        <button type="button" className="icon-btn" style={{ width: 28, height: 28, visibility: canToggle ? "visible" : "hidden" }}
          aria-label={expanded ? "Replier" : "Déplier"} onClick={() => toggle(node.id)}>{expanded ? "▾" : "▸"}</button>
        <LevelIcon kind={levelKind(level, node)} size={30} />
        <Chip bg={node.kind === "transit" ? "#FEF3C7" : "var(--tint)"} fg={node.kind === "transit" ? "#92400E" : "var(--ink-2)"}>
          {node.kind === "transit" ? "Bureau d'ordre" : level?.name ?? "?"}
        </Chip>
        {canToggle
          ? <button type="button" className="tree-name" title={expanded ? "Replier" : `Voir le contenu de ${node.label || node.cote}`}
              style={{ fontWeight: depth === 0 ? 600 : 500 }} onClick={() => toggle(node.id)}>{node.label || node.cote}</button>
          : <span style={{ fontWeight: depth === 0 ? 600 : 500 }}>{node.label || node.cote}</span>}
        <span className="mono small muted">{node.cote}</span>
        {node.status !== "active" && <Chip bg="#FEE2E2" fg="#991B1B">{node.status}</Chip>}
        <span className="s13 muted">
          {node.capacity ? `${used} / ${node.capacity}` : used ? `${used}` : ""}
          {holderChildren.length > 0 && ` · ${plural(holderChildren.length, "boîte")}, ${plural(holderChildren.reduce((s, b) => s + (folders.get(b.id) ?? 0), 0), "dossier")}`}
        </span>
        <span style={{ marginLeft: "auto" }} className="icon-actions">
          {depth === 0 && node.kind === "standard" ? <IconAction icon="floorplan" tip="Plan de la salle" to={`/salles/${node.id}/plan`} /> : <IconSlot />}
          {node.kind === "standard" ? <IconAction icon="printer" tip={`Étiquettes de ${node.label || node.cote}${children.length ? " et de son contenu" : ""}`} to={`/etiquettes?depuis=${node.id}`} newTab /> : <IconSlot />}
          {canAdd ? <IconAction icon="plus" tone="add" tip={`Ajouter dans ${node.label || node.cote}`} onClick={() => onAction({ kind: "add", parent: node })} /> : <IconSlot />}
          <IconAction icon="edit" tone="edit" tip={`Modifier ${node.label || node.cote}`} onClick={() => onAction({ kind: "edit", node })} />
          {children.length === 0 ? <IconAction icon="trash" tone="danger" tip={`Supprimer ${node.label || node.cote}`} onClick={() => onAction({ kind: "delete", node })} /> : <IconSlot />}
        </span>
      </div>
      {holderChildren.length > 0 && expanded && (
        <div style={{ padding: "0 18px 10px", paddingLeft: 18 + (depth + 1) * 28 + 38, display: "flex", flexWrap: "wrap", gap: 6 }}>
          {holderChildren.map((b) => (
            <span key={b.id} className="mono small" title={`${orgName(b.organisationId)} · ${plural(folders.get(b.id) ?? 0, "dossier")}`}
              style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "3px 8px 3px 4px", border: "1px solid var(--line)", borderRadius: 6, background: b.kind === "virtual" ? "#F5F3FF" : "var(--soft)" }}>
              <LevelIcon kind={b.kind === "virtual" ? "virtual" : "box"} size={20} />{b.cote}{b.label ? ` · ${b.label}` : ""}
              {b.kind === "standard" && (
                <Link className="box-label-print" to={`/etiquettes?ids=${b.id}`} target="_blank" rel="noopener"
                  title={`Imprimer l'étiquette de ${b.cote}`} aria-label={`Imprimer l'étiquette de ${b.cote}`}>
                  <Icon name="printer" size={14} />
                </Link>
              )}
            </span>
          ))}
        </div>
      )}
      {expanded && placeChildren.map((c) => (
        <NodeRow key={c.id} node={c} depth={depth + 1} levelById={levelById} levels={levels} open={open} toggle={toggle}
          folders={folders} orgName={orgName} onAction={onAction} />
      ))}
    </div>
  );
}

function AddLevel({ levels, hasHolder, onDone, onError }: { levels: LevelType[]; hasHolder: boolean; onDone: (m: string) => void; onError: (e: string) => void }) {
  const [name, setName] = useState("");
  const holder = levels.find((l) => l.canHoldDocuments);
  const [before, setBefore] = useState(holder?.id ?? "");
  const [holds, setHolds] = useState(false);
  return (
    <form className="actions" style={{ gap: 10, borderTop: "1px solid var(--line)", paddingTop: 14 }}
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await post("/level-types", { name: name.trim(), ...(before ? { beforeLevelId: before } : {}), canHoldDocuments: !before && !hasHolder && holds });
          onDone(`Niveau « ${name.trim()} » ajouté.`); setName("");
        } catch (err: any) { onError(err.message); }
      }}>
      <span className="s13">Ajouter un niveau</span>
      <input className="input" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Rayon, Classeur, Coffre…" aria-label="Nom du niveau" style={{ flex: "1 1 180px" }} />
      <select className="input" value={before} onChange={(e) => setBefore(e.target.value)} aria-label="Position" style={{ width: 230 }}>
        {levels.map((l) => <option key={l.id} value={l.id}>juste au-dessus de « {l.name} »</option>)}
        <option value="">tout en bas</option>
      </select>
      {!before && !hasHolder && <label className="s13" style={{ display: "inline-flex", gap: 6 }}><input type="checkbox" checked={holds} onChange={(e) => setHolds(e.target.checked)} /> reçoit les dossiers</label>}
      <button className="btn primary">Ajouter</button>
    </form>
  );
}

/** Adds one or several places at once: 5 shelves in a cabinet, 12 boxes on a shelf… with generated cotes. */
function AddPlaces({ parent, transit, levels, levelById, orgs, cotes, onClose, onDone }: {
  parent: TreeNode | null; transit?: boolean; levels: LevelType[]; levelById: Map<string, LevelType>; orgs: Organisation[]; cotes: Set<string>;
  onClose: () => void; onDone: (msg: string, parentId?: string) => void;
}) {
  const parentDepth = parent ? levelById.get(parent.levelTypeId)?.depth ?? 0 : -1;
  const choices = parent ? levels.filter((l) => l.depth > parentDepth) : levels.filter((l) => !l.canHoldDocuments).slice(0, 1);
  const [levelId, setLevelId] = useState(choices[0]?.id ?? "");
  const level = levelById.get(levelId);
  const isHolder = !!level?.canHoldDocuments;
  const defaultPrefix = (l?: LevelType) => (transit ? "BO" : parent ? `${parent.cote}-${initial(l?.name ?? "")}` : initial(l?.name ?? "S"));
  const [f, setF] = useState({
    count: "1", start: String(nextFree(defaultPrefix(level), cotes)), prefix: defaultPrefix(level), label: transit ? "Bureau d'ordre" : level?.name ?? "",
    capacity: "", orgId: orgs[0]?.id ?? "", virtual: false,
  });
  const count = Math.max(1, Math.min(50, Number(f.count) || 1));
  const start = Math.max(1, Number(f.start) || 1);
  const items = Array.from({ length: count }, (_, i) => ({
    cote: transit && count === 1 ? f.prefix : `${f.prefix}${pad(start + i)}`,
    label: transit ? f.label : `${f.label} ${start + i}`,
  }));
  const where = parent ? (parent.label || parent.cote) : "l'archive";
  // Cotes are unique in the whole archive: say which ones are taken before anything is created.
  const taken = items.filter((it) => cotes.has(it.cote.toUpperCase())).map((it) => it.cote);
  const free = nextFree(f.prefix, cotes);

  return (
    <FormModal title={transit ? "Nouveau bureau d'ordre" : parent ? `Ajouter dans ${where}` : "Nouvelle salle"}
      submitLabel={count > 1 ? `Créer ${count} ${level?.name.toLowerCase() ?? ""}s` : "Créer"} onClose={onClose}
      intro={transit ? "Le bureau d'ordre reçoit les pièces avant leur classement dans les boîtes." : isHolder ? "Chaque boîte reçoit un code QR pour son étiquette." : undefined}
      onSubmit={async () => {
        if (taken.length) throw new Error(`Déjà utilisé : ${taken.join(", ")}. Numérotez à partir de ${free}.`);
        let made = 0;
        try {
          for (const it of items) {
            await post("/nodes", {
              parentId: parent?.id, levelTypeId: levelId, cote: it.cote, label: it.label,
              kind: transit ? "transit" : isHolder && f.virtual ? "virtual" : "standard",
              ...(isHolder ? { organisationId: f.orgId, withQr: true } : {}),
              ...(!isHolder && f.capacity ? { capacity: Number(f.capacity) } : {}),
            });
            made++;
          }
        } catch (e: any) {
          if (made) onDone(`Ajouté : ${made} sur ${count}.`, parent?.id);
          throw new Error(`${items[made].cote} : ${e.message}`);
        }
        onDone(`Ajouté dans ${where} : ${plural(made, level?.name.toLowerCase() ?? "place")}.`, parent?.id);
      }}>
      {!transit && choices.length > 1 && (
        <Field label="Quoi ?">
          <select className="input" value={levelId} onChange={(e) => {
            const l = levelById.get(e.target.value);
            setLevelId(e.target.value);
            setF({ ...f, prefix: defaultPrefix(l), label: l?.name ?? "", start: String(nextFree(defaultPrefix(l), cotes)) });
          }}>
            {choices.map((l) => <option key={l.id} value={l.id}>{l.name}{l.canHoldDocuments ? " (reçoit les dossiers)" : ""}</option>)}
          </select>
        </Field>
      )}
      {!transit && (
        <div className="form-grid">
          <Field label="Combien ?"><input className="input" type="number" min={1} max={50} value={f.count} onChange={(e) => setF({ ...f, count: e.target.value })} /></Field>
          <Field label="Numéroter à partir de"><input className="input" type="number" min={1} value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></Field>
          <Field label="Début de la cote"><input className="input mono" required value={f.prefix} onChange={(e) => setF({ ...f, prefix: e.target.value, start: String(nextFree(e.target.value, cotes)) })} /></Field>
          <Field label="Nom"><input className="input" required value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} /></Field>
          {taken.length > 0 && (
            <div className="error full" role="alert" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <span>Déjà utilisé : <b className="mono">{taken.join(", ")}</b>. Chaque cote doit être unique dans l'archive.</span>
              <button type="button" className="btn sm" onClick={() => setF({ ...f, start: String(free) })}>Numéroter à partir de {free}</button>
            </div>
          )}
          {!isHolder && <Field label="Capacité (facultatif)" className="full"><input className="input" type="number" min={1} value={f.capacity} onChange={(e) => setF({ ...f, capacity: e.target.value })} placeholder="Nombre de places dedans, pour suivre le remplissage" /></Field>}
          {isHolder && (
            <>
              <Field label="Société" className="full">
                <select className="input" required value={f.orgId} onChange={(e) => setF({ ...f, orgId: e.target.value })}>
                  {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
              </Field>
              <label className="s13 full" style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <input type="checkbox" checked={f.virtual} onChange={(e) => setF({ ...f, virtual: e.target.checked })} /> Boîte virtuelle (objet rangé sans boîte, ex. un gros registre)
              </label>
            </>
          )}
        </div>
      )}
      {transit && <Field label="Cote"><input className="input mono" required value={f.prefix} onChange={(e) => setF({ ...f, prefix: e.target.value })} /></Field>}
      {transit && <Field label="Nom"><input className="input" required value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} /></Field>}
      {!transit && (
        <p className="s13 muted" style={{ margin: 0 }}>
          Sera créé : <span className="mono">{items.slice(0, 3).map((i) => i.cote).join(", ")}{items.length > 3 ? ` … ${items[items.length - 1].cote}` : ""}</span>
        </p>
      )}
    </FormModal>
  );
}

function EditPlace({ node, isHolder, onClose, onDone }: { node: TreeNode; isHolder: boolean; onClose: () => void; onDone: (m: string) => void }) {
  const [f, setF] = useState({ label: node.label ?? "", cote: node.cote, capacity: node.capacity ? String(node.capacity) : "" });
  return (
    <FormModal title={`Modifier ${node.label || node.cote}`} submitLabel="Enregistrer" onClose={onClose}
      intro={isHolder ? "Le code QR de la boîte ne change pas : son étiquette reste valable." : undefined}
      onSubmit={async () => {
        await patch(`/nodes/${node.id}`, { label: f.label || null, cote: f.cote, ...(isHolder ? {} : { capacity: f.capacity ? Number(f.capacity) : null }) });
        onDone(`${f.cote} mis à jour.`);
      }}>
      <Field label="Nom"><input className="input" value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} /></Field>
      <Field label="Cote"><input className="input mono" required value={f.cote} onChange={(e) => setF({ ...f, cote: e.target.value })} /></Field>
      {!isHolder && <Field label="Capacité (vide = sans limite)"><input className="input" type="number" min={1} value={f.capacity} onChange={(e) => setF({ ...f, capacity: e.target.value })} /></Field>}
    </FormModal>
  );
}

function RenameLevel({ level, onClose, onDone }: { level: LevelType; onClose: () => void; onDone: (m: string) => void }) {
  const [name, setName] = useState(level.name);
  const [err, setErr] = useState<string | null>(null);
  return (
    <FormModal title={`Renommer le niveau « ${level.name} »`} submitLabel="Renommer" onClose={onClose}
      intro="Le nouveau nom s'applique à toutes les places de ce niveau."
      onSubmit={async () => { await patch(`/level-types/${level.id}`, { name }); onDone(`Niveau renommé en « ${name} ».`); }}>
      <Field label="Nom"><input className="input" required value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <div className="s13 muted" style={{ borderTop: "1px solid var(--line)", paddingTop: 12 }}>
        Ajouté par erreur ?{" "}
        <button type="button" className="btn sm" onClick={async () => {
          try { await del(`/level-types/${level.id}`); onClose(); onDone(`Niveau « ${level.name} » supprimé.`); } catch (e: any) { setErr(e.message); }
        }}>Supprimer ce niveau</button>
        <span style={{ display: "block", marginTop: 6 }}>Possible seulement si aucune place ne l'utilise.</span>
        {err && <span role="alert" style={{ display: "block", marginTop: 6, color: "#B91C1C" }}>{err}</span>}
      </div>
    </FormModal>
  );
}
