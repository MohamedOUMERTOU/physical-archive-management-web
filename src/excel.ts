// Excel templates and reading for the imports. The libraries load only when someone imports (lazy chunks).
import { DocTypeFull, ImportReport, LevelType, Organisation } from "./api";

export type ImportKind = "dossiers" | "boites";

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();

/** Last column of a rejected-rows file; ignored when that file is imported again. */
export const ERROR_COLUMN = "Erreurs à corriger";

/** Fixed columns of each template: header shown in Excel → field sent to the API. */
const COLUMNS: Record<ImportKind, { header: string; key: string; aliases: string[]; width: number; required?: boolean }[]> = {
  dossiers: [
    { header: "Société", key: "societe", aliases: ["societe", "client", "service"], width: 18, required: true },
    { header: "Type de dossier", key: "type", aliases: ["type de dossier", "type"], width: 20, required: true },
    { header: "Boîte", key: "boite", aliases: ["boite", "cote de la boite", "carton"], width: 16, required: true },
    { header: "Cote", key: "cote", aliases: ["cote", "cote du dossier", "reference"], width: 20, required: true },
    { header: "Série", key: "serie", aliases: ["serie"], width: 18 },
    { header: "Numéro", key: "numero", aliases: ["numero", "n°", "no", "num"], width: 10 },
    { header: "Titre", key: "titre", aliases: ["titre", "intitule", "objet"], width: 30 },
    { header: "Date du document", key: "date", aliases: ["date du document", "date", "date de cloture"], width: 16 },
  ],
  boites: [
    { header: "Emplacement parent", key: "parent", aliases: ["emplacement parent", "parent", "etagere", "armoire"], width: 20, required: true },
    { header: "Cote", key: "cote", aliases: ["cote", "cote de la boite"], width: 18, required: true },
    { header: "Libellé", key: "libelle", aliases: ["libelle", "nom", "description"], width: 26 },
    { header: "Société", key: "societe", aliases: ["societe", "client", "service"], width: 18 },
    { header: "Capacité", key: "capacite", aliases: ["capacite", "places"], width: 10 },
    { header: "Niveau", key: "niveau", aliases: ["niveau"], width: 14 },
  ],
};

export type TemplateRefs = {
  orgs: Organisation[];
  types: DocTypeFull[];
  boxes: string[];     // cotes of the boxes (dossiers template) …
  boxOwners: Record<string, string>; // box cote → organisation id, to build a valid example
  places: string[];    // … or of the places that can hold boxes (boites template)
  levels: LevelType[];
};

const head = (value: string) => ({ value, fontWeight: "bold" as const, backgroundColor: "#0F1B3D", textColor: "#FFFFFF" });
const sub = (value: string) => ({ value, fontWeight: "bold" as const, backgroundColor: "#E2E8F0" });

/** Builds and downloads the template: an empty first sheet to fill, an example, and the lists of valid values. */
export async function downloadTemplate(kind: ImportKind, refs: TemplateRefs) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const fixed = COLUMNS[kind];
  const fieldLabels = kind === "dossiers" ? [...new Set(refs.types.flatMap((t) => t.fields.map((f) => f.label)))] : [];
  const headers = [...fixed.map((c) => c.header), ...fieldLabels];
  const widths = [...fixed.map((c) => ({ width: c.width })), ...fieldLabels.map(() => ({ width: 18 }))];

  const activeOrgs = refs.orgs.filter((o) => o.status === "active");
  // The example must pass the checks: a box that belongs to the example's company.
  const exOrg = activeOrgs.find((o) => refs.boxes.some((b) => refs.boxOwners[b] === o.id)) ?? activeOrgs[0];
  const exBox = refs.boxes.find((b) => refs.boxOwners[b] === exOrg?.id) ?? refs.boxes[0];
  const example: (string | number | null)[] = kind === "dossiers"
    ? [exOrg?.name ?? "Ma société", refs.types[0]?.name ?? "Facture", exBox ?? "S1-E01-B01", "EXEMPLE-2026-001", "EXEMPLE-2026", 1, "Dossier d'exemple", "31/12/2025",
      ...fieldLabels.map((l) => {
        const f = refs.types[0]?.fields.find((x) => x.label === l);
        if (!f) return null;
        return f.dataType === "select" || f.dataType === "multiselect" ? f.options?.[0] ?? "" : f.dataType === "date" ? "15/01/2025" : f.dataType === "number" ? 100 : f.dataType === "boolean" ? "oui" : "Texte";
      })]
    : [refs.places[0] ?? "S1-E01", "S1-E01-B01", "Factures 2024", activeOrgs[0]?.name ?? "Ma société", null, null];

  const lists: { title: string; values: string[] }[] = kind === "dossiers"
    ? [
      { title: "Sociétés", values: activeOrgs.map((o) => o.name) },
      { title: "Types de dossiers", values: refs.types.map((t) => t.name) },
      { title: "Boîtes", values: refs.boxes },
    ]
    : [
      { title: "Emplacements parents", values: refs.places },
      { title: "Sociétés", values: activeOrgs.map((o) => o.name) },
      { title: "Niveaux", values: refs.levels.map((l) => l.name) },
    ];
  const longest = Math.max(...lists.map((l) => l.values.length), 0);
  const listRows = [lists.map((l) => head(l.title)), ...Array.from({ length: longest }, (_, i) => lists.map((l) => l.values[i] ?? null))];

  const sheets: any[] = [
    { sheet: kind === "dossiers" ? "Dossiers" : "Boîtes", data: [headers.map(head)], columns: widths },
    { sheet: "Exemple", data: [headers.map(head), example], columns: widths },
    { sheet: "Listes", data: listRows, columns: lists.map(() => ({ width: 26 })) },
  ];
  if (kind === "dossiers") {
    const fieldRows: any[][] = [[head("Type de dossier"), head("Champ"), head("Obligatoire"), head("Format ou valeurs")]];
    for (const t of refs.types) {
      if (!t.fields.length) fieldRows.push([sub(t.name), "—", null, "Pas de champ propre"]);
      for (const f of t.fields) fieldRows.push([t.name, f.label, f.required ? "oui" : "non", describe(f.dataType, f.options)]);
    }
    sheets.push({ sheet: "Champs par type", data: fieldRows, columns: [{ width: 24 }, { width: 24 }, { width: 12 }, { width: 50 }] });
  }
  await writeXlsxFile(sheets).toFile(kind === "dossiers" ? "modele-import-dossiers.xlsx" : "modele-import-boites.xlsx");
}

