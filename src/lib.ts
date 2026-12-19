import { useCallback, useEffect, useState } from "react";
import { DocStatus, Organisation, PieceStatus, TreeNode } from "./api";

// ---------- data loading ----------

/** Runs an async loader, exposes data / error / reload. Reloads when deps change. */
export function useLoad<T>(loader: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(loader, deps);
  const reload = useCallback(() => {
    setLoading(true);
    return run().then((d) => { setData(d); setError(null); }).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, [run]);
  useEffect(() => { reload(); }, [reload]);
  return { data, error, loading, reload };
}

// ---------- organisations: one colour each, as in the mockup ----------

const PALETTE = [
  { color: "#2563EB", bg: "#DBEAFE", fg: "#1E40AF" }, // blue (GX)
  { color: "#EA580C", bg: "#FFEDD5", fg: "#9A3412" }, // orange (Atlas)
  { color: "#0D9488", bg: "#CCFBF1", fg: "#115E59" }, // teal (Nova)
  { color: "#7C3AED", bg: "#EDE9FE", fg: "#5B21B6" },
  { color: "#DB2777", bg: "#FCE7F3", fg: "#9D174D" },
  { color: "#CA8A04", bg: "#FEF9C3", fg: "#854D0E" },
];
const INTERNAL = { color: "#94A3B8", bg: "#E2E8F0", fg: "#334155" };
const NONE = { color: "#CBD5E1", bg: "#F1F5F9", fg: "#475569" };

export type OrgColor = typeof NONE;

/** Stable colour per organisation: by creation order, internal one in grey. */
export function orgColors(orgs: Organisation[]) {
  const map = new Map<string, OrgColor & { name: string }>();
  let i = 0;
  for (const o of orgs) map.set(o.id, { ...(o.isInternal ? INTERNAL : PALETTE[i++ % PALETTE.length]), name: o.name });
  return (id: string | null | undefined) => (id && map.get(id)) || { ...NONE, name: "—" };
}

// ---------- physical tree ----------

export function flatten(nodes: TreeNode[]): TreeNode[] {
  return nodes.flatMap((n) => [n, ...flatten(n.children)]);
}

// ---------- labels ----------

export const DOC_STATUS: Record<DocStatus, { label: string; bg: string; fg: string }> = {
  in_place: { label: "En place", bg: "#DCFCE7", fg: "#166534" },
  on_loan: { label: "Prêté", bg: "#DBEAFE", fg: "#1E40AF" },
  missing: { label: "Manquant", bg: "#FEE2E2", fg: "#991B1B" },
  damaged: { label: "Abîmé", bg: "#FFEDD5", fg: "#9A3412" },
  restituted: { label: "Restitué", bg: "#E2E8F0", fg: "#334155" },
  destroyed: { label: "Détruit", bg: "#E2E8F0", fg: "#334155" },
};

export const PIECE_STATUS: Record<PieceStatus, { label: string; bg: string; fg: string; dot: string }> = {
  missing: { label: "Manquante", bg: "#FEE2E2", fg: "#991B1B", dot: "#DC2626" },
  received: { label: "Reçue", bg: "#FEF3C7", fg: "#92400E", dot: "#D97706" },
  filed: { label: "Classée", bg: "#DCFCE7", fg: "#166534", dot: "#16A34A" },
  withdrawn: { label: "Retirée", bg: "#E2E8F0", fg: "#334155", dot: "#64748B" },
};

export const EVENT_LABEL: Record<string, { label: string; color: string }> = {
  created: { label: "Dossier créé", color: "#94A3B8" },
  updated: { label: "Dossier modifié", color: "#94A3B8" },
  metadata_changed: { label: "Métadonnées modifiées", color: "#94A3B8" },
  moved: { label: "Déplacé", color: "#2563EB" },
  copied: { label: "Copie remise", color: "#2563EB" },
  consulted: { label: "Consultation sur place", color: "#2563EB" },
  lent: { label: "Prêté", color: "#2563EB" },
  returned: { label: "Rendu", color: "#2563EB" },
  request_created: { label: "Demande créée", color: "#94A3B8" },
  request_approved: { label: "Demande approuvée", color: "#94A3B8" },
  request_rejected: { label: "Demande refusée", color: "#DC2626" },
  piece_received: { label: "Pièce reçue", color: "#D97706" },
  piece_filed: { label: "Pièce classée", color: "#16A34A" },
  piece_withdrawn: { label: "Pièce retirée", color: "#64748B" },
  folder_completed: { label: "Dossier complet", color: "#16A34A" },
  restituted: { label: "Restitué", color: "#64748B" },
  destruction_proposed: { label: "Proposé à la destruction", color: "#DC2626" },
  destruction_approved: { label: "Destruction approuvée", color: "#DC2626" },
  destroyed: { label: "Détruit", color: "#DC2626" },
  incident_reported: { label: "Incident signalé", color: "#DC2626" },
  incident_resolved: { label: "Incident résolu", color: "#16A34A" },
};

export const INCIDENT_TYPE: Record<string, string> = {
  lost: "Perdu", damaged_water: "Dégât des eaux", damaged_fire: "Incendie",
  damaged_pests: "Nuisibles", damaged_other: "Abîmé", found_again: "Retrouvé",
};

export const FINAL_ACTION: Record<string, string> = {
  destroy: "puis destruction", review: "puis tri", keep_forever: "conservation définitive",
};

// ---------- dates ----------

export const fmtDate = (d: string | null | undefined) => (d ? new Date(d).toLocaleDateString("fr-FR") : "—");
export const fmtDateTime = (d: string) =>
  new Date(d).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** "aujourd'hui", "hier", "il y a 3 jours" */
export function since(d: string) {
  const days = Math.floor((Date.now() - new Date(d).getTime()) / 864e5);
  if (days <= 0) return "aujourd'hui";
  if (days === 1) return "hier";
  return `il y a ${days} jours`;
}

export const plural = (n: number, one: string, many = one + "s") => `${n.toLocaleString("fr-FR")} ${n > 1 ? many : one}`;

export const BATCH_STATUS: Record<string, { label: string; bg: string; fg: string }> = {
  proposed: { label: "Proposé", bg: "#FEF3C7", fg: "#92400E" },
  approved_internal: { label: "Accord du cabinet", bg: "#DBEAFE", fg: "#1E40AF" },
  approved_client: { label: "Accord de la société", bg: "#E0E7FF", fg: "#3730A3" },
  executed: { label: "Détruit", bg: "#E2E8F0", fg: "#334155" },
  cancelled: { label: "Annulé", bg: "#F1F5F9", fg: "#475569" },
};

export const INCIDENT_STATUS: Record<string, { label: string; bg: string; fg: string }> = {
  open: { label: "Ouvert", bg: "#FEE2E2", fg: "#991B1B" },
  investigating: { label: "En recherche", bg: "#FEF3C7", fg: "#92400E" },
  resolved: { label: "Résolu", bg: "#DCFCE7", fg: "#166534" },
  closed_unresolved: { label: "Clos sans solution", bg: "#E2E8F0", fg: "#334155" },
};

export const CHECK_RESULT: Record<string, { label: string; bg: string; fg: string }> = {
  found: { label: "Trouvé", bg: "#DCFCE7", fg: "#166534" },
  missing: { label: "Manquant", bg: "#FEE2E2", fg: "#991B1B" },
  misplaced: { label: "Mal rangé", bg: "#FEF3C7", fg: "#92400E" },
  unexpected: { label: "Inconnu", bg: "#E2E8F0", fg: "#334155" },
};

export const REQUEST_STATUS: Record<string, { label: string; bg: string; fg: string }> = {
  pending: { label: "En attente", bg: "#FEF3C7", fg: "#92400E" },
  approved: { label: "Approuvée", bg: "#DBEAFE", fg: "#1E40AF" },
  delivered: { label: "En cours", bg: "#E0E7FF", fg: "#3730A3" },
  closed: { label: "Terminée", bg: "#DCFCE7", fg: "#166534" },
  returned: { label: "Rendue", bg: "#DCFCE7", fg: "#166534" },
  rejected: { label: "Refusée", bg: "#FEE2E2", fg: "#991B1B" },
  cancelled: { label: "Annulée", bg: "#F1F5F9", fg: "#475569" },
};

/** The boxes (and virtual boxes) of the tree: where folders can be. */
export function boxesOf(nodes: TreeNode[], holderLevelIds: Set<string>) {
  return nodes.filter((n) => n.kind !== "transit" && (holderLevelIds.has(n.levelTypeId) || n.kind === "virtual"));
}
