// Thin client for the archive API. Every call goes through /api (Vite proxy) with the saved JWT.

export type Role = "admin" | "archivist" | "viewer";
export type User = { id: string; email: string; fullName: string; role: Role; tenantId: string; tenantName: string; tenantSlug: string };
export type Organisation = { id: string; name: string; isInternal: boolean; status: "active" | "left" };
export type LevelType = { id: string; name: string; depth: number; canHoldDocuments: boolean };
export type NodeStatus = "active" | "lost" | "damaged" | "restituted" | "destroyed";
export type ArchiveNode = {
  id: string; parentId: string | null; levelTypeId: string; organisationId: string | null;
  kind: "standard" | "virtual" | "transit"; status: NodeStatus; cote: string; qrCode: string | null;
  label: string | null; path: string; capacity: number | null;
  layout?: { face: "f1" | "f2" | "f3" | "f4" | "centre"; order: number; offset: number } | null;
};
export type TreeNode = ArchiveNode & { children: TreeNode[] };
export type DocStatus = "in_place" | "on_loan" | "missing" | "damaged" | "restituted" | "destroyed";
export type Doc = {
  id: string; organisationId: string; nodeId: string; classificationId: string | null; documentTypeId: string;
  cote: string; series: string | null; number: number | null; title: string | null;
  metadata: Record<string, unknown>; isComplete: boolean; legalHold: boolean; legalHoldReason: string | null;
  documentDate: string | null; retentionUntil: string | null; status: DocStatus; createdAt: string;
};
export type PieceStatus = "missing" | "received" | "filed" | "withdrawn";
export type Piece = {
  id: string; documentId: string; requiredPieceId: string | null; label: string; isDischarge: boolean;
  status: PieceStatus; receivedAt: string | null; filedAt: string | null; withdrawnAt: string | null;
  withdrawnToName: string | null; withdrawnToRelation: string | null; note: string | null; createdAt: string;
};
export type DocEvent = {
  id: string; action: string; actorId: string | null; fromNodeId: string | null; toNodeId: string | null;
  pieceId: string | null; requestId: string | null; details: Record<string, unknown>; occurredAt: string;
  actorName?: string | null; // who did it (null for system events)
};
export type DocCard = Doc & { location: { id: string; cote: string; label: string | null }[]; pieces: Piece[]; history: DocEvent[] };
export type FieldType = "text" | "number" | "date" | "boolean" | "select" | "multiselect";
export type MetadataField = { id: string; key: string; label: string; dataType: FieldType; required: boolean; options: string[] | null; searchable: boolean };
export type RequiredPiece = { id: string; label: string; mandatory: boolean };
export type Retention = { keepYears: number; finalAction: "destroy" | "keep_forever" | "review"; legalBasis: string | null };
export type DocType = { id: string; name: string; description: string | null };
export type DocTypeFull = DocType & { fields: MetadataField[]; requiredPieces: RequiredPiece[]; retention: Retention | null };
export type PendingPiece = { pieceId: string; label: string; receivedAt: string; documentId: string; documentCote: string; boxCote: string };
export type ScanResult = { box: ArchiveNode; folders: Doc[]; pendingPieces: Piece[] };
export type Incident = {
  id: string; type: string; status: "open" | "investigating" | "resolved" | "closed_unresolved";
  nodeId: string | null; documentId: string | null; description: string | null; reportedAt: string;
  clientNotifiedAt: string | null; boxCote: string | null; documentCote: string | null;
};

const TOKEN_KEY = "archives.token";
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t: string | null) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

/** Error with the API's own message, e.g. "Wrong box: this folder is in S1-E05-B03…". */
export class ApiError extends Error {
  constructor(public status: number, message: string, public body: unknown) { super(message); }
}

/** Called on 401 so the app can go back to the login page. */
let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = getToken();
  const res = await fetch("/api" + path, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized();
    throw new ApiError(res.status, describeError(data, res.status), data);
  }
  return data as T;
}

const FIELD_NAMES: Record<string, string> = {
  cote: "cote", name: "nom", email: "e-mail", slug: "identifiant", depth: "profondeur", series: "série", number: "numéro",
  code: "code", label: "libellé", pv_number: "n° de PV", qr_code: "code QR",
};

function describeError(data: any, status: number): string {
  if (data?.errors?.length) return data.errors.map((e: any) => (e.path ? `${e.path} : ` : "") + e.message).join(" · ");
  // Postgres unique violation, e.g. 'Key (tenant_id, cote)=(…, GX-1) already exists.' → "Déjà utilisé : cote GX-1"
  const dup = status === 409 && /Key \((.+)\)=\((.+)\) already exists/.exec(data?.detail ?? "");
  if (dup) {
    const cols = dup[1].split(", "), vals = dup[2].split(", ");
    const pairs = cols.map((c, i) => [c, vals[i]]).filter(([c]) => c !== "tenant_id");
    return "Déjà utilisé : " + pairs.map(([c, v]) => `${FIELD_NAMES[c] ?? c} ${v}`).join(", ");
  }
  if (typeof data?.message === "string") return data.message;
  if (status === 0 || status >= 500) return "Le serveur ne répond pas. L'API est-elle démarrée ?";
  return `Erreur ${status}`;
}

