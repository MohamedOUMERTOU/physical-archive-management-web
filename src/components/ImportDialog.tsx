import { useEffect, useState } from "react";
import { ApiError, DocType, DocTypeFull, get, ImportMode, ImportReport, LevelType, Organisation, post, TreeNode } from "../api";
import { downloadRejected, downloadTemplate, ImportKind, ParsedFile, readImportFile } from "../excel";
import { flatten, useLoad } from "../lib";
import { ErrorBox, Icon, Loading } from "./ui";

const WORDS: Record<ImportKind, { title: string; one: string; many: string; route: string }> = {
  dossiers: { title: "Importer des dossiers", one: "dossier", many: "dossiers", route: "/documents/import" },
  boites: { title: "Importer des boîtes", one: "boîte", many: "boîtes", route: "/nodes/import" },
};

/**
 * Three steps: download the template, choose the filled file, read the check report.
 * The file is checked as soon as it is chosen. When some rows are wrong, two ways:
 * reject the whole file (nothing is created), or import the valid rows and export the wrong ones
 * to an Excel file, with the reason on each row, to correct and import again.
 */
export default function ImportDialog({ kind, onClose, onDone }: { kind: ImportKind; onClose: () => void; onDone: () => void }) {
  const w = WORDS[kind];
  const [file, setFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<ParsedFile | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [busy, setBusy] = useState<"" | "template" | "check" | "import">("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const [mode, setMode] = useState<ImportMode>("all");
  const [rejected, setRejected] = useState<number | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, busy]);

  // What the template lists as valid values.
  const refs = useLoad(async () => {
    const [orgs, types, tree, levels] = await Promise.all([
      get<Organisation[]>("/organisations"), get<DocType[]>("/document-types"), get<TreeNode[]>("/nodes/tree"), get<LevelType[]>("/level-types"),
    ]);
    const full = kind === "dossiers" ? await Promise.all(types.map((t) => get<DocTypeFull>(`/document-types/${t.id}`))) : [];
    const holders = new Set(levels.filter((l) => l.canHoldDocuments).map((l) => l.id));
    const nodes = flatten(tree).filter((n) => n.status === "active" && n.kind === "standard");
    return {
      orgs, types: full, levels,
      boxes: nodes.filter((n) => holders.has(n.levelTypeId)).map((n) => n.cote),
      boxOwners: Object.fromEntries(nodes.filter((n) => holders.has(n.levelTypeId)).map((n) => [n.cote, n.organisationId ?? ""])),
      places: nodes.filter((n) => !holders.has(n.levelTypeId)).map((n) => n.cote),
    };
  });

  const check = async (f: File) => {
    setFile(f); setParsed(null); setReport(null); setError(null); setDone(null); setRejected(null); setBusy("check");
    try {
      const p = await readImportFile(kind, f);
      setParsed(p);
      if (p.missingColumns.length) throw new Error(`Colonnes obligatoires absentes : ${p.missingColumns.join(", ")}. Partez du modèle.`);
      if (!p.rows.length) throw new Error("Aucune ligne à importer sous les titres de colonnes.");
      setReport(await post<ImportReport>(w.route, { rows: p.rows, dryRun: true }));
    } catch (e: any) {
      setError(e?.message ?? String(e));
    } finally { setBusy(""); }
  };

  const run = async () => {
    if (!parsed) return;
    setBusy("import"); setError(null);
    try {
      const r = await post<ImportReport>(w.route, { rows: parsed.rows, dryRun: false, mode });
      setReport(r); setDone(r.created); onDone();
      // valid rows imported: hand back the wrong ones as a file to correct
      if (mode === "valid") setRejected(await downloadRejected(kind, parsed, r));
    } catch (e: any) {
      // A row refused at creation time: the API sends back the report with that row's reason.
      const body = e instanceof ApiError ? (e.body as any) : null;
      if (body?.report) { setReport(body.report); onDone(); }
      setError(e?.message ?? String(e));
    } finally { setBusy(""); }
  };

  const bad = report?.lines.filter((l) => l.errors.length) ?? [];
  const allGood = !!report && report.valid === report.total && done === null;
  const mixed = !!report && done === null && bad.length > 0;
  const canImport = done === null && !!report && (allGood || (mixed && mode === "valid" && report.valid > 0));
  const label = (n: number) => `${n} ${n > 1 ? w.many : w.one}`;

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="modal import-modal" role="dialog" aria-modal="true" aria-label={w.title}>
        <h2>{w.title}</h2>
        <p className="muted s13" style={{ margin: "0 0 18px", lineHeight: 1.5 }}>
          Remplissez le modèle Excel, une ligne par {w.one}. Le fichier est vérifié en entier avant l'import.
          Si des lignes contiennent une erreur, vous choisissez : tout refuser, ou importer les lignes valides.
        </p>

        <ol className="import-steps">
          <li>
            <span className="import-num">1</span>
            <div className="import-body">
              <b>Télécharger le modèle</b>
              <span className="muted s13">Il contient les colonnes attendues, un exemple et les valeurs autorisées (sociétés, {kind === "dossiers" ? "types, boîtes" : "emplacements, niveaux"}).</span>
              <button type="button" className="btn sm" disabled={!refs.data || busy === "template"}
                onClick={async () => { setBusy("template"); try { await downloadTemplate(kind, refs.data!); } catch (e: any) { setError(e.message); } finally { setBusy(""); } }}>
                <Icon name="download" size={16} /> {refs.loading ? "Préparation…" : "Modèle Excel"}
              </button>
            </div>
          </li>
          <li>
            <span className="import-num">2</span>
            <div className="import-body">
              <b>Choisir le fichier rempli</b>
              <span className="muted s13">Format .xlsx. Seule la première feuille est lue ; la première ligne porte les titres des colonnes.</span>
              <label className={"import-drop" + (file ? " has-file" : "")}>
                <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) check(f); e.target.value = ""; }} />
                <Icon name="upload" size={18} />
                <span>{file ? file.name : "Cliquer pour choisir un fichier"}</span>
              </label>
            </div>
          </li>
          <li>
            <span className="import-num">3</span>
            <div className="import-body">
              <b>Vérifier puis importer</b>
              {busy === "check" && <Loading />}
              {!report && busy !== "check" && <span className="muted s13">Le rapport de vérification s'affiche ici.</span>}
              {report && (
                <div className="import-summary">
                  <span className="import-stat"><strong>{report.total}</strong> ligne{report.total > 1 ? "s" : ""}</span>
                  <span className="import-stat ok"><strong>{report.valid}</strong> prête{report.valid > 1 ? "s" : ""}</span>
                  <span className={"import-stat" + (bad.length ? " ko" : "")}><strong>{bad.length}</strong> avec erreur{bad.length > 1 ? "s" : ""}</span>
                </div>
              )}
              {parsed?.unknownColumns.length ? <span className="s13" style={{ color: "#92400E" }}>Colonnes ignorées : {parsed.unknownColumns.join(", ")}</span> : null}
            </div>
          </li>
        </ol>

        {bad.length > 0 && (
          <div className="import-errors">
            <table className="t">
              <thead><tr><th style={{ width: 70 }}>Ligne</th><th style={{ width: 170 }}>Cote</th><th>À corriger</th></tr></thead>
              <tbody>
                {bad.slice(0, 200).map((l) => (
                  <tr key={l.row}>
                    <td className="mono s13">{l.row}</td>
                    <td className="mono s13">{l.cote || <span className="muted">—</span>}</td>
                    <td className="s13"><ul className="import-err-list">{l.errors.map((m, i) => <li key={i}>{m}</li>)}</ul></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {bad.length > 200 && <p className="muted s13" style={{ padding: "8px 12px", margin: 0 }}>… et {bad.length - 200} autres lignes.</p>}
          </div>
        )}

        {mixed && (
          <fieldset className="import-mode">
            <legend>Des lignes contiennent une erreur. Que faire ?</legend>
            <label className={"import-mode-opt" + (mode === "all" ? " on" : "")}>
              <input type="radio" name="import-mode" checked={mode === "all"} onChange={() => setMode("all")} />
              <span><b>Tout refuser</b><span className="muted s13">Rien n'est importé. Corrigez le fichier puis choisissez-le de nouveau.</span></span>
            </label>
            <label className={"import-mode-opt" + (mode === "valid" ? " on" : "")}>
              <input type="radio" name="import-mode" checked={mode === "valid"} onChange={() => setMode("valid")} disabled={report!.valid === 0} />
              <span><b>Importer les lignes valides</b><span className="muted s13">
                {report!.valid === 0 ? "Aucune ligne n'est valide dans ce fichier."
                  : <>{label(report!.valid)} importé{kind === "boites" ? "e" : ""}{report!.valid > 1 ? "s" : ""} ; les {bad.length} ligne{bad.length > 1 ? "s" : ""} en erreur sont téléchargées dans un fichier Excel, avec la raison sur chaque ligne, pour les corriger et les importer plus tard.</>}
              </span></span>
            </label>
          </fieldset>
        )}

        {done !== null && (
          <div className="import-done">
            ✓ {done} {done > 1 ? w.many : w.one} importé{kind === "boites" ? "e" : ""}{done > 1 ? "s" : ""}.
            {rejected ? <> {rejected} ligne{rejected > 1 ? "s" : ""} rejetée{rejected > 1 ? "s" : ""} : fichier « lignes-rejetees » téléchargé.{" "}
              <button type="button" className="btn sm" onClick={() => parsed && report && downloadRejected(kind, parsed, report)}>
                <Icon name="download" size={14} /> Télécharger de nouveau
              </button></> : null}
          </div>
        )}
        {error && <div style={{ marginTop: 14 }}><ErrorBox error={error} /></div>}

        <div className="foot">
          <button type="button" className="btn" onClick={onClose} disabled={!!busy}>{done !== null ? "Fermer" : "Annuler"}</button>
          {canImport && (
            <button type="button" className="btn primary" onClick={run} disabled={!!busy}>
              {busy === "import" ? "Import…" : allGood ? `Importer ${label(report!.valid)}` : `Importer ${label(report!.valid)} et exporter ${bad.length} rejet${bad.length > 1 ? "s" : ""}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
