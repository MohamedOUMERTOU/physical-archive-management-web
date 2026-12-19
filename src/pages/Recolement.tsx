import { useState } from "react";
import { CampaignReport, CheckOutcome, get, LevelType, post, TreeNode } from "../api";
import { canWrite, useAuth } from "../auth";
import { Chip, ErrorBox, Field, Loading } from "../components/ui";
import { boxesOf, CHECK_RESULT, fmtDateTime, flatten, plural, useLoad } from "../lib";

const CAMPAIGNS_KEY = "archives.campaigns";
const savedCampaigns = (): string[] => JSON.parse(localStorage.getItem(CAMPAIGNS_KEY) ?? "[]");
const remember = (c: string) => localStorage.setItem(CAMPAIGNS_KEY, JSON.stringify([c, ...savedCampaigns().filter((x) => x !== c)].slice(0, 8)));
/** One code per line; a USB or Bluetooth scanner types each code followed by Enter. */
const lines = (s: string) => s.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);

/**
 * Récolement: check that what the database says is really on the shelves.
 * Shelf check: scan every box seen on a shelf. Box check: open a box and list the folders found inside.
 */
export default function Recolement() {
  const { user } = useAuth();
  const writer = canWrite(user);
  const [campaign, setCampaign] = useState(() => savedCampaigns()[0] ?? `Récolement ${new Date().getFullYear()}`);
  const [outcome, setOutcome] = useState<CheckOutcome | null>(null);
  const [report, setReport] = useState<CampaignReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data, error: loadError, loading } = useLoad(async () => {
    const [tree, levels] = await Promise.all([get<TreeNode[]>("/nodes/tree"), get<LevelType[]>("/level-types")]);
    return { nodes: flatten(tree), levels };
  });

  if (!writer) return <div className="page"><div className="card empty">Le récolement est réservé aux archivistes et aux admins.</div></div>;
  if (loading && !data) return <div className="page"><Loading /></div>;
  if (!data) return <div className="page"><ErrorBox error={loadError} /></div>;

  const holders = new Set(data.levels.filter((l) => l.canHoldDocuments).map((l) => l.id));
  const boxes = boxesOf(data.nodes, holders).filter((b) => b.qrCode);
  const shelves = data.nodes.filter((n) => n.parentId && n.kind === "standard" && !holders.has(n.levelTypeId));

  const run = async (fn: () => Promise<CheckOutcome>) => {
    setError(null); setReport(null);
    try { const r = await fn(); setOutcome(r); remember(campaign.trim()); } catch (e: any) { setError(e.message); setOutcome(null); }
  };
  const showReport = async () => {
    setError(null); setOutcome(null);
    try { setReport(await get<CampaignReport>(`/inventory/report?campaign=${encodeURIComponent(campaign.trim())}`)); } catch (e: any) { setError(e.message); }
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <p className="eyebrow">Archives physiques</p>
          <h1 className="title">Récolement</h1>
          <p className="muted" style={{ margin: "6px 0 0", fontSize: 14, maxWidth: 680, lineHeight: 1.5 }}>
            Une boîte ou un dossier absent est marqué manquant et un incident s'ouvre. S'il réapparaît lors d'un contrôle suivant, il est remis en place.
          </p>
        </div>
      </div>

      <section className="card actions" style={{ marginBottom: 20, gap: 12, alignItems: "flex-end" }}>
        <Field label="Campagne" className="grow">
          <input className="input" list="campaigns" value={campaign} onChange={(e) => setCampaign(e.target.value)} required />
          <datalist id="campaigns">{savedCampaigns().map((c) => <option key={c} value={c} />)}</datalist>
        </Field>
        <button className="btn" onClick={showReport} disabled={!campaign.trim()}>Voir le rapport de la campagne</button>
      </section>
      <ErrorBox error={error} />

      <div className="row" style={{ marginTop: error ? 16 : 0 }}>
        <ShelfCheck shelves={shelves} onRun={(shelfId, qrs) => run(() => post<CheckOutcome>("/inventory/shelf-check", { campaign: campaign.trim(), shelfId, scannedBoxQrs: qrs }))} />
        <BoxCheck boxes={boxes} onRun={(boxQr, cotes) => run(() => post<CheckOutcome>("/inventory/box-check", { campaign: campaign.trim(), boxQr, foundCotes: cotes }))} />
      </div>

      {outcome && <Outcome outcome={outcome} />}
      {report && <Report report={report} />}
    </div>
  );
}

