import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import QRCode from "qrcode";
import { get, LevelType, Organisation, TreeNode } from "../api";
import { useAuth } from "../auth";
import { ErrorBox, Icon, Loading } from "../components/ui";
import { flatten, orgColors, useLoad } from "../lib";

/** Sheet formats, A4 portrait. Sizes in mm; the grid fills the page exactly. */
const FORMATS = {
  grande: { name: "Grande · 8 par page (105 × 74 mm)", cols: 2, rows: 4, w: 105, h: 74 },
  moyenne: { name: "Moyenne · 14 par page (105 × 42 mm)", cols: 2, rows: 7, w: 105, h: 42.4 },
  petite: { name: "Petite · 24 par page (70 × 37 mm)", cols: 3, rows: 8, w: 70, h: 37.1 },
} as const;
type FormatKey = keyof typeof FORMATS;

type Label = { id: string; cote: string; code: string; qrText: string; level: string; label: string | null; org: { name: string; color: string } | null; path: string };

/**
 * Printable sheets of QR labels for a place and what it contains (/etiquettes?depuis=<id>), or for chosen places
 * (?ids=a,b). A box's QR carries its opaque code (scan); another place's QR carries its cote (header search).
 */
export default function Labels() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const from = params.get("depuis");
  const ids = params.get("ids")?.split(",").filter(Boolean) ?? [];
  const [format, setFormat] = useState<FormatKey>(() => (localStorage.getItem("archives.labels.format") as FormatKey) || "grande");
  const [scope, setScope] = useState<"boites" | "tout">("boites");
  const [skip, setSkip] = useState(0);
  const [cutLines, setCutLines] = useState(true);
  const [svgs, setSvgs] = useState<Record<string, string>>({});
  useEffect(() => localStorage.setItem("archives.labels.format", format), [format]);

  const { data, error, loading } = useLoad(async () => {
    const [tree, orgs, levels] = await Promise.all([get<TreeNode[]>("/nodes/tree"), get<Organisation[]>("/organisations"), get<LevelType[]>("/level-types")]);
    return { all: flatten(tree), orgs, levels };
  });

  const labels: Label[] = useMemo(() => {
    if (!data) return [];
    const byId = new Map(data.all.map((n) => [n.id, n]));
    const level = new Map(data.levels.map((l) => [l.id, l]));
    const color = orgColors(data.orgs);
    let chosen: TreeNode[];
    if (ids.length) chosen = ids.map((i) => byId.get(i)).filter((n): n is TreeNode => !!n);
    else if (from && byId.get(from)) chosen = flatten([byId.get(from)!]);
    else chosen = data.all;
    chosen = chosen.filter((n) => n.status === "active" && n.kind === "standard");
    if (scope === "boites" && !ids.length) chosen = chosen.filter((n) => level.get(n.levelTypeId)?.canHoldDocuments);
    if (!ids.length) chosen = [...chosen].sort((a, b) => a.cote.localeCompare(b.cote, "fr", { numeric: true }));
    return chosen.map((n) => {
      const ancestors = n.path.split("/").slice(0, -1).map((a) => byId.get(a)).filter(Boolean) as TreeNode[];
      const org = n.organisationId ? color(n.organisationId) : null;
      return {
        id: n.id, cote: n.cote, code: n.qrCode ?? n.cote, qrText: n.qrCode ?? n.cote, level: level.get(n.levelTypeId)?.name ?? "",
        label: n.label, org: org ? { name: org.name, color: org.color } : null,
        path: ancestors.map((a) => a.label || a.cote).join(" › "),
      };
    });
  }, [data, from, ids.join(","), scope]);

  useEffect(() => {
    let live = true;
    Promise.all(labels.map(async (l) => [l.id, await QRCode.toString(l.qrText, { type: "svg", margin: 0, errorCorrectionLevel: "M" })] as const))
      .then((pairs) => { if (live) setSvgs(Object.fromEntries(pairs)); });
    return () => { live = false; };
  }, [labels]);

  if (loading && !data) return <Loading />;
  if (!data) return <div className="page"><ErrorBox error={error} /></div>;

  const f = FORMATS[format];
  const perPage = f.cols * f.rows;
  const cells: (Label | null)[] = [...Array(Math.min(skip, perPage - 1)).fill(null), ...labels];
  const pages = Array.from({ length: Math.max(1, Math.ceil(cells.length / perPage)) }, (_, p) => cells.slice(p * perPage, (p + 1) * perPage));
  const root = from ? data.all.find((n) => n.id === from) : null;
  const small = format === "petite";

  return (
    <div className="print-root">
      <style>{`@page { size: A4 portrait; margin: 0; }`}</style>
      <div className="print-toolbar">
        <Link to={user?.role === "admin" ? "/structure" : "/salles"} className="btn sm">‹ Retour</Link>
        <span className="print-toolbar-title">Étiquettes{root ? ` · ${root.label || root.cote}` : ""} — {labels.length} étiquette{labels.length > 1 ? "s" : ""}, {pages.length} page{pages.length > 1 ? "s" : ""}</span>
        <select className="input sm" value={format} onChange={(e) => setFormat(e.target.value as FormatKey)} aria-label="Format des étiquettes">
          {Object.entries(FORMATS).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}
        </select>
        {!ids.length && (
          <select className="input sm" value={scope} onChange={(e) => setScope(e.target.value as "boites" | "tout")} aria-label="Étiquettes à imprimer">
            <option value="boites">Boîtes seulement</option>
            <option value="tout">Tous les emplacements</option>
          </select>
        )}
        <label className="print-opt">Commencer à la case
          <input className="input sm" type="number" min={1} max={perPage} value={skip + 1} onChange={(e) => setSkip(Math.max(0, Math.min(perPage - 1, Number(e.target.value) - 1)))} style={{ width: 64 }} />
        </label>
        <label className="print-opt"><input type="checkbox" checked={cutLines} onChange={(e) => setCutLines(e.target.checked)} /> Traits de coupe</label>
        <button className="btn primary sm" onClick={() => window.print()} disabled={!labels.length}><Icon name="printer" size={16} /> Imprimer</button>
      </div>

      {!labels.length && <div className="page"><div className="empty">Aucune étiquette à imprimer ici{scope === "boites" ? " : aucune boîte. Choisissez « Tous les emplacements »." : "."}</div></div>}

      {labels.length > 0 && pages.map((cellsOfPage, p) => (
        <div key={p} className={"print-sheet label-sheet" + (cutLines ? " cut" : "")}
          style={{ gridTemplateColumns: `repeat(${f.cols}, ${f.w}mm)`, gridTemplateRows: `repeat(${f.rows}, ${f.h}mm)` }}>
          {cellsOfPage.map((l, i) => l ? (
            <div key={l.id} className={"qr-label" + (small ? " small" : "")} style={{ ["--band" as string]: l.org?.color ?? "#94A3B8" }}>
              <div className="qr-band" />
              <div className="qr-main">
                <div className="qr-code" dangerouslySetInnerHTML={{ __html: svgs[l.id] ?? "" }} />
                <div className="qr-text">
                  <div className="qr-level">{l.level}{l.org ? <> · <b>{l.org.name}</b></> : null}</div>
                  <div className="qr-cote">{l.cote}</div>
                  {!small && l.label && <div className="qr-name">{l.label}</div>}
                  {!small && l.path && <div className="qr-path">{l.path}</div>}
                  <div className="qr-id">{l.code !== l.cote ? l.code : user?.tenantName}</div>
                </div>
              </div>
            </div>
          ) : <div key={"blank" + i} className="qr-label blank" />)}
        </div>
      ))}
    </div>
  );
}
