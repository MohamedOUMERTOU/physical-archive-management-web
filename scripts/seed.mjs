// Fills the archive API with demo data that looks like the mockup, through the API itself.
// Usage: npm run seed            (API on http://localhost:3000)
//        API_URL=http://host:port npm run seed
const API = process.env.API_URL ?? "http://localhost:3000";
const SLUG = process.env.SEED_SLUG ?? "cabinet-demo";
const PASSWORD = "Archives-2026!";
let token = null;

async function call(method, path, body) {
  const r = await fetch(API + path, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(`${method} ${path} → ${r.status} ${JSON.stringify(data)}`), { status: r.status });
  return data;
}
const post = (p, b = {}) => call("POST", p, b);
const pad = (n) => String(n).padStart(2, "0");

// ---------- tenant, users, companies ----------
try {
  await post("/setup", { name: "Cabinet Idrissi", slug: SLUG, adminEmail: "admin@cabinet.ma", adminName: "Y. Idrissi", adminPassword: PASSWORD });
} catch (e) {
  if (e.status === 409) {
    console.log(`The tenant "${SLUG}" already exists: nothing to do.\nLog in with ${SLUG} / admin@cabinet.ma / ${PASSWORD}`);
    console.log(`To seed a fresh copy: SEED_SLUG=cabinet-demo-2 npm run seed`);
    process.exit(0);
  }
  if (e.cause?.code === "ECONNREFUSED") { console.error(`The API does not answer on ${API}. Start it first (archive-api: npm start).`); process.exit(1); }
  throw e;
}
token = (await post("/auth/login", { tenantSlug: SLUG, email: "admin@cabinet.ma", password: PASSWORD })).accessToken;

const gx = await post("/organisations", { name: "GX" });
const atlas = await post("/organisations", { name: "Atlas" });
const nova = await post("/organisations", { name: "Nova" });
await post("/organisations", { name: "Cabinet", isInternal: true });
const archivist = await post("/users", { email: "archiviste@cabinet.ma", fullName: "S. Alaoui", role: "archivist", password: PASSWORD });
await post("/users", { email: "lecteur@cabinet.ma", fullName: "K. Tazi", role: "viewer", password: PASSWORD });
for (const o of [gx, atlas, nova]) await post("/access", { userId: archivist.id, organisationId: o.id, level: "manage" });
console.log("✓ tenant, 3 users, 4 companies");

// ---------- document types ----------
const inscription = await post("/document-types", {
  name: "Inscription", description: "Dossier d'inscription d'un élève.",
  fields: [
    { key: "nom_eleve", label: "Nom de l'élève", dataType: "text", required: true },
    { key: "classe", label: "Classe", dataType: "select", required: true, options: ["1re année bac", "2e année bac", "Tronc commun"] },
    { key: "annee", label: "Année scolaire", dataType: "text", required: true },
    { key: "date_inscription", label: "Date d'inscription", dataType: "date", required: true, searchable: false },
    { key: "tuteur", label: "Tuteur", dataType: "text" },
  ],
  requiredPieces: [
    { label: "Acte de naissance" }, { label: "Photos d'identité" }, { label: "Certificat de scolarité" },
    { label: "Bulletin du 1er trimestre" }, { label: "Copie CIN du tuteur", mandatory: false }, { label: "Diplôme du collège", mandatory: false },
  ],
  retention: { keepYears: 10, finalAction: "review" },
});
const facture = await post("/document-types", {
  name: "Facture",
  fields: [{ key: "fournisseur", label: "Fournisseur", dataType: "text", required: true }, { key: "montant", label: "Montant (MAD)", dataType: "number", required: true }],
  requiredPieces: [{ label: "Facture originale" }, { label: "Bon de commande", mandatory: false }],
  retention: { keepYears: 10, finalAction: "destroy", legalBasis: "Code de commerce, art. 22" },
});
const bilan = await post("/document-types", {
  name: "Bilan annuel", fields: [{ key: "exercice", label: "Exercice", dataType: "number", required: true }],
  requiredPieces: [{ label: "Bilan signé" }, { label: "Rapport du commissaire aux comptes" }],
  retention: { keepYears: 10, finalAction: "keep_forever" },
});
const contrat = await post("/document-types", {
  name: "Contrat",
  fields: [{ key: "partie", label: "Autre partie", dataType: "text", required: true }, { key: "nature", label: "Nature", dataType: "select", required: true, options: ["Bail", "Prestation", "Travail"] }],
  requiredPieces: [{ label: "Contrat signé" }, { label: "Avenants", mandatory: false }],
  retention: { keepYears: 5, finalAction: "review" },
});
console.log("✓ 4 document types");

