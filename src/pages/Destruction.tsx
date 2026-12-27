import { useState } from "react";
import { notify } from "../components/toast";
import { Link } from "react-router-dom";
import { Batch, BatchDetail, BatchItem, get, Organisation, post } from "../api";
import { canWrite, useAuth } from "../auth";
import { Chip, ErrorBox, Field, FormModal, Icon, Loading } from "../components/ui";
import { BATCH_STATUS, DOC_STATUS, fmtDate, orgColors, plural, useLoad } from "../lib";

const OPEN = ["proposed", "approved_internal", "approved_client"];

/**
 * End of retention. Nothing is destroyed without two approvals:
 * proposed → firm's approval (admin) → company's approval (admin records who agreed) → execution with a PV number.
 */
export default function Destruction() {
  const { user } = useAuth();
  const writer = canWrite(user);
  const admin = user?.role === "admin";
  const [selId, setSelId] = useState<string | null>(null);
  const [proposing, setProposing] = useState(false);
  const setNotice = notify;

  const list = useLoad(async () => {
    const [batches, orgs] = await Promise.all([get<Batch[]>("/destruction-batches"), get<Organisation[]>("/organisations")]);
    return { batches, orgs };
  });
  const current = selId ?? list.data?.batches[0]?.id ?? null;
  const detail = useLoad(() => (current ? get<BatchDetail>(`/destruction-batches/${current}`) : Promise.resolve(null)), [current]);
  const reload = () => { list.reload(); detail.reload(); };

  if (list.loading && !list.data) return <div className="page"><Loading /></div>;
  if (!list.data) return <div className="page"><ErrorBox error={list.error} /></div>;
  const { batches, orgs } = list.data;
  const color = orgColors(orgs);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <p className="eyebrow">Fin de conservation</p>
          <h1 className="title">Destruction</h1>
          <p className="muted" style={{ margin: "6px 0 0", fontSize: 14 }}>Un lot n'est détruit qu'après l'accord du cabinet, puis celui de la société propriétaire.</p>
        </div>
        {writer && <button className="btn primary" onClick={() => setProposing(true)}>Préparer un lot</button>}
      </div>

      <div className="row">
        <section className="card flush side" style={{ maxWidth: 460, flexBasis: 400 }}>
          <div className="card-head"><h2>Lots</h2><span className="s13 muted">{plural(batches.length, "lot")}</span></div>
          {batches.length === 0 ? <div className="empty">Aucun lot. Préparez-en un quand des dossiers arrivent à échéance.</div> : (
            <table className="t">
              <thead><tr><th>Société</th><th>Proposé le</th><th>Statut</th></tr></thead>
              <tbody>
                {batches.map((b) => {
                  const c = color(b.organisationId), st = BATCH_STATUS[b.status];
                  return (
                    <tr key={b.id} className="clickable" onClick={() => setSelId(b.id)} aria-selected={b.id === current}
                      style={b.id === current ? { background: "#EFF6FF" } : undefined}>
                      <td><Chip bg={c.bg} fg={c.fg}>{c.name}</Chip></td>
                      <td>{fmtDate(b.proposedAt)}</td>
                      <td><Chip bg={st.bg} fg={st.fg}>{st.label}</Chip></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>

        <div className="grow stack">
          {!current ? null : detail.data ? (
            <BatchView batch={detail.data} orgName={color(detail.data.organisationId).name} writer={writer} admin={admin}
              onChanged={(msg) => { setNotice(msg); reload(); }} />
          ) : detail.error ? <ErrorBox error={detail.error} /> : <Loading />}
        </div>
      </div>

      {proposing && <DestructionModal orgs={orgs.filter((o) => o.status === "active")} onClose={() => setProposing(false)}
        onDone={(msg, id) => { setNotice(msg); setSelId(id); list.reload(); }} />}
    </div>
  );
}

function BatchView({ batch, orgName, writer, admin, onChanged }: {
  batch: BatchDetail; orgName: string; writer: boolean; admin: boolean; onChanged: (msg: string) => void;
}) {
  const [modal, setModal] = useState<null | "client" | "execute" | "cancel" | { exclude: BatchItem }>(null);
  const [error, setError] = useState<string | null>(null);
  const open = OPEN.includes(batch.status);
  const kept = batch.items.filter((i) => !i.excluded);
  const notHere = kept.filter((i) => i.status !== "in_place");

  const steps = [
    { done: true, label: "Lot proposé", when: batch.proposedAt, extra: batch.note },
    { done: !!batch.approvedAt, label: "Accord du cabinet", when: batch.approvedAt },
    { done: !!batch.clientApprovedAt, label: "Accord de la société", when: batch.clientApprovedAt, extra: batch.clientApproverName },
    { done: !!batch.executedAt, label: "Destruction effectuée", when: batch.executedAt,
      extra: batch.pvNumber ? `PV ${batch.pvNumber} · ${batch.method}${batch.provider ? ` · ${batch.provider}` : ""}` : null },
  ];

  const approve = async () => {
    setError(null);
    try { await post(`/destruction-batches/${batch.id}/approve`); onChanged("Lot approuvé par le cabinet. Il attend maintenant l'accord de la société."); }
    catch (e: any) { setError(e.message); }
  };

  return (
    <>
      <section className="card">
        <div className="page-head" style={{ marginBottom: 12, alignItems: "flex-start" }}>
          <div>
            <h2 style={{ fontFamily: "var(--display)", fontSize: 22 }}>Lot {orgName} du {fmtDate(batch.proposedAt)}</h2>
            <p className="s13 muted" style={{ margin: "4px 0 0" }}>
              {plural(kept.length, "dossier")} à détruire{batch.items.length > kept.length ? `, ${plural(batch.items.length - kept.length, "exclu")}` : ""}.
            </p>
          </div>
          <div className="actions">
            {batch.status !== "cancelled" && (
              <Link className="btn" to={`/destruction/${batch.id}/imprimer`} target="_blank" rel="noopener">
                <Icon name="printer" size={17} /> {batch.status === "executed" ? "Procès-verbal" : "Bordereau d'élimination"}
              </Link>
            )}
          {admin && (
            <>
              {batch.status === "proposed" && <button className="btn primary" onClick={approve}>Approuver (cabinet)</button>}
              {batch.status === "approved_internal" && <button className="btn primary" onClick={() => setModal("client")}>Enregistrer l'accord de la société</button>}
              {batch.status === "approved_client" && <button className="btn blue" onClick={() => setModal("execute")}>Exécuter la destruction</button>}
              {open && <button className="btn" onClick={() => setModal("cancel")}>Annuler le lot</button>}
            </>
          )}
          </div>
        </div>
        <ErrorBox error={error} />
        {batch.status === "approved_client" && notHere.length > 0 && (
          <div className="error" style={{ marginTop: 10 }}>
            {plural(notHere.length, "dossier")} {notHere.length > 1 ? "ne sont" : "n'est"} pas en place ({notHere.map((i) => i.cote).join(", ")}) :
            faites-{notHere.length > 1 ? "les" : "le"} revenir ou {notHere.length > 1 ? "excluez-les" : "excluez-le"} avant d'exécuter.
          </div>
        )}
        <ol className="timeline" style={{ marginTop: 14 }}>
          {steps.map((s) => (
            <li key={s.label}>
              <span className="tdot" style={{ background: s.done ? (batch.status === "cancelled" ? "#94A3B8" : "#16A34A") : "#CBD5E1" }} />
              <div>
                <div style={{ fontWeight: 500, color: s.done ? undefined : "#64748B" }}>{s.label}</div>
                <div className="small muted">{s.when ? fmtDate(s.when) : "À venir"}{s.extra ? ` · ${s.extra}` : ""}</div>
              </div>
            </li>
          ))}
          {batch.status === "cancelled" && <li><span className="tdot" style={{ background: "#DC2626" }} /><div style={{ fontWeight: 500 }}>Lot annulé : rien n'a été détruit</div></li>}
        </ol>
      </section>

      <section className="card flush">
        <div className="card-head"><h2>Dossiers du lot</h2><span className="s13 muted">Ce tableau est la liste du procès-verbal.</span></div>
        <div className="scroll-x">
          <table className="t">
            <thead><tr><th>Cote</th><th>Titre</th><th>Échéance</th><th>Statut</th><th /></tr></thead>
            <tbody>
              {batch.items.map((i) => {
                const st = DOC_STATUS[i.status];
                return (
                  <tr key={i.itemId} style={i.excluded ? { opacity: .6 } : undefined}>
                    <th scope="row" className="mono s13"><Link to={`/dossiers/${i.documentId}`}>{i.cote}</Link></th>
                    <td>{i.title ?? <span className="muted">—</span>}</td>
                    <td>{fmtDate(i.retentionUntil)}</td>
                    <td>
                      {i.excluded ? <span className="s13">Exclu : {i.exclusionReason}</span> : <Chip bg={st.bg} fg={st.fg}>{st.label}</Chip>}
                    </td>
                    <td style={{ textAlign: "right" }}>
                      {writer && open && !i.excluded && <button className="btn sm" onClick={() => setModal({ exclude: i })}>Exclure</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {modal === "client" && <ClientApprovalModal batch={batch} orgName={orgName} onClose={() => setModal(null)} onDone={onChanged} />}
      {modal === "execute" && <ExecuteModal batch={batch} count={kept.length} onClose={() => setModal(null)} onDone={onChanged} />}
      {modal === "cancel" && (
        <FormModal title="Annuler le lot" submitLabel="Annuler le lot" onClose={() => setModal(null)}
          intro="Aucun dossier n'est détruit. Les dossiers échus pourront être proposés dans un nouveau lot."
          onSubmit={async () => { await post(`/destruction-batches/${batch.id}/cancel`); onChanged("Lot annulé."); }} />
      )}
      {modal && typeof modal === "object" && <ExcludeModal batchId={batch.id} item={modal.exclude} onClose={() => setModal(null)} onDone={onChanged} />}
    </>
  );
}

function ClientApprovalModal({ batch, orgName, onClose, onDone }: { batch: Batch; orgName: string; onClose: () => void; onDone: (m: string) => void }) {
  const [name, setName] = useState("");
  return (
    <FormModal title="Accord de la société" submitLabel="Enregistrer l'accord" onClose={onClose}
      intro={`Indiquez qui, chez ${orgName}, a donné son accord pour la destruction. Ce nom figure sur le procès-verbal.`}
      onSubmit={async () => { await post(`/destruction-batches/${batch.id}/client-approval`, { approverName: name }); onDone("Accord de la société enregistré. Le lot peut être détruit."); }}>
      <Field label="Nom et fonction"><input className="input" required value={name} onChange={(e) => setName(e.target.value)} placeholder="M. Chraibi, DAF" /></Field>
    </FormModal>
  );
}

function ExecuteModal({ batch, count, onClose, onDone }: { batch: Batch; count: number; onClose: () => void; onDone: (m: string) => void }) {
  const [f, setF] = useState({ pvNumber: "", method: "broyage", provider: "" });
  return (
    <FormModal title="Exécuter la destruction" submitLabel={`Détruire ${plural(count, "dossier")}`} danger onClose={onClose}
      intro="À faire une fois la destruction physique effectuée. Les dossiers passent à « Détruit » et gardent leur historique."
      onSubmit={async () => {
        await post(`/destruction-batches/${batch.id}/execute`, { pvNumber: f.pvNumber, method: f.method, provider: f.provider || undefined });
        onDone(`Destruction enregistrée avec le PV ${f.pvNumber}.`);
      }}>
      <Field label="N° du procès-verbal"><input className="input mono" required value={f.pvNumber} onChange={(e) => setF({ ...f, pvNumber: e.target.value })} placeholder="PV-2026-001" /></Field>
      <Field label="Méthode"><input className="input" required value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })} /></Field>
      <Field label="Prestataire (facultatif)"><input className="input" value={f.provider} onChange={(e) => setF({ ...f, provider: e.target.value })} /></Field>
    </FormModal>
  );
}

function ExcludeModal({ batchId, item, onClose, onDone }: { batchId: string; item: BatchItem; onClose: () => void; onDone: (m: string) => void }) {
  const [reason, setReason] = useState("");
  return (
    <FormModal title={`Exclure ${item.cote}`} submitLabel="Exclure du lot" onClose={onClose}
      intro="Le dossier reste dans les archives. Il pourra être proposé de nouveau plus tard."
      onSubmit={async () => { await post(`/destruction-batches/${batchId}/items/${item.itemId}/exclude`, { reason }); onDone(`${item.cote} est exclu du lot.`); }}>
      <Field label="Raison"><input className="input" required value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Le client veut le garder" /></Field>
    </FormModal>
  );
}

/** Proposes a batch: every due, in-place, unfrozen folder of the company. Also used on the dashboard. */
export function DestructionModal({ orgs, onClose, onDone }: { orgs: Organisation[]; onClose: () => void; onDone: (msg: string, batchId: string) => void }) {
  const [orgId, setOrgId] = useState(orgs[0]?.id ?? "");
  const [note, setNote] = useState("");
  return (
    <FormModal title="Préparer un lot de destruction" submitLabel="Proposer le lot" onClose={onClose}
      intro="Le lot reprend les dossiers échus, en place et non gelés de la société. Il faudra ensuite l'accord du cabinet, puis celui de la société."
      onSubmit={async () => {
        const r = await post<{ id: string; folders: number }>("/destruction-batches", { organisationId: orgId, note: note || undefined });
        onDone(`Lot proposé : ${plural(r.folders, "dossier")}. Il attend l'accord du cabinet.`, r.id);
      }}>
      <Field label="Société">
        <select className="input" value={orgId} onChange={(e) => setOrgId(e.target.value)} required>
          {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
      </Field>
      <Field label="Note (facultative)"><input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
    </FormModal>
  );
}
