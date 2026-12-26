import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { get, LevelType, patch, post, TreeNode } from "../api";
import { useAuth } from "../auth";
import { ErrorBox, Loading } from "../components/ui";
import { Face, FACES, FloorPlan, NodeLayout, normalise, PlanItem, resolveLayout } from "../components/FloorPlan";
import { plural, useLoad } from "../lib";

const live = (n: TreeNode) => n.status !== "restituted" && n.status !== "destroyed";
const byCote = (a: TreeNode, b: TreeNode) => a.cote.localeCompare(b.cote, "fr", { numeric: true });
const initial = (name: string) => name.normalize("NFD").replace(/[̀-ͯ]/g, "").charAt(0).toUpperCase() || "X";
const same = (a: NodeLayout | null | undefined, b: NodeLayout | null | undefined) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** The furniture of a room (cabinets, racks, wall shelves) with how full each one is. */
export function furnitureOf(room: TreeNode, levels: LevelType[]): (PlanItem & { node: TreeNode })[] {
  const holder = new Set(levels.filter((l) => l.canHoldDocuments).map((l) => l.id));
  const isBox = (n: TreeNode) => holder.has(n.levelTypeId) || n.kind === "virtual";
  return room.children.filter((c) => live(c) && !isBox(c)).sort(byCote).map((node) => {
    let boxes = 0, cap = 0, capped = false;
    const walk = (n: TreeNode) => {
      const kids = n.children.filter(live);
      const inside = kids.filter(isBox).length;
      if (inside || n.capacity) { boxes += inside; if (n.capacity) { cap += n.capacity; capped = true; } }
      kids.filter((k) => !isBox(k)).forEach(walk);
    };
    walk(node);
    const short = node.cote.startsWith(room.cote + "-") ? node.cote.slice(room.cote.length + 1) : node.cote;
    return {
      node, id: node.id, code: short, title: `${node.label || node.cote} · ${plural(boxes, "boîte")}`,
      layout: (node as TreeNode & { layout?: NodeLayout | null }).layout ?? null, fill: capped && cap ? Math.min(1, boxes / cap) : null,
    };
  });
}