// ---------- physical tree: Salle 1, 20 shelves of 12 places ----------
const room = await post("/level-types", { name: "Salle", depth: 0 });
const shelfL = await post("/level-types", { name: "Étagère", depth: 1 });
const boxL = await post("/level-types", { name: "Boîte", depth: 2, canHoldDocuments: true });
const s1 = await post("/nodes", { levelTypeId: room.id, cote: "S1", label: "Salle 1" });
const bureau = await post("/nodes", { levelTypeId: room.id, kind: "transit", cote: "BUREAU-ORDRE", label: "Bureau d'ordre" });

const FILLS = [10, 6, 12, 4, 9, 11, 3, 8, 12, 7, 5, 10, 2, 9, 11, 6, 12, 8, 4, 10]; // as in the mockup
const COMPANIES = [gx, atlas, nova];
const boxes = [];
for (const [i, fill] of FILLS.entries()) {
  const e = i + 1;
  const shelf = await post("/nodes", { parentId: s1.id, levelTypeId: shelfL.id, cote: `S1-E${pad(e)}`, label: `Étagère ${pad(e)}`, capacity: 12 });
  for (let j = 1; j <= fill; j++) {
    const org = e === 5 && j === 3 ? nova : COMPANIES[(e * 5 + j * 2) % 3];
    boxes.push({ ...(await post("/nodes", { parentId: shelf.id, levelTypeId: boxL.id, organisationId: org.id, cote: `S1-E${pad(e)}-B${pad(j)}`, withQr: true })), org });
  }
}
console.log(`✓ Salle 1: 20 shelves, ${boxes.length} boxes, bureau d'ordre`);

// ---------- folders ----------
const STUDENTS = ["Salma Bennani", "Omar El Fassi", "Yasmine Alaoui", "Mehdi Tazi", "Nour Chraibi", "Adam Berrada", "Lina Squalli", "Rayan Benjelloun", "Sara Lahlou", "Ilyas Kettani"];
const SUPPLIERS = ["Maroc Telecom", "Lydec", "Bureau Plus", "Imprimerie Atlas", "Transports Sahraoui"];
const PARTIES = ["SCI Anfa", "Office Pro", "M. Kabbaj"];
let count = 0, insNo = 152; // 152 is kept for the mockup's folder
const docs = [];
const card = (id) => call("GET", `/documents/${id}`);

for (const [b, box] of boxes.entries()) {
  const n = 1 + ((b * 7) % 4);
  for (let k = 0; k < n; k++) {
    let body;
    if (box.org.id === nova.id) {
      const no = ++insNo;
      const student = STUDENTS[no % STUDENTS.length];
      body = {
        documentTypeId: inscription.id, cote: `NV-INS-2025-${no}`, series: "INSCRIPTIONS-2025", number: no, title: `Inscription n° ${no} · ${student.split(" ")[1]}`,
        documentDate: "2025-09-02",
        metadata: { nom_eleve: student, classe: ["1re année bac", "2e année bac", "Tronc commun"][no % 3], annee: "2025-2026", date_inscription: "2025-09-02", tuteur: `M. ${student.split(" ")[1]}` },
      };
      if (box.cote === "S1-E05-B03" && k === 0) {
        body = { ...body, cote: "NV-INS-2025-152", number: 152, title: "Inscription n° 152 · Bennani",
          metadata: { ...body.metadata, nom_eleve: "Salma Bennani", classe: "2e année bac", tuteur: "Karim Bennani" } };
      }
    } else {
      const kind = (b + k) % 3;
      const year = 2014 + ((b + k) % 12);
      const prefix = box.org.id === gx.id ? "GX" : "AT";
      if (kind === 0) body = { documentTypeId: facture.id, cote: `${prefix}-FAC-${year}-${b}${k}`, series: `ACHATS-${year}`, title: `Achats ${year} n° ${b}${k}`,
        documentDate: `${year}-0${1 + (k % 9)}-15`, metadata: { fournisseur: SUPPLIERS[(b + k) % SUPPLIERS.length], montant: 1200 + ((b * 137 + k * 59) % 9000) } };
      else if (kind === 1) body = { documentTypeId: bilan.id, cote: `${prefix}-BIL-${year}-${b}${k}`, title: `Bilan ${year}`, documentDate: `${year}-12-31`, metadata: { exercice: year } };
      else body = { documentTypeId: contrat.id, cote: `${prefix}-CTR-${b}${k}`, title: `Contrat ${PARTIES[(b + k) % 3]}`, documentDate: `${year}-03-01`,
        metadata: { partie: PARTIES[(b + k) % 3], nature: ["Bail", "Prestation", "Travail"][(b + k) % 3] } };
    }
    const doc = await post("/documents", { ...body, organisationId: box.org.id, nodeId: box.id });
    docs.push({ ...doc, box });
    count++;
  }
}
console.log(`✓ ${count} folders`);