function describe(type: string, options: string[] | null) {
  switch (type) {
    case "date": return "Date JJ/MM/AAAA";
    case "number": return "Nombre";
    case "boolean": return "oui / non";
    case "select": return "Une valeur parmi : " + (options ?? []).join(", ");
    case "multiselect": return "Une ou plusieurs valeurs séparées par ; parmi : " + (options ?? []).join(", ");
    default: return "Texte libre";
  }
}

export type ParsedFile = { rows: Record<string, unknown>[]; unknownColumns: string[]; missingColumns: string[]; sheet: string };

/**
 * Reads the first sheet of the file. The first row holds the column titles (any order, accents and case ignored).
 * For folders, a title that is not a fixed column is taken as a custom field of the type (sent in "champs").
 */
export async function readImportFile(kind: ImportKind, file: File): Promise<ParsedFile> {
  const { default: readXlsxFile } = await import("read-excel-file/browser");
  const sheets = await readXlsxFile(file);
  const first = sheets[0];
  if (!first) throw new Error("Le fichier ne contient aucune feuille.");
  const data = first.data;
  const headerIndex = data.findIndex((r) => r.some((c) => c !== null && String(c).trim() !== ""));
  if (headerIndex < 0) throw new Error("La première feuille est vide.");
  const titles = data[headerIndex].map((c) => (c === null ? "" : String(c).trim()));
  const fixed = COLUMNS[kind];
  const map = titles.map((t) => fixed.find((c) => c.aliases.includes(norm(t)))?.key ?? null);
  // the error column of a rejected-rows file is read back as nothing: it is only there to help correct the row
  const skip = titles.map((t) => norm(t) === norm(ERROR_COLUMN));
  const unknownColumns = kind === "boites" ? titles.filter((t, i) => t && !map[i] && !skip[i]) : [];
  const missingColumns = fixed.filter((c) => c.required && !map.includes(c.key)).map((c) => c.header);

  const rows: Record<string, unknown>[] = [];
  data.slice(headerIndex + 1).forEach((cells, i) => {
    if (cells.every((c) => c === null || String(c).trim() === "")) return; // blank line
    const row: Record<string, unknown> = { ligne: headerIndex + i + 2 };
    const champs: Record<string, string> = {};
    cells.forEach((c, j) => {
      const title = titles[j];
      if (!title || c === null || skip[j]) return;
      const value = c instanceof Date ? dayOf(c) : String(c).trim();
      if (map[j]) row[map[j]!] = value;
      else if (kind === "dossiers") champs[title] = value;
    });
    if (kind === "dossiers") row.champs = champs;
    rows.push(row);
  });
  return { rows, unknownColumns, missingColumns, sheet: first.sheet };
}

/** Excel dates arrive as Date at midnight UTC: print them as JJ/MM/AAAA without a time-zone shift. */
function dayOf(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

/**
 * The rows the import rejected, in the template's columns plus "Erreurs à corriger",
 * so they can be fixed in Excel and imported again as they are.
 */
export async function downloadRejected(kind: ImportKind, parsed: ParsedFile, report: ImportReport) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const bad = report.lines.filter((l) => l.errors.length);
  if (!bad.length) return 0;
  const byLine = new Map(parsed.rows.map((r) => [r.ligne as number, r]));
  const fixed = COLUMNS[kind];
  const rows = bad.map((l) => ({ line: l, row: byLine.get(l.row) ?? {} }));
  const fieldTitles = kind === "dossiers"
    ? [...new Set(rows.flatMap(({ row }) => Object.keys((row.champs as Record<string, string>) ?? {})))] : [];
  const headers = [...fixed.map((c) => c.header), ...fieldTitles];
  const text = (v: unknown) => (v === undefined || v === null || v === "" ? null : { value: String(v), type: String });
  const data = [
    [...headers.map(sub), { value: ERROR_COLUMN, fontWeight: "bold" as const, backgroundColor: "#FEE2E2", textColor: "#991B1B" }],
    ...rows.map(({ line, row }) => [
      ...fixed.map((c) => text(row[c.key])),
      ...fieldTitles.map((t) => text(((row.champs as Record<string, string>) ?? {})[t])),
      { value: line.errors.join(" ; "), type: String, textColor: "#991B1B" },
    ]),
  ];
  const columns = [...fixed.map((c) => ({ width: c.width })), ...fieldTitles.map(() => ({ width: 18 })), { width: 60 }];
  const day = new Date().toLocaleDateString("fr-CA");
  await writeXlsxFile([{ sheet: kind === "dossiers" ? "Dossiers" : "Boîtes", data, columns }] as never)
    .toFile(`lignes-rejetees-${kind}-${day}.xlsx`);
  return bad.length;
}
