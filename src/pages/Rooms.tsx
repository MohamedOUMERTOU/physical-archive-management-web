import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Doc, DocType, get, LevelType, Organisation, post, TreeNode } from "../api";
import { canWrite, useAuth } from "../auth";
import { ActionMenu } from "../components/shared/action-menu";
import { Chip, ErrorBox, Field, FormModal, Icon, Loading } from "../components/ui";
import { exportBoxes } from "../exports";
import { flatten, orgColors, plural, useLoad } from "../lib";
import { FloorPlan, resolveLayout } from "../components/FloorPlan";
import { Box3D, BoxSpine, Cabinet, CabinetRow } from "../components/Furniture";
import { furnitureOf } from "./RoomPlan";

const NEARLY = 0.9;
const live = (n: TreeNode) => n.status !== "restituted" && n.status !== "destroyed";
const byCote = (a: TreeNode, b: TreeNode) => a.cote.localeCompare(b.cote, "fr", { numeric: true });

/** Splits a list into rows of n: one shelf row of the drawn cabinet each. */
const chunk = <T,>(xs: T[], n: number): T[][] => Array.from({ length: Math.ceil(xs.length / n) || 1 }, (_, i) => xs.slice(i * n, i * n + n));

type Container = { s: TreeNode; title: string; room: TreeNode };

/**
 * The places of a room that hold boxes, whatever the cabinet's structure: shelves directly in the room,
 * shelves inside cabinets, racks… Each one is titled by its path inside the room ("Armoire 1 › Étagère 2").
 */
function containersOf(room: TreeNode, isHolder: (n: TreeNode) => boolean, holderDepth: number, depthOf: (n: TreeNode) => number): Container[] {
  const out: Container[] = [];
  const walk = (n: TreeNode, trail: string[]) => {
    const kids = n.children.filter(live);
    const places = kids.filter((c) => !isHolder(c)).sort(byCote);
    if (n !== room && (kids.some(isHolder) || depthOf(n) === holderDepth - 1)) out.push({ s: n, title: trail.join(" › "), room });
    else if (n === room && kids.some(isHolder)) out.push({ s: n, title: room.label || room.cote, room });
    for (const c of places) walk(c, [...trail, c.label || c.cote]);
  };
  walk(room, []);
  return out;
}

