import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Doc, DocType, get, LevelType, Organisation, post, TreeNode } from "../api";
import { canWrite, useAuth } from "../auth";
import { Chip, ErrorBox, Field, FormModal, Loading } from "../components/ui";
import { flatten, orgColors, plural, useLoad } from "../lib";

const NEARLY = 0.9;
const live = (n: TreeNode) => n.status !== "restituted" && n.status !== "destroyed";
const byCote = (a: TreeNode, b: TreeNode) => a.cote.localeCompare(b.cote, "fr", { numeric: true });

/** "Salle 1 · plan des étagères": every shelf of a room with its boxes, coloured by company. */
export default function Rooms() {
  const { user } = useAuth();
  const writer = canWrite(user);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [selId, setSelId] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const [adding, setAdding] = useState<TreeNode | null>(null);
  const [addingShelf, setAddingShelf] = useState(false);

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
            ? <>Créez les niveaux et la salle dans <Link to="/administration#salles">Administration</Link>, puis revenez ici pour ajouter étagères et boîtes.</>
            : "Un administrateur doit d'abord créer la salle."}
        </div>
      </div>
    );
  }

  const needle = q.trim().toUpperCase();
  const shelves = room.children.filter(live).sort(byCote);
  const boxMatches = (b: TreeNode) => {
    if (!needle) return false;
    const docs = docsByBox.get(b.id) ?? [];
    return b.cote.toUpperCase().includes(needle) || color(b.organisationId).name.toUpperCase().includes(needle)
      || docs.some((d) => d.cote.toUpperCase().includes(needle) || (d.title ?? "").toUpperCase().includes(needle));
  };

  let stored = 0, free = 0, full = 0, matches = 0;
  const cards = shelves.map((s) => {
    const boxes = s.children.filter(live).sort(byCote);
    const cap = s.capacity ?? boxes.length;
    stored += boxes.length;
    free += Math.max(0, cap - boxes.length);
    const nearly = cap > 0 && boxes.length / cap >= NEARLY;
    if (nearly) full++;
    for (const b of boxes) if (boxMatches(b)) matches++;
    return { s, boxes, cap, nearly };
  });

  const allNodes = flatten(data.tree);
  const sel = allNodes.find((n) => n.id === selId) ?? null;
  const selDocs = sel ? docsByBox.get(sel.id) ?? [] : [];
  const pathOf = (n: TreeNode) => n.path.split("/").map((id) => allNodes.find((x) => x.id === id)?.cote).filter(Boolean).join(" › ");
  const boxLevel = data.levels.find((l) => l.canHoldDocuments);
  const shelfLevel = data.levels.find((l) => l.depth === (data.levels.find((x) => x.id === room.levelTypeId)?.depth ?? 0) + 1);

  return (
    <div className="page" style={{ maxWidth: 1440 }}>
      <header className="page-head">
        <div>
          <p className="eyebrow">Cabinet · Archives physiques</p>
          <h1 className="title" style={{ fontSize: 30 }}>{room.label || room.cote} · plan des étagères</h1>
        </div>
        <div className="actions" style={{ gap: 10 }}>
          {rooms.length > 1 && (
            <select className="input" style={{ width: "auto" }} value={room.id} onChange={(e) => { setRoomId(e.target.value); setSelId(null); }} aria-label="Salle">
              {rooms.map((r) => <option key={r.id} value={r.id}>{r.label || r.cote}</option>)}
            </select>
          )}
          <label htmlFor="q" className="s13 muted">Rechercher</label>
          <input id="q" type="search" className="input" style={{ width: 280, maxWidth: "100%" }} value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="Cote, société ou référence…" />
          <span className="s13 muted" style={{ minWidth: 120 }}>{needle ? `${plural(matches, "boîte")} trouvée${matches > 1 ? "s" : ""}` : ""}</span>
        </div>
      </header>

      <ErrorBox error={error} />

      <div className="stats" style={{ gap: 12, marginBottom: 16 }}>
        <div className="stat"><div className="k">Étagères</div><div className="v" style={{ fontSize: 26 }}>{shelves.length}</div></div>
        <div className="stat"><div className="k">Boîtes rangées</div><div className="v" style={{ fontSize: 26 }}>{stored}</div></div>
        <div className="stat"><div className="k">Places libres</div><div className="v" style={{ fontSize: 26 }}>{free}</div></div>
        <div className="stat"><div className="k">Étagères presque pleines</div><div className="v" style={{ fontSize: 26, color: "#B91C1C" }}>{full}</div></div>
      </div>

      <div className="legend">
        {data.orgs.map((o) => <span key={o.id}><span className="dot" style={{ background: color(o.id).color }} />{o.name}</span>)}
        <span><span className="dot" style={{ border: "1px dashed #94A3B8" }} />Place libre</span>
        <span><span className="dot slot off" style={{ background: "#64748B", height: 14 }} />Perdue ou abîmée</span>
        <span><span className="dot" style={{ background: "#DC2626" }} />Presque pleine (90 % et plus)</span>
        {writer && shelfLevel && <button className="btn sm" style={{ marginLeft: "auto" }} onClick={() => setAddingShelf(true)}>+ Nouvelle étagère</button>}
      </div>

      <div className="row">
        <main className="shelves">
          {cards.length === 0 && <div className="card empty">Cette salle n'a pas encore d'étagère.</div>}
          {cards.map(({ s, boxes, cap, nearly }) => (
            <section key={s.id} className={"shelf" + (nearly ? " nearly" : "")}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                <h2>{s.label || s.cote}</h2>
                <span className="small muted">{boxes.length}{s.capacity ? ` / ${cap}` : ""} boîte{boxes.length > 1 ? "s" : ""}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "2px 0 8px" }}>
                <span className="mono" style={{ fontSize: 11, color: "#64748B" }}>{s.cote}</span>
                {nearly && <span className="pill-bad">Presque pleine</span>}
              </div>
              <div className="bar"><div style={{ width: `${cap ? Math.round((boxes.length / cap) * 100) : 0}%`, background: nearly ? "#DC2626" : "#334155" }} /></div>
              <div className="slots">
                {boxes.map((b) => {
                  const c = color(b.organisationId);
                  const hit = boxMatches(b);
                  const n = docsByBox.get(b.id)?.length ?? 0;
                  return (
                    <button key={b.id} type="button" title={b.cote} onClick={() => setSelId(b.id)}
                      className={"slot" + (hit ? " hit" : "") + (b.status !== "active" ? " off" : "")}
                      aria-label={`Boîte ${b.cote}, société ${c.name}, ${plural(n, "dossier")}${b.status !== "active" ? `, ${b.status === "lost" ? "perdue" : "abîmée"}` : ""}`}
                      style={{ background: c.color, opacity: needle && !hit ? 0.2 : 1, outline: sel?.id === b.id ? "3px solid #0F172A" : "none" }} />
                  );
                })}
                {Array.from({ length: Math.max(0, cap - boxes.length) }, (_, i) =>
                  writer && boxLevel
                    ? <button key={i} type="button" className="slot free" style={{ cursor: "pointer" }} aria-label={`Place libre sur ${s.cote} : ajouter une boîte`} title="Ajouter une boîte" onClick={() => setAdding(s)} />
                    : <div key={i} className="slot free" aria-hidden="true" />,
                )}
              </div>
            </section>
          ))}
        </main>

        <aside className="card" style={{ flex: "1 1 300px", minWidth: 0, padding: 20, position: "sticky", top: 16 }}>
          {sel ? (
            <>
              <p className="muted small" style={{ margin: 0 }}>Boîte sélectionnée</p>
              <h2 className="mono" style={{ margin: "4px 0 10px", fontSize: 22 }}>{sel.cote}</h2>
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
                    <Link to={`/dossiers/${d.id}`} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "8px 10px", background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 8, fontSize: 13, color: "#0F172A", textDecoration: "none" }}>
                      <span className="mono">{d.cote}</span><span className="muted">{typeName.get(d.documentTypeId)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="actions" style={{ marginTop: 16 }}>
                {writer && <button type="button" className="btn primary" onClick={() => setMoving(true)}>Déplacer la boîte</button>}
                {sel.qrCode && <Link className="btn" to={`/scan/${encodeURIComponent(sel.qrCode)}`}>Scanner</Link>}
                {writer && (sel.status === "active" || sel.status === "damaged") && <Link className="btn" to={`/incidents?signaler=box:${sel.id}`}>Signaler un incident</Link>}
                <button type="button" className="btn" onClick={() => setSelId(null)}>Fermer</button>
              </div>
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
        <MoveBoxModal box={sel} shelves={rooms.flatMap((r) => r.children.filter((s) => live(s) && s.id !== sel.parentId).sort(byCote).map((s) => ({ s, room: r })))}
          onClose={() => setMoving(false)} onDone={reload} />
      )}
      {adding && boxLevel && (
        <AddBoxModal shelf={adding} levelId={boxLevel.id} orgs={data.orgs.filter((o) => o.status === "active")}
          onClose={() => setAdding(null)} onDone={(id) => { reload(); setSelId(id); }} />
      )}
      {addingShelf && shelfLevel && (
        <AddShelfModal room={room} levelId={shelfLevel.id} onClose={() => setAddingShelf(false)} onDone={reload} />
      )}
    </div>
  );
}

