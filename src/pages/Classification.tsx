import { FormEvent, useState } from "react";
import { ClassNode, Doc, get, Organisation, post } from "../api";
import { canWrite, useAuth } from "../auth";
import { ErrorBox, Field, Loading } from "../components/ui";
import { orgColors, plural, useLoad } from "../lib";

/** Every node of a plan, depth first, with its depth (for indentation and for the parent list). */
export function flattenPlan(nodes: ClassNode[], depth = 0): (ClassNode & { depth: number })[] {
  return nodes.flatMap((n) => [{ ...n, depth }, ...flattenPlan(n.children, depth + 1)]);
}

/**
 * The plan de classement: a second tree, one per company (GX › 2025 › Factures).
 * It says what a folder is about; the physical tree says where it is.
 */
export default function Classification() {
  const { user } = useAuth();
  const writer = canWrite(user);
  const orgs = useLoad(() => get<Organisation[]>("/organisations"));
  const [orgId, setOrgId] = useState<string | null>(null);
  const current = orgId ?? orgs.data?.[0]?.id ?? null;
  const plan = useLoad(async () => {
    if (!current) return null;
    const [tree, docs] = await Promise.all([get<ClassNode[]>(`/classification?organisationId=${current}`), get<Doc[]>(`/documents?organisationId=${current}`)]);
    return { tree, docs };
  }, [current]);

  if (orgs.loading && !orgs.data) return <div className="page"><Loading /></div>;
  if (!orgs.data) return <div className="page"><ErrorBox error={orgs.error} /></div>;
  if (!orgs.data.length) return <div className="page"><div className="card empty">Aucune société : un admin doit d'abord en créer une.</div></div>;
  const color = orgColors(orgs.data);
  const flat = plan.data ? flattenPlan(plan.data.tree) : [];
  const used = new Map<string, number>();
  for (const d of plan.data?.docs ?? []) if (d.classificationId) used.set(d.classificationId, (used.get(d.classificationId) ?? 0) + 1);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <p className="eyebrow">Paramètres</p>
          <h1 className="title">Plan de classement</h1>
          <p className="muted" style={{ margin: "6px 0 0", fontSize: 14, maxWidth: 680, lineHeight: 1.5 }}>
            Un plan par société. Il dit de quoi parle un dossier ; le plan des salles dit où il est rangé.
          </p>
        </div>
      </div>

      <div className="tabs" role="tablist" style={{ maxWidth: 640, flexWrap: "wrap" }}>
        {orgs.data.map((o) => (
          <button key={o.id} role="tab" aria-selected={o.id === current} onClick={() => setOrgId(o.id)}>
            <span className="dot" style={{ width: 10, height: 10, marginRight: 6, background: color(o.id).color }} />{o.name}
          </button>
        ))}
      </div>

      <div className="row">
        <section className="card flush grow">
          <div className="card-head"><h2>{color(current).name}</h2><span className="s13 muted">{plural(flat.length, "rubrique")}</span></div>
          {plan.error ? <div style={{ padding: 18 }}><ErrorBox error={plan.error} /></div> : !plan.data ? <Loading /> : flat.length === 0 ? (
            <div className="empty">Pas encore de plan pour cette société.{writer ? " Ajoutez une première rubrique." : ""}</div>
          ) : (
            <table className="t">
              <thead><tr><th>Rubrique</th><th>Code</th><th style={{ textAlign: "right" }}>Dossiers</th></tr></thead>
              <tbody>
                {flat.map((n) => (
                  <tr key={n.id}>
                    <th scope="row" style={{ paddingLeft: 14 + n.depth * 22 }}>{n.depth > 0 && <span className="muted" aria-hidden="true">└ </span>}{n.label}</th>
                    <td className="mono s13">{n.code}</td>
                    <td style={{ textAlign: "right" }}>{used.get(n.id) ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        {writer && current && <AddNode key={current} orgId={current} parents={flat} onDone={plan.reload} />}
      </div>
    </div>
  );
}

function AddNode({ orgId, parents, onDone }: { orgId: string; parents: (ClassNode & { depth: number })[]; onDone: () => void }) {
  const [f, setF] = useState({ parentId: "", code: "", label: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const parent = parents.find((p) => p.id === f.parentId);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError(null);
    try {
      await post("/classification", { organisationId: orgId, parentId: f.parentId || undefined, code: f.code.trim(), label: f.label.trim() });
      setF({ ...f, code: "", label: "" }); onDone();
    } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <form className="card side stack" style={{ gap: 14 }} onSubmit={submit}>
      <h2>Ajouter une rubrique</h2>
      <Field label="Sous">
        <select className="input" value={f.parentId} onChange={(e) => setF({ ...f, parentId: e.target.value, code: e.target.value ? `${parents.find((p) => p.id === e.target.value)!.code}.` : "" })}>
          <option value="">— Racine du plan —</option>
          {parents.map((p) => <option key={p.id} value={p.id}>{"\u00a0\u00a0".repeat(p.depth)}{p.code} · {p.label}</option>)}
        </select>
      </Field>
      <Field label="Code (unique dans le cabinet)"><input className="input mono" required value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} placeholder={parent ? `${parent.code}.FAC` : "GX"} /></Field>
      <Field label="Libellé"><input className="input" required value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} placeholder="Factures" /></Field>
      <ErrorBox error={error} />
      <button className="btn primary" disabled={busy}>{busy ? "…" : "Ajouter"}</button>
      <p className="small muted" style={{ margin: 0 }}>Il faut l'accès « Gestion » à la société.</p>
    </form>
  );
}
