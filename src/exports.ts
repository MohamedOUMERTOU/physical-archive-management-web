import { ArchiveNode, Doc, DocType, LevelType, Organisation } from "./api";
import { DOC_STATUS } from "./lib";

/** Spreadsheet exports (inventories) built in the browser from what the API already returns. */

type Cell = string | number | null;
const head = (value: string) => ({ value, fontWeight: "bold" as const, backgroundColor: "#0F1B3D", textColor: "#FFFFFF" });
const day = (d: string | null | undefined) => (d ? new Date(d).toLocaleDateString("fr-FR") : null);
const stamp = () => new Date().toISOString().slice(0, 10);

/** Writes one sheet (bold dark header row, column widths) and downloads it. */
export async function downloadTable(fileName: string, sheet: string, headers: string[], rows: Cell[][], widths: number[]) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const data = [headers.map(head), ...rows.map((r) => r.map((v) => (v === null || v === "" ? null : { value: v })))];
  await writeXlsxFile([{ sheet, data, columns: widths.map((width) => ({ width })) }] as never).toFile(fileName);
}

type Refs = { orgs: Organisation[]; types: DocType[]; nodes: ArchiveNode[] };

/** Inventory of folders: one row per folder, with its box, status and retention end. */
export async function exportFolders(docs: Doc[], refs: Refs, label = "dossiers") {
  const org = new Map(refs.orgs.map((o) => [o.id, o.name]));
  const type = new Map(refs.types.map((t) => [t.id, t.name]));
  const node = new Map(refs.nodes.map((n) => [n.id, n]));
  const rows = docs.map((d) => [
    d.cote, d.title ?? "", org.get(d.organisationId) ?? "", type.get(d.documentTypeId) ?? "", d.series ?? "", d.number,
    day(d.documentDate), node.get(d.nodeId)?.cote ?? "", DOC_STATUS[d.status]?.label ?? d.status,
    d.isComplete ? "Complet" : "Incomplet", d.legalHold ? `Oui${d.legalHoldReason ? " : " + d.legalHoldReason : ""}` : "", day(d.retentionUntil),
  ]);
  await downloadTable(`inventaire-${label}-${stamp()}.xlsx`, "Dossiers",
    ["Cote", "Titre", "Société", "Type", "Série", "Numéro", "Date du document", "Boîte", "État", "Pièces", "Gel", "Fin de conservation"],
    rows, [20, 34, 16, 18, 14, 9, 14, 16, 12, 11, 20, 16]);
}

/** Inventory of boxes: where each one is, whose it is, how many folders it holds. */
export async function exportBoxes(nodes: ArchiveNode[], levels: LevelType[], orgs: Organisation[], docs: Doc[]) {
  const holders = new Set(levels.filter((l) => l.canHoldDocuments).map((l) => l.id));
  const org = new Map(orgs.map((o) => [o.id, o.name]));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const inBox = new Map<string, number>();
  for (const d of docs) inBox.set(d.nodeId, (inBox.get(d.nodeId) ?? 0) + 1);
  const STATUS: Record<string, string> = { active: "En place", lost: "Perdue", damaged: "Abîmée", restituted: "Restituée", destroyed: "Détruite" };
  const boxes = nodes.filter((n) => holders.has(n.levelTypeId) && n.kind === "standard")
    .sort((a, b) => a.cote.localeCompare(b.cote, "fr", { numeric: true }));
  const rows = boxes.map((b) => {
    const path = b.path.split("/").slice(0, -1).map((id) => byId.get(id)).filter(Boolean).map((n) => n!.label || n!.cote).join(" › ");
    return [b.cote, b.label ?? "", org.get(b.organisationId ?? "") ?? "", path, inBox.get(b.id) ?? 0, b.capacity, STATUS[b.status] ?? b.status, b.qrCode ?? ""];
  });
  await downloadTable(`inventaire-boites-${stamp()}.xlsx`, "Boîtes",
    ["Cote", "Libellé", "Société", "Emplacement", "Dossiers", "Capacité", "État", "Code QR"], rows, [18, 22, 16, 30, 10, 10, 12, 16]);
}