/** Admin: say which wall each cabinet stands against, in what order, and slide it a little along the wall. */
export default function RoomPlan() {
  const { id } = useParams();
  const { user } = useAuth();
  const [layout, setLayout] = useState<Map<string, NodeLayout>>(new Map());
  const [sel, setSel] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { data, error: loadError, loading, reload } = useLoad(async () => {
    const [tree, levels] = await Promise.all([get<TreeNode[]>("/nodes/tree"), get<LevelType[]>("/level-types")]);
    return { room: tree.find((r) => r.id === id) ?? null, levels: [...levels].sort((a, b) => a.depth - b.depth) };
  }, [id]);

  const items = useMemo(() => (data?.room ? furnitureOf(data.room, data.levels) : []), [data]);
  const saved = useMemo(() => resolveLayout(items), [items]);
  useEffect(() => { setLayout(saved); setSel((s) => s ?? items[0]?.id ?? null); }, [saved, items]);

  if (user?.role !== "admin") return <div className="page"><div className="card empty">Le plan des salles est réglé par l'administrateur.</div></div>;
  if (loading && !data) return <div className="page"><Loading /></div>;
  if (!data) return <div className="page"><ErrorBox error={loadError} /></div>;
  const { room, levels } = data;
  if (!room) return <div className="page"><div className="card empty">Salle introuvable. <Link to="/salles">Retour aux salles</Link></div></div>;

  const roomDepth = levels.find((l) => l.id === room.levelTypeId)?.depth ?? 0;
  const furnitureLevel = levels.find((l) => l.depth > roomDepth && !l.canHoldDocuments);
  const changed = items.filter((it) => !same(it.layout, layout.get(it.id)));
  const cur = sel ? layout.get(sel) : undefined;
  const curItem = items.find((i) => i.id === sel);
  const onFace = (f: Face) => [...layout.values()].filter((l) => l.face === f).length;
  const vertical = cur?.face === "f2" || cur?.face === "f4";

  const update = (fn: (m: Map<string, NodeLayout>) => void) => { const m = new Map(layout); fn(m); setLayout(normalise(m)); setNotice(null); };
  const setFace = (f: Face) => sel && cur && cur.face !== f && update((m) => m.set(sel, { face: f, order: onFace(f) + 1, offset: 0 }));
  const shift = (d: -1 | 1) => sel && cur && update((m) => {
    const other = [...m.entries()].find(([, l]) => l.face === cur.face && l.order === cur.order + d);
    if (!other) return;
    m.set(other[0], { ...other[1], order: cur.order });
    m.set(sel, { ...cur, order: cur.order + d });
  });
  const slide = (offset: number) => sel && cur && update((m) => m.set(sel, { ...cur, offset: Math.max(-100, Math.min(100, offset)) }));

  const save = async () => {
    setBusy(true); setError(null);
    try {
      for (const it of changed) await patch(`/nodes/${it.id}`, { layout: layout.get(it.id) ?? null });
      setNotice(`Plan enregistré : ${plural(changed.length, "meuble")} mis à jour.`);
      await reload();
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  const addHere = async (f: Face) => {
    if (!furnitureLevel) return;
    setBusy(true); setError(null);
    try {
      const n = room.children.filter((c) => c.levelTypeId === furnitureLevel.id).length + 1;
      const created = await post<{ id: string; cote: string }>("/nodes", {
        parentId: room.id, levelTypeId: furnitureLevel.id, label: `${furnitureLevel.name} ${n}`,
        cote: `${room.cote}-${initial(furnitureLevel.name)}${String(n).padStart(2, "0")}`,
      });
      await patch(`/nodes/${created.id}`, { layout: { face: f, order: onFace(f) + 1, offset: 0 } });
      // keep the unsaved moves of the others: save them too, then reload everything
      for (const it of changed) await patch(`/nodes/${it.id}`, { layout: layout.get(it.id) ?? null });
      setSel(created.id);
      setNotice(`${furnitureLevel.name} ${created.cote} ajoutée sur ${FACES.find((x) => x.key === f)!.label}. Ajoutez ses étagères et boîtes dans Structure de l'archive.`);
      await reload();
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="page" style={{ maxWidth: 1440 }}>
      <div className="page-head">
        <div>
          <p className="eyebrow"><Link to="/salles">Salles</Link> › {room.label || room.cote}</p>
          <h1 className="title">Plan de {room.label || room.cote}</h1>
          <p className="muted" style={{ margin: "6px 0 0", fontSize: 14 }}>Placez chaque meuble contre sa face ou au centre, dans l'ordre réel, puis faites-le glisser un peu si besoin.</p>
        </div>
        <div className="actions">
          <button className="btn" disabled={!changed.length || busy} onClick={() => setLayout(saved)}>Annuler les changements</button>
          <button className="btn primary" disabled={!changed.length || busy} onClick={save}>{changed.length ? `Enregistrer le plan (${plural(changed.length, "meuble")})` : "Plan enregistré"}</button>
        </div>
      </div>
      {notice && <div className="notice" role="status" style={{ marginBottom: 16 }}>{notice}</div>}
      <ErrorBox error={error} />

      {items.length === 0 ? (
        <div className="card empty" style={{ marginTop: 16 }}>
          Cette salle n'a pas encore de meuble.{" "}
          {furnitureLevel
            ? <button className="btn sm" disabled={busy} onClick={() => addHere("f1")}>+ Ajouter une {furnitureLevel.name.toLowerCase()} sur la face 1</button>
            : <Link to="/structure">Définissez d'abord vos niveaux</Link>}
        </div>
      ) : (
        <div className="row" style={{ alignItems: "flex-start", marginTop: 16 }}>
          <section className="card" style={{ flex: "1 1 760px", minWidth: 0, overflowX: "auto", padding: 18 }} aria-label={`Plan de ${room.label || room.cote}`}>
            <FloorPlan scale={0.9} items={items} layout={layout} selectedId={sel} onSelect={setSel} onSlide={(id, o) => { setSel(id); const l = layout.get(id); if (l) update((m) => m.set(id, { ...l, offset: o })); }} />
          </section>

          <aside style={{ flex: "0 1 320px", minWidth: 280, display: "flex", flexDirection: "column", gap: 16 }}>
            <section className="card" style={{ padding: 18 }}>
              <h2 style={{ margin: "0 0 10px", fontSize: 16 }}>Meubles par face</h2>
              {FACES.map((f) => (
                <div key={f.key} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 0", borderTop: "1px solid #F1F5F9" }}>
                  <span style={{ flex: 1, fontSize: 14 }}>{f.label}</span>
                  <b style={{ width: 24, textAlign: "center" }}>{onFace(f.key)}</b>
                  {furnitureLevel && <button className="btn sm" disabled={busy} onClick={() => addHere(f.key)} aria-label={`Ajouter une ${furnitureLevel.name.toLowerCase()} : ${f.label}`}>+ Ajouter</button>}
                </div>
              ))}
              <p className="s13 muted" style={{ margin: "10px 0 0" }}>{plural(items.length, "meuble")} dans la salle. Pour en retirer un, passez par Structure de l'archive.</p>
            </section>

            {cur && curItem && (
              <section className="card" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 12 }} aria-label="Meuble sélectionné">
                <div>
                  <p className="s13 muted" style={{ margin: 0 }}>Meuble sélectionné</p>
                  <h2 className="mono" style={{ margin: "2px 0 0", fontSize: 19 }}>{curItem.node.cote}</h2>
                  <p className="s13" style={{ margin: "2px 0 0" }}>{curItem.title}</p>
                </div>
                <div role="radiogroup" aria-label="Face" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {FACES.map((f) => (
                    <button key={f.key} type="button" role="radio" aria-checked={cur.face === f.key} onClick={() => setFace(f.key)}
                      className={"btn sm" + (cur.face === f.key ? " primary" : "")}>{f.short}</button>
                  ))}
                </div>
                <p className="s13" style={{ margin: 0 }}>Position {cur.order} sur {onFace(cur.face)}</p>
                <div className="actions">
                  <button className="btn sm" disabled={cur.order <= 1} onClick={() => shift(-1)}>{vertical ? "▲ Avant" : "◀ Avant"}</button>
                  <button className="btn sm" disabled={cur.order >= onFace(cur.face)} onClick={() => shift(1)}>{vertical ? "Après ▼" : "Après ▶"}</button>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <span className="s13" style={{ fontWeight: 600 }}>Glisser le long de la face</span>
                  <div className="actions">
                    <button className="btn sm" onClick={() => slide(cur.offset - 20)} aria-label="Glisser vers le début">{vertical ? "▲" : "◀"}</button>
                    <input type="range" min={-100} max={100} step={5} value={cur.offset} onChange={(e) => slide(Number(e.target.value))} aria-label="Décalage" style={{ flex: 1 }} />
                    <button className="btn sm" onClick={() => slide(cur.offset + 20)} aria-label="Glisser vers la fin">{vertical ? "▼" : "▶"}</button>
                  </div>
                  <span className="s13 muted">{cur.offset === 0 ? "Centré dans sa place." : `Décalé de ${Math.abs(cur.offset)} % vers ${cur.offset < 0 ? "le début" : "la fin"}.`} Vous pouvez aussi le faire glisser sur le plan.</span>
                  {cur.offset !== 0 && <button className="btn sm" style={{ alignSelf: "flex-start" }} onClick={() => slide(0)}>Recentrer</button>}
                </div>
              </section>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