function MoveBoxModal({ box, shelves, onClose, onDone }: {
  box: TreeNode; shelves: { s: TreeNode; room: TreeNode }[]; onClose: () => void; onDone: () => void;
}) {
  const [to, setTo] = useState("");
  return (
    <FormModal title={`Déplacer ${box.cote}`} submitLabel="Déplacer" onClose={onClose}
      intro="Les dossiers suivent la boîte. Son code QR reste valable : il ne contient pas l'emplacement."
      onSubmit={async () => { await post(`/nodes/${box.id}/move`, { toParentId: to }); onDone(); }}>
      <Field label="Nouvelle étagère">
        <select className="input" required value={to} onChange={(e) => setTo(e.target.value)}>
          <option value="" disabled>Choisir…</option>
          {shelves.map(({ s, room }) => {
            const n = s.children.filter(live).length;
            const isFull = s.capacity !== null && n >= s.capacity;
            return <option key={s.id} value={s.id} disabled={isFull}>{room.label || room.cote} › {s.label || s.cote} ({n}{s.capacity ? `/${s.capacity}` : ""}){isFull ? " · pleine" : ""}</option>;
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

function AddShelfModal({ room, levelId, onClose, onDone }: { room: TreeNode; levelId: string; onClose: () => void; onDone: () => void }) {
  const next = String(room.children.length + 1).padStart(2, "0");
  const [cote, setCote] = useState(`${room.cote}-E${next}`);
  const [capacity, setCapacity] = useState("12");
  return (
    <FormModal title="Nouvelle étagère" submitLabel="Créer l'étagère" onClose={onClose} intro={`Dans ${room.label || room.cote}.`}
      onSubmit={async () => {
        await post("/nodes", { parentId: room.id, levelTypeId: levelId, cote, label: `Étagère ${next}`, capacity: capacity ? Number(capacity) : undefined });
        onDone();
      }}>
      <Field label="Cote"><input className="input mono" required value={cote} onChange={(e) => setCote(e.target.value)} /></Field>
      <Field label="Capacité (boîtes)"><input className="input" type="number" min={1} value={capacity} onChange={(e) => setCapacity(e.target.value)} /></Field>
    </FormModal>
  );
}
