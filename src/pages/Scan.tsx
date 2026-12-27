import { FormEvent, useState } from "react";
import { Box3D } from "../components/Furniture";
import { Link, useNavigate, useParams } from "react-router-dom";
import { get, Organisation, post, ScanResult, TreeNode } from "../api";
import { canWrite, useAuth } from "../auth";
import { Chip, ErrorBox, Loading } from "../components/ui";
import { flatten, orgColors, plural, since, useLoad } from "../lib";

const ScanIcon = () => (
  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 7V4h3M17 4h3v3M20 17v3h-3M7 20H4v-3M7 12h10" /></svg>
);
const Back = () => (
  <Link to="/" aria-label="Retour au tableau de bord" style={{ display: "inline-flex", width: 44, height: 44, alignItems: "center", justifyContent: "center", marginLeft: -10 }}>
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 6l-6 6 6 6" /></svg>
  </Link>
);

/** Mobile screen: scan a box, see its folders, file the pieces waiting for it. */
export default function Scan() {
  const { qr } = useParams();
  return qr ? <ScannedBox qr={decodeURIComponent(qr)} /> : <ScanInput />;
}

function ScanInput() {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const submit = (e: FormEvent) => { e.preventDefault(); if (code.trim()) navigate(`/scan/${encodeURIComponent(code.trim())}`); };
  return (
    <div className="phone">
      <header className="phone-head">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}><Back /><span className="s13" style={{ color: "var(--accent-soft)" }}>Scanner une boîte</span><span style={{ width: 44 }} /></div>
        <div style={{ fontFamily: "var(--display)", fontSize: 24, fontWeight: 600, marginTop: 6 }}>Quelle boîte ?</div>
      </header>
      <form className="phone-body" onSubmit={submit}>
        <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>
          Scanne l'étiquette QR de la boîte avec la douchette, ou tape son code.
        </p>
        <input className="input mono" autoFocus required value={code} onChange={(e) => setCode(e.target.value)} placeholder="QR-…" aria-label="Code QR de la boîte" style={{ height: 52, fontSize: 18 }} />
        <button className="btn blue" style={{ height: 50 }}><ScanIcon />Ouvrir la boîte</button>
      </form>
    </div>
  );
}

function ScannedBox({ qr }: { qr: string }) {
  const { user } = useAuth();
  const writer = canWrite(user);
  const [filed, setFiled] = useState<{ label: string; folder: string } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const { data, error, loading, reload } = useLoad(async () => {
    const [scan, orgs, tree] = await Promise.all([get<ScanResult>(`/scan/${encodeURIComponent(qr)}`), get<Organisation[]>("/organisations"), get<TreeNode[]>("/nodes/tree")]);
    return { ...scan, orgs, nodes: flatten(tree) };
  }, [qr]);

  if (loading && !data) return <div className="phone"><Loading /></div>;
  if (!data) {
    return (
      <div className="phone">
        <header className="phone-head"><Back /><div className="mono" style={{ fontSize: 22, fontWeight: 600, marginTop: 6 }}>{qr}</div></header>
        <div className="phone-body"><ErrorBox error={error} /><Link className="btn blue" to="/scan" style={{ height: 50 }}><ScanIcon />Scanner une autre boîte</Link></div>
      </div>
    );
  }

  const { box, folders, pendingPieces, orgs, nodes } = data;
  const c = orgColors(orgs)(box.organisationId);
  const folderById = new Map(folders.map((f) => [f.id, f]));
  const place = box.path.split("/").slice(0, -1).map((id) => { const n = nodes.find((x) => x.id === id); return n?.label || n?.cote; }).join(" › ");
  const folderName = (id: string) => { const f = folderById.get(id); return f ? (f.title || f.cote) : "?"; };

  const file = async (pieceId: string, documentId: string, label: string) => {
    setBusy(pieceId); setActionError(null);
    try {
      await post(`/documents/${documentId}/pieces/${pieceId}/file`, { scannedQr: qr });
      setFiled({ label, folder: folderName(documentId) });
      await reload();
    } catch (e: any) { setActionError(e.message); } finally { setBusy(null); }
  };

  return (
    <div className="phone">
      <header className="phone-head scanned">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}><Back /><span className="s13" style={{ color: "#BBF7D0", fontWeight: 600 }}>✓ Boîte reconnue</span><span style={{ width: 44 }} /></div>
        <div style={{ display: "flex", justifyContent: "center", margin: "6px 0 4px" }}><Box3D color={c.color} cote={box.cote.split("-").slice(-2).join("-")} caption={c.name} /></div>
        <div className="mono" style={{ fontSize: 24, fontWeight: 600, marginTop: 6 }}>{box.cote}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, fontSize: 13, color: "var(--accent-soft)", flexWrap: "wrap" }}>
          <Chip bg={c.bg} fg={c.fg}>{c.name}</Chip>
          {place} · {plural(folders.length, "dossier")}
          {box.status !== "active" && <Chip bg="#FEE2E2" fg="#991B1B">{box.status === "lost" ? "Perdue" : box.status}</Chip>}
        </div>
      </header>

      <div className="phone-body sheet">
        {filed && (
          <div className="notice" role="status" style={{ display: "flex", gap: 10 }}>
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" style={{ flex: "none" }}><path d="M5 12l5 5 9-10" /></svg>
            {filed.label} classée dans « {filed.folder} »
          </div>
        )}
        <ErrorBox error={actionError} />

        <section>
          <h2 style={{ margin: "0 0 10px", fontSize: 15, fontWeight: 600 }}>Pièces à classer dans cette boîte ({pendingPieces.length})</h2>
          <div className="stack" style={{ gap: 10 }}>
            {pendingPieces.length === 0 && <p className="muted s13" style={{ margin: 0 }}>Aucune pièce n'attend cette boîte.</p>}
            {pendingPieces.map((p) => (
              <div key={p.id} className="pending">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 15 }}>{p.label}</div>
                  <div className="s13 muted" style={{ marginTop: 2 }}>{folderName(p.documentId)}</div>
                  <div className="small" style={{ marginTop: 4, fontWeight: 500, color: "#92400E" }}>Au bureau d'ordre {p.receivedAt ? `depuis ${since(p.receivedAt).replace("il y a ", "")}` : ""}</div>
                </div>
                {writer && <button className="btn primary" disabled={busy === p.id} onClick={() => file(p.id, p.documentId, p.label)}>{busy === p.id ? "…" : "Classer"}</button>}
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2 style={{ margin: "0 0 10px", fontSize: 15, fontWeight: 600 }}>Dossiers dans la boîte</h2>
          <div className="card flush">
            {folders.length === 0 && <div className="empty">Boîte vide.</div>}
            {folders.map((f) => (
              <Link key={f.id} to={`/dossiers/${f.id}`} className="list-link">
                <span>{f.title || f.cote}</span>
                <span className="small" style={{ fontWeight: 600, color: f.isComplete ? "#166534" : "#92400E" }}>{f.isComplete ? "Complet" : "Incomplet"}</span>
              </Link>
            ))}
          </div>
        </section>
      </div>

      <div className="phone-foot">
        <Link to="/scan" className="btn blue" style={{ width: "100%", height: 50, fontSize: 15 }}><ScanIcon />Scanner une autre boîte</Link>
      </div>
    </div>
  );
}