export const get = <T,>(path: string) => api<T>("GET", path);
export const post = <T,>(path: string, body?: unknown) => api<T>("POST", path, body ?? {});
export const del = <T,>(path: string) => api<T>("DELETE", path);

export type AccessLevel = "read" | "write" | "manage";
export type Access = { id: string; userId: string; organisationId: string; level: AccessLevel; grantedAt: string };
export type UserRow = { id: string; email: string; fullName: string; role: Role };
export const patch = <T,>(path: string, body: unknown) => api<T>("PATCH", path, body);

export type BatchStatus = "proposed" | "approved_internal" | "approved_client" | "executed" | "cancelled";
export type Batch = {
  id: string; organisationId: string; status: BatchStatus; proposedBy: string; proposedAt: string;
  approvedBy: string | null; approvedAt: string | null; clientApproverName: string | null; clientApprovedAt: string | null;
  executedBy: string | null; executedAt: string | null; method: string | null; provider: string | null; pvNumber: string | null; note: string | null;
};
export type BatchItem = {
  itemId: string; documentId: string; cote: string; title: string | null; retentionUntil: string | null;
  excluded: boolean; exclusionReason: string | null; status: DocStatus;
};
export type BatchDetail = Batch & { items: BatchItem[] };

export type RequestStatus = "pending" | "approved" | "rejected" | "delivered" | "returned" | "closed" | "cancelled";
export type ArchiveRequest = {
  id: string; type: "copy" | "original" | "loan" | "destruction" | "transfer" | "restitution"; status: RequestStatus;
  documentId: string | null; organisationId: string | null; reason: string | null; requestedAt: string; closedAt: string | null;
  documentCote: string | null;
};
export type RequestDetail = ArchiveRequest & { items: { id: string; nodeId: string | null; documentId: string | null; handedOverAt: string | null }[] };

export type ClassNode = { id: string; organisationId: string; parentId: string | null; code: string; label: string; children: ClassNode[] };

export type CheckResult = "found" | "misplaced" | "missing" | "unexpected";
export type CheckOutcome = {
  place: string; totals: Record<CheckResult, number>; outOfScope: number;
  lines: { result: CheckResult; cote: string | null; code: string }[];
};
export type CampaignReport = {
  campaign: string; totals: Partial<Record<CheckResult, number>>;
  lines: { result: CheckResult; place: string; scannedCode: string | null; note: string | null; checkedAt: string }[];
};

// ---------- Lot 1: pagination, global search, imports, printed documents ----------
export type Paged<T> = { items: T[]; total: number; page: number; pageSize: number };
export type SearchPlace = {
  id: string; cote: string; label: string | null; qrCode: string | null; kind: ArchiveNode["kind"]; status: NodeStatus;
  organisationId: string | null; level: string; holdsFolders: boolean;
};
export type SearchFolder = { id: string; cote: string; title: string | null; series: string | null; number: number | null; organisationId: string; status: DocStatus; nodeId: string };
export type SearchResult = { query: string; places: SearchPlace[]; folders: SearchFolder[] };
export type ImportLine = { row: number; cote: string; errors: string[] };
export type ImportMode = "all" | "valid";
export type ImportReport = { total: number; valid: number; created: number; dryRun: boolean; mode?: ImportMode; lines: ImportLine[] };
export type PrintBatchItem = BatchItem & { series: string | null; number: number | null; documentDate: string | null; documentType: string; boxCote: string };
export type PrintBatch = Batch & {
  organisationName: string | null; proposedByName: string | null; approvedByName: string | null; executedByName: string | null;
  items: PrintBatchItem[];
};

// ---------- alerts (header bell) ----------
export type AlertLoan = { requestId: string; documentId: string; cote: string; title: string | null; dueAt: string; requestedByName: string | null; organisationName: string };
export type AlertRetention = { organisationId: string; organisationName: string; count: number; oldest: string };
export type AlertRequest = { requestId: string; type: string; documentId: string | null; cote: string | null; requestedAt: string; requestedByName: string | null };
export type AlertBatch = { batchId: string; status: "proposed" | "approved_internal" | "approved_client"; proposedAt: string; organisationName: string; count: number };
export type Alerts = {
  overdueLoans: AlertLoan[]; dueSoonLoans: AlertLoan[]; retention: AlertRetention[];
  pendingRequests: AlertRequest[]; batches: AlertBatch[]; total: number; dueSoonDays: number;
};