/** "Salle 1 · plan des étagères": every shelf of a room with its boxes, coloured by company. */
export default function Rooms() {
  const { user } = useAuth();
  const writer = canWrite(user);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [selId, setSelId] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [adding, setAdding] = useState<TreeNode | null>(null);

  const { data, error, loading, reload } = useLoad(async () => {
    const [tree, orgs, docs, types, levels] = await Promise.all([
      get<TreeNode[]>("/nodes/tree"), get<Organisation[]>("/organisations"), get<Doc[]>("/documents"),
      get<DocType[]>("/document-types"), get<LevelType[]>("/level-types"),
    ]);
    return { tree, orgs, docs, types, levels };
  });

  const view = useMemo(() => {
    if (!data) return null;
    const rooms = data.tree.filter((n) => n.kind !== "transit");
    const room = rooms.find((r) => r.id === roomId) ?? rooms[0];
    const color = orgColors(data.orgs);
    const typeName = new Map(data.types.map((t) => [t.id, t.name]));
    const docsByBox = new Map<string, Doc[]>();
    for (const d of data.docs) {
      if (d.status === "destroyed" || d.status === "restituted") continue;
      docsByBox.set(d.nodeId, [...(docsByBox.get(d.nodeId) ?? []), d]);
    }
    return { rooms, room, color, typeName, docsByBox };
  }, [data, roomId]);

  if (loading && !data) return <div className="page"><Loading /></div>;
  if (!data || !view) return <div className="page"><ErrorBox error={error} /></div>;
  const { rooms, room, color, typeName, docsByBox } = view;

  if (!room) {
    return (
      <div className="page">
        <h1 className="title">Salles</h1>
        <div className="card empty" style={{ marginTop: 20 }}>
          Aucune salle pour l'instant.{" "}
          {user?.role === "admin"
            ? <>Décrivez votre archive (salles, armoires, étagères, boîtes) dans <Link to="/structure">Structure de l'archive</Link>.</>
            : "Un administrateur doit d'abord créer la salle."}
        </div>
      </div>
    );
  }

  const needle = q.trim().toUpperCase();
  const levelById = new Map(data.levels.map((l) => [l.id, l]));
  const boxLevel = data.levels.find((l) => l.canHoldDocuments);
  const isHolder = (n: TreeNode) => n.kind === "virtual" || !!levelById.get(n.levelTypeId)?.canHoldDocuments;
  const depthOf = (n: TreeNode) => levelById.get(n.levelTypeId)?.depth ?? 0;
  const holderDepth = boxLevel?.depth ?? 99;
  const shelves = containersOf(room, isHolder, holderDepth, depthOf);
  const allContainers = rooms.flatMap((r) => containersOf(r, isHolder, holderDepth, depthOf));
  const placeNames = [...new Set(shelves.map((c) => levelById.get(c.s.levelTypeId)?.name ?? ""))];
  const placeName = placeNames.length === 1 && placeNames[0] ? placeNames[0] : "Rangement";
  const placeNamePl = placeName.endsWith("s") ? placeName : placeName + "s";
  const boxMatches = (b: TreeNode) => {
    if (!needle) return false;
    const docs = docsByBox.get(b.id) ?? [];
    return b.cote.toUpperCase().includes(needle) || color(b.organisationId).name.toUpperCase().includes(needle)
      || docs.some((d) => d.cote.toUpperCase().includes(needle) || (d.title ?? "").toUpperCase().includes(needle));
  };

  let stored = 0, free = 0, full = 0, matches = 0;
  const cards = shelves.map(({ s, title }) => {
    const boxes = s.children.filter((c) => live(c) && isHolder(c)).sort(byCote);
    // no capacity entered = unknown size: never "nearly full", no free places counted
    const cap = s.capacity ?? 0;
    stored += boxes.length;
    free += Math.max(0, cap - boxes.length);
    const nearly = cap > 0 && boxes.length / cap >= NEARLY;
    if (nearly) full++;
    for (const b of boxes) if (boxMatches(b)) matches++;
    return { s, title, boxes, cap, nearly };
  });

  const furniture = furnitureOf(room, data.levels);
  const plan = resolveLayout(furniture);
  const showFurniture = (id: string) => {
    const target = shelves.find((c) => c.s.id === id || c.s.path.split("/").includes(id));
    if (target) document.getElementById(`place-${target.s.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    setFocusId(id);
  };
  const allNodes = flatten(data.tree);
  const sel = allNodes.find((n) => n.id === selId) ?? null;
  const selDocs = sel ? docsByBox.get(sel.id) ?? [] : [];
  const pathOf = (n: TreeNode) => n.path.split("/").map((id) => allNodes.find((x) => x.id === id)?.cote).filter(Boolean).join(" › ");

  return (
    <div className="page" style={{ maxWidth: 1440 }}>
      <header className="page-head">
        <div>
          <h1 className="title" style={{ fontSize: 30 }}>{room.label || room.cote} · plan des {placeNamePl.toLowerCase()}</h1>
        </div>
        <div className="actions" style={{ gap: 10 }}>
          {rooms.length > 1 && (
            <select className="input" style={{ width: "auto" }} value={room.id} onChange={(e) => { setRoomId(e.target.value); setSelId(null); }} aria-label="Salle">
              {rooms.map((r) => <option key={r.id} value={r.id}>{r.label || r.cote}</option>)}
            </select>
          )}
          <button type="button" className="btn" title="Toutes les boîtes, avec leur emplacement et leur nombre de dossiers"
            onClick={() => exportBoxes(flatten(data!.tree), data!.levels, data!.orgs, data!.docs).catch((e) => alert(e.message))}>
            <Icon name="download" size={17} /> Inventaire des boîtes
          </button>
          <label htmlFor="q" className="s13 muted">Rechercher</label>
          <input id="q" type="search" className="input" style={{ width: 280, maxWidth: "100%" }} value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="Cote, société ou référence…" />
          <span className="s13 muted" style={{ minWidth: 120 }}>{needle ? `${plural(matches, "boîte")} trouvée${matches > 1 ? "s" : ""}` : ""}</span>
        </div>
      </header>

      <ErrorBox error={error} />

      <div className="stats" style={{ marginBottom: 16 }}>
        <div className="stat"><div className="k">{placeNamePl}</div><div className="v" style={{ fontSize: 26 }}>{shelves.length}</div></div>
        <div className="stat"><div className="k">Boîtes rangées</div><div className="v" style={{ fontSize: 26 }}>{stored}</div></div>
        <div className="stat"><div className="k">Places libres</div><div className="v" style={{ fontSize: 26 }}>{free}</div></div>
        <div className="stat"><div className="k">{placeNamePl} presque pleines</div><div className="v" style={{ fontSize: 26, color: "#B91C1C" }}>{full}</div></div>
      </div>

      {furniture.length > 0 && (
        <section className="card" style={{ marginBottom: 16, padding: 16 }} aria-label="Plan de la salle">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, marginBottom: 8 }}>
            <h2 style={{ margin: 0, fontSize: 16 }}>Plan de la salle</h2>
            <span className="s13 muted">Cliquez un meuble pour voir ses boîtes.{user?.role === "admin" && <> · <Link to={`/salles/${room.id}/plan`}>Modifier le plan</Link></>}</span>
          </div>
          <div style={{ overflowX: "auto", display: "flex", justifyContent: "center" }}>
            <FloorPlan items={furniture} layout={plan} selectedId={focusId} onSelect={showFurniture} scale={0.8} />
          </div>
        </section>
      )}

      <div className="legend">
        {data.orgs.map((o) => <span key={o.id}><span className="dot" style={{ background: color(o.id).color }} />{o.name}</span>)}
        <span><span className="dot" style={{ border: "1px dashed var(--grey)" }} />Place libre</span>
        <span><span className="dot slot off" style={{ background: "var(--faint)", height: 14 }} />Perdue ou abîmée</span>
        <span><span className="dot" style={{ background: "#DC2626" }} />Presque pleine (90 % et plus)</span>
        {user?.role === "admin" && <Link className="btn sm" style={{ marginLeft: "auto" }} to="/structure">Modifier la structure</Link>}
      </div>

      <div className="row">
        <main className="shelves">
          {cards.length === 0 && <div className="card empty">Rien n'est encore rangé dans cette salle.{user?.role === "admin" && <> Ajoutez ses rangements dans <Link to="/structure">Structure de l'archive</Link>.</>}</div>}
          {cards.map(({ s, title, boxes, cap, nearly }) => (
            <section key={s.id} id={`place-${s.id}`} className={"shelf" + (nearly ? " nearly" : "")}
              style={focusId && (s.id === focusId || s.path.split("/").includes(focusId)) ? { outline: "3px solid var(--ring)", outlineOffset: 2 } : undefined}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                <h2>{title}</h2>
                <span className="small muted">{boxes.length}{s.capacity ? ` / ${cap}` : ""} boîte{boxes.length > 1 ? "s" : ""}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "2px 0 8px" }}>
                <span className="mono" style={{ fontSize: 11, color: "var(--faint)" }}>{s.cote}</span>
                {nearly && <span className="pill-bad">Presque pleine</span>}
              </div>
              <div className="bar"><div style={{ width: `${cap ? Math.round((boxes.length / cap) * 100) : 0}%`, background: nearly ? "#DC2626" : "var(--ink-2)" }} /></div>
              <Cabinet>
                {chunk([
                  ...boxes.map((b) => {
                    const c = color(b.organisationId);
                    const hit = boxMatches(b);
                    const n = docsByBox.get(b.id)?.length ?? 0;
                    return (
                      <button key={b.id} type="button" title={`${b.cote} · ${c.name}`} onClick={() => setSelId(b.id)}
                        className={"kbox" + (hit ? " hit" : "") + (sel?.id === b.id ? " sel" : "") + (needle && !hit ? " dim" : "") + (b.status !== "active" ? " off" : "")}
                        aria-label={`Boîte ${b.cote}, société ${c.name}, ${plural(n, "dossier")}${b.status !== "active" ? `, ${b.status === "lost" ? "perdue" : "abîmée"}` : ""}`}>
                        <BoxSpine color={c.color} label={b.cote.split("-").pop()} />
                      </button>
                    );
                  }),
                  ...Array.from({ length: Math.max(0, cap - boxes.length) }, (_, i) =>
                    writer && boxLevel
                      ? <button key={`free-${i}`} type="button" className="kslot" aria-label={`Place libre sur ${s.cote} : ajouter une boîte`} title="Ajouter une boîte" onClick={() => setAdding(s)} />
                      : <span key={`free-${i}`} className="kslot" aria-hidden="true" />),
                ], 6).map((row, i) => <CabinetRow key={i}>{row}</CabinetRow>)}
              </Cabinet>
            </section>
          ))}
        </main>

        <aside className="card" style={{ flex: "1 1 300px", minWidth: 0, padding: 20, position: "sticky", top: "calc(var(--head-h) + 16px)" }}>
          {sel ? (
            <>
              <ActionMenu key={sel.id} label={`Actions sur la boîte ${sel.cote}`} className="absolute top-3 right-3 z-10" actions={[
                writer && { label: "Déplacer la boîte", icon: "move", iconClass: "text-primary", onSelect: () => setMoving(true) },
                !!sel.qrCode && { label: "Scanner", icon: "scan", iconClass: "text-(--i-scan)", to: `/scan/${encodeURIComponent(sel.qrCode)}` },
                sel.kind === "standard" && { label: "Imprimer l'étiquette", icon: "printer", to: `/etiquettes?ids=${sel.id}`, newTab: true },
                { label: "Imprimer le contenu", icon: "list", to: `/boites/${sel.id}/contenu`, newTab: true },
                writer && (sel.status === "active" || sel.status === "damaged") && { label: "Signaler un incident", icon: "incident", iconClass: "text-(--i-incident)", to: `/incidents?signaler=box:${sel.id}` },
                { label: "Fermer", icon: "close", onSelect: () => setSelId(null), separated: true },
              ]} />
              <div style={{ display: "flex", justifyContent: "center", marginBottom: 12 }}>
                <Box3D color={color(sel.organisationId).color} cote={sel.cote.split("-").slice(-2).join("-")} caption={color(sel.organisationId).name} />
              </div>
              <p className="muted small" style={{ margin: 0 }}>Boîte sélectionnée</p>
              <h2 className="mono" style={{ margin: "4px 0 10px", fontSize: 20 }}>{sel.cote}</h2>
              <Chip bg={color(sel.organisationId).bg} fg={color(sel.organisationId).fg}>{color(sel.organisationId).name}</Chip>
              {sel.status !== "active" && <> <Chip bg="#FEE2E2" fg="#991B1B">{sel.status === "lost" ? "Perdue" : "Abîmée"}</Chip></>}
              <dl style={{ margin: "16px 0", display: "grid", gridTemplateColumns: "auto 1fr", gap: "6px 12px", fontSize: 13 }}>
                <dt className="muted">Emplacement</dt><dd style={{ margin: 0 }}>{pathOf(sel)}</dd>
                <dt className="muted">Dossiers</dt><dd style={{ margin: 0 }}>{selDocs.length}</dd>
                <dt className="muted">Code QR</dt><dd className="mono" style={{ margin: 0 }}>{sel.qrCode ?? "—"}</dd>
              </dl>
              <h3 style={{ margin: "0 0 8px", fontSize: 13, fontWeight: 600 }}>Contenu</h3>
              {selDocs.length === 0 && <p className="muted s13" style={{ margin: 0 }}>Boîte vide.</p>}
              <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
                {selDocs.map((d) => (
                  <li key={d.id}>
                    <Link to={`/dossiers/${d.id}`} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "8px 10px", background: "var(--soft)", border: "1px solid var(--line)", borderRadius: 8, fontSize: 13, color: "var(--ink)", textDecoration: "none" }}>
                      <span className="mono">{d.cote}</span><span className="muted">{typeName.get(d.documentTypeId)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>
              Clique sur une boîte pour voir son contenu, ou cherche une cote ou une référence de dossier.
              {writer && " Clique sur une place libre pour y ajouter une boîte."}
            </p>
          )}
        </aside>
      </div>

      {moving && sel && (
        <MoveBoxModal box={sel} shelves={allContainers.filter((c) => c.s.id !== sel.parentId)}
          onClose={() => setMoving(false)} onDone={reload} />
      )}
      {adding && boxLevel && (
        <AddBoxModal shelf={adding} levelId={boxLevel.id} orgs={data.orgs.filter((o) => o.status === "active")}
          onClose={() => setAdding(null)} onDone={(id) => { reload(); setSelId(id); }} />
      )}
    </div>
  );
}

function MoveBoxModal({ box, shelves, onClose, onDone }: {
  box: TreeNode; shelves: Container[]; onClose: () => void; onDone: () => void;
}) {
  const [to, setTo] = useState("");
  return (
    <FormModal title={`Déplacer ${box.cote}`} submitLabel="Déplacer" onClose={onClose}
      intro="Les dossiers suivent la boîte. Son code QR reste valable : il ne contient pas l'emplacement."
      onSubmit={async () => { await post(`/nodes/${box.id}/move`, { toParentId: to }); onDone(); }}>
      <Field label="Nouvel emplacement">
        <select className="input" required value={to} onChange={(e) => setTo(e.target.value)}>
          <option value="" disabled>Choisir…</option>
          {shelves.map(({ s, room, title }) => {
            const n = s.children.filter(live).length;
            const isFull = s.capacity !== null && n >= s.capacity;
            return <option key={s.id} value={s.id} disabled={isFull}>{room.label || room.cote}{s !== room ? ` › ${title}` : ""} ({n}{s.capacity ? `/${s.capacity}` : ""}){isFull ? " · pleine" : ""}</option>;
          })}
        </select>
      </Field>
    </FormModal>
  );
}

function AddBoxModal({ shelf, levelId, orgs, onClose, onDone }: {
  shelf: TreeNode; levelId: string; orgs: Organisation[]; onClose: () => void; onDone: (id: string) => void;
}) {
  const next = String(shelf.children.length + 1).padStart(2, "0");
  const [cote, setCote] = useState(`${shelf.cote}-B${next}`);
  const [orgId, setOrgId] = useState(orgs[0]?.id ?? "");
  const [virtual, setVirtual] = useState(false);
  const [label, setLabel] = useState("");
  return (
    <FormModal title={virtual ? "Nouvelle boîte virtuelle" : "Nouvelle boîte"} submitLabel="Créer" onClose={onClose}
      intro={<>Sur <span className="mono">{shelf.cote}</span>. Un code QR est généré pour l'étiquette.</>}
      onSubmit={async () => {
        const b = await post<{ id: string }>("/nodes", {
          parentId: shelf.id, levelTypeId: levelId, organisationId: orgId, cote, withQr: true,
          kind: virtual ? "virtual" : "standard", label: label || undefined,
        });
        onDone(b.id);
      }}>
      <label className="s13" style={{ display: "flex", gap: 8, alignItems: "flex-start", lineHeight: 1.45 }}>
        <input type="checkbox" checked={virtual} onChange={(e) => setVirtual(e.target.checked)} style={{ marginTop: 3 }} />
        <span><b style={{ fontWeight: 600 }}>Boîte virtuelle</b> : pour un objet rangé sans boîte (un gros registre posé sur l'étagère). Il occupe une place et reçoit des dossiers comme une boîte.</span>
      </label>
      <Field label="Société"><select className="input" required value={orgId} onChange={(e) => setOrgId(e.target.value)}>{orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></Field>
      <Field label="Cote"><input className="input mono" required value={cote} onChange={(e) => setCote(e.target.value)} /></Field>
      <Field label={virtual ? "Ce que c'est" : "Libellé (facultatif)"}><input className="input" required={virtual} value={label} onChange={(e) => setLabel(e.target.value)} placeholder={virtual ? "Registre des inscriptions 2010-2020" : ""} /></Field>
    </FormModal>
  );
}