// ---------- pieces: most folders complete, some waiting at the bureau d'ordre ----------
let filed = 0, waiting = 0;
for (const [i, d] of docs.entries()) {
  if (d.cote === "NV-INS-2025-152") continue; // set up below, as in the mockup
  const c = await card(d.id);
  for (const [p, piece] of c.pieces.entries()) {
    const roll = (i * 13 + p * 7) % 20;
    if (roll < 2) continue;                                   // still missing
    await post(`/documents/${d.id}/pieces/${piece.id}/receive`, { heldAtNodeId: bureau.id });
    if (roll < 3 && waiting < 14) { waiting++; continue; }    // received, waits to be filed
    await post(`/documents/${d.id}/pieces/${piece.id}/file`, { scannedQr: d.box.qrCode });
    filed++;
  }
}

// The mockup's folder: certificate received, bulletin missing, diploma withdrawn with discharge.
const salma = docs.find((d) => d.cote === "NV-INS-2025-152");
if (salma) {
  const c = await card(salma.id);
  const byLabel = (l) => c.pieces.find((p) => p.label === l);
  const ensureFiled = async (p) => {
    if (p.status === "missing") await post(`/documents/${salma.id}/pieces/${p.id}/receive`, { heldAtNodeId: bureau.id });
    if (p.status !== "filed") await post(`/documents/${salma.id}/pieces/${p.id}/file`, { scannedQr: salma.box.qrCode });
  };
  for (const l of ["Acte de naissance", "Photos d'identité", "Diplôme du collège"]) await ensureFiled(byLabel(l));
  const certif = byLabel("Certificat de scolarité");
  if (certif.status === "missing") { await post(`/documents/${salma.id}/pieces/${certif.id}/receive`, { heldAtNodeId: bureau.id }); waiting++; }
  await post(`/documents/${salma.id}/pieces/${byLabel("Diplôme du collège").id}/withdraw`, { toName: "Salma Bennani", toRelation: "élève" });
  const consult = await post("/requests", { type: "original", documentId: salma.id, visitorName: "Karim Bennani", visitorOrganisation: "Tuteur" });
  await post(`/requests/${consult.id}/approve`); await post(`/requests/${consult.id}/deliver`); await post(`/requests/${consult.id}/return`);
}
console.log(`✓ pieces: ${filed} filed, ${waiting} waiting at the bureau d'ordre`);

// ---------- legal holds, a loan, incidents ----------
const oldInvoices = docs.filter((d) => d.cote.includes("-FAC-201"));
for (const d of oldInvoices.slice(0, 4)) await post(`/documents/${d.id}/legal-hold`, { hold: true, reason: "Contrôle fiscal 2026" });
const lend = docs.find((d) => d.cote.includes("-CTR-"));
if (lend) {
  const loan = await post("/requests", { type: "loan", documentId: lend.id, dueAt: new Date(Date.now() + 10 * 864e5).toISOString(), reason: "Avocat de la société" });
  await post(`/requests/${loan.id}/approve`); await post(`/requests/${loan.id}/deliver`);
}
await post("/requests", { type: "copy", documentId: docs[3].id, reason: "Demande de la société" });

const lostBox = boxes.find((b) => b.cote === "S1-E14-B06");
if (lostBox) {
  const i = await post("/incidents", { type: "lost", nodeId: lostBox.id, description: `Trouvée manquante au récolement du ${new Date(Date.now() - 9 * 864e5).toLocaleDateString("fr-FR")}` });
  await post(`/incidents/${i.id}/investigate`);
}
const wetBox = boxes.find((b) => b.cote === "S1-E20-B02");
if (wetBox) {
  const i = await post("/incidents", { type: "damaged_water", nodeId: wetBox.id, description: "Fuite du plafond au-dessus de l'étagère 20" });
  await post(`/incidents/${i.id}/notify-client`);
}
console.log(`✓ ${Math.min(4, oldInvoices.length)} frozen folders, 1 loan, 1 copy request, 2 incidents`);

console.log(`\nDone. Log in at http://localhost:5173 with:
  Cabinet : ${SLUG}
  Admin   : admin@cabinet.ma        / ${PASSWORD}
  Archiv. : archiviste@cabinet.ma   / ${PASSWORD}
  Lecteur : lecteur@cabinet.ma      / ${PASSWORD}`);