function ShelfCheck({ shelves, onRun }: { shelves: TreeNode[]; onRun: (shelfId: string, qrs: string[]) => Promise<void> }) {
  const [shelfId, setShelfId] = useState("");
  const [codes, setCodes] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form className="card stack grow" style={{ flexBasis: 380, gap: 14 }}
      onSubmit={async (e) => { e.preventDefault(); setBusy(true); await onRun(shelfId, lines(codes)); setBusy(false); }}>
      <div><h2>Contrôle d'étagère</h2><p className="s13 muted" style={{ margin: "2px 0 0" }}>Scannez le code QR de chaque boîte présente sur l'étagère.</p></div>
      <Field label="Étagère">
        <select className="input" required value={shelfId} onChange={(e) => setShelfId(e.target.value)}>
          <option value="" disabled>Choisir…</option>
          {shelves.map((s) => <option key={s.id} value={s.id}>{s.cote}{s.label ? ` · ${s.label}` : ""}</option>)}
        </select>
      </Field>
      <Field label={`Codes QR scannés (${lines(codes).length})`}>
        <textarea className="input mono" rows={6} value={codes} onChange={(e) => setCodes(e.target.value)} placeholder={"QR-1A2B3C4D\nQR-5E6F7A8B"} />
      </Field>
      <button className="btn primary" disabled={busy}>{busy ? "…" : "Enregistrer le contrôle"}</button>
    </form>
  );
}

function BoxCheck({ boxes, onRun }: { boxes: TreeNode[]; onRun: (boxQr: string, cotes: string[]) => Promise<void> }) {
  const [boxQr, setBoxQr] = useState("");
  const [cotes, setCotes] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form className="card stack grow" style={{ flexBasis: 380, gap: 14 }}
      onSubmit={async (e) => { e.preventDefault(); setBusy(true); await onRun(boxQr.trim(), lines(cotes)); setBusy(false); }}>
      <div><h2>Contrôle de boîte</h2><p className="s13 muted" style={{ margin: "2px 0 0" }}>Scannez la boîte, puis notez la cote de chaque dossier trouvé dedans.</p></div>
      <Field label="Code QR de la boîte">
        <input className="input mono" required list="box-qrs" value={boxQr} onChange={(e) => setBoxQr(e.target.value)} placeholder="QR-1A2B3C4D" />
        <datalist id="box-qrs">{boxes.map((b) => <option key={b.id} value={b.qrCode!}>{b.cote}</option>)}</datalist>
      </Field>
      <Field label={`Cotes des dossiers trouvés (${lines(cotes).length})`}>
        <textarea className="input mono" rows={6} value={cotes} onChange={(e) => setCotes(e.target.value)} placeholder={"NV-INS-2025-152\nNV-INS-2025-153"} />
      </Field>
      <button className="btn primary" disabled={busy}>{busy ? "…" : "Enregistrer le contrôle"}</button>
    </form>
  );
}

function Totals({ totals }: { totals: Partial<Record<string, number>> }) {
  return (
    <div className="actions">
      {Object.entries(CHECK_RESULT).map(([k, v]) => <Chip key={k} bg={v.bg} fg={v.fg}>{v.label} : {totals[k] ?? 0}</Chip>)}
    </div>
  );
}

function Outcome({ outcome }: { outcome: CheckOutcome }) {
  return (
    <section className="card flush" style={{ marginTop: 20 }}>
      <div className="card-head">
        <div>
          <h2>Résultat : <span className="mono">{outcome.place}</span></h2>
          {outcome.outOfScope > 0 && <p className="s13 muted" style={{ margin: "2px 0 0" }}>{plural(outcome.outOfScope, "élément")} d'autres sociétés, hors de vos accès, non compté{outcome.outOfScope > 1 ? "s" : ""}.</p>}
        </div>
        <Totals totals={outcome.totals} />
      </div>
      {outcome.lines.length === 0 ? <div className="empty">Rien à signaler.</div> : (
        <table className="t">
          <thead><tr><th>Résultat</th><th>Cote</th><th>Code lu</th></tr></thead>
          <tbody>{outcome.lines.map((l, i) => {
            const r = CHECK_RESULT[l.result];
            return <tr key={i}><td><Chip bg={r.bg} fg={r.fg}>{r.label}</Chip></td><td className="mono s13">{l.cote ?? "—"}</td><td className="mono s13 muted">{l.code}</td></tr>;
          })}</tbody>
        </table>
      )}
    </section>
  );
}

function Report({ report }: { report: CampaignReport }) {
  return (
    <section className="card flush" style={{ marginTop: 20 }}>
      <div className="card-head"><h2>Rapport : {report.campaign}</h2><Totals totals={report.totals} /></div>
      {report.lines.length === 0 ? <div className="empty">Aucun contrôle enregistré pour cette campagne.</div> : (
        <div className="scroll-x">
          <table className="t">
            <thead><tr><th>Quand</th><th>Lieu contrôlé</th><th>Résultat</th><th>Code lu</th><th>Note</th></tr></thead>
            <tbody>{report.lines.map((l, i) => {
              const r = CHECK_RESULT[l.result];
              return (
                <tr key={i}>
                  <td className="s13">{fmtDateTime(l.checkedAt)}</td><td className="mono s13">{l.place}</td>
                  <td><Chip bg={r.bg} fg={r.fg}>{r.label}</Chip></td><td className="mono s13 muted">{l.scannedCode ?? "—"}</td><td className="s13">{l.note ?? ""}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}
