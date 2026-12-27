import { CSSProperties, PointerEvent as RPointerEvent, useRef } from "react";

export type Face = "f1" | "f2" | "f3" | "f4" | "centre";
export type NodeLayout = { face: Face; order: number; offset: number };

export const FACES: { key: Face; label: string; short: string }[] = [
  { key: "f1", label: "Face 1 · nord", short: "Face 1" },
  { key: "f2", label: "Face 2 · est", short: "Face 2" },
  { key: "f3", label: "Face 3 · sud", short: "Face 3" },
  { key: "f4", label: "Face 4 · ouest", short: "Face 4" },
  { key: "centre", label: "Centre", short: "Centre" },
];

export type PlanItem = { id: string; code: string; title: string; layout: NodeLayout | null; fill: number | null };

// The room is drawn at a fixed scale: inner floor 720 × 500 px, cabinets 96 × 34 px seen from above.
const W = 720, H = 500, L = 96, D = 34, CW = 260, CD = 36;
const SPAN: Record<Face, [number, number]> = { f1: [30, W - 30], f2: [50, H - 50], f3: [120, W - 30], f4: [50, H - 130], centre: [170, 330] };
const MAX: Record<Face, number> = { f1: 6, f2: 4, f3: 5, f4: 3, centre: 4 };

/**
 * Every cabinet gets a face and an order: its saved place, or else the next free spot along the walls,
 * so a room nobody has laid out yet still shows a sensible plan.
 */
export function resolveLayout(items: { id: string; layout: NodeLayout | null }[]): Map<string, NodeLayout> {
  const out = new Map<string, NodeLayout>();
  const count: Record<Face, number> = { f1: 0, f2: 0, f3: 0, f4: 0, centre: 0 };
  for (const it of items) if (it.layout) { out.set(it.id, it.layout); count[it.layout.face]++; }
  for (const it of items) {
    if (it.layout) continue;
    // fill the north wall first, then the south, east, west walls, then the centre
    const face = (["f1", "f3", "f2", "f4", "centre"] as Face[]).find((f) => count[f] < MAX[f]) ?? "centre";
    count[face]++;
    out.set(it.id, { face, order: count[face], offset: 0 });
  }
  return normalise(out);
}

/** Orders on each face become 1, 2, 3… in their current sequence. */
export function normalise(map: Map<string, NodeLayout>): Map<string, NodeLayout> {
  const out = new Map<string, NodeLayout>();
  for (const f of FACES) {
    [...map.entries()].filter(([, l]) => l.face === f.key).sort((a, b) => a[1].order - b[1].order)
      .forEach(([id, l], i) => out.set(id, { ...l, order: i + 1 }));
  }
  return out;
}

type Box = { x: number; y: number; w: number; h: number; vertical: boolean; free: number; front: string };

function geometry(face: Face, order: number, total: number, offset: number): Box {
  const [a, b] = SPAN[face];
  const slot = (b - a) / Math.max(total, 1);
  if (face === "centre") {
    const y = a + slot * (order - 1) + (slot - CD) / 2;
    const free = Math.max(0, (W - 2 * 150 - CW) / 2);
    return { x: (W - CW) / 2 + (offset / 100) * free, y, w: CW, h: CD, vertical: false, free, front: "inset 0 -4px 0" };
  }
  const vertical = face === "f2" || face === "f4";
  const len = vertical ? L : L;
  const free = Math.max(0, (slot - len) / 2);
  const along = a + slot * (order - 1) + (slot - len) / 2 + (offset / 100) * free;
  if (face === "f1") return { x: along, y: 4, w: L, h: D, vertical, free, front: "inset 0 -5px 0" };
  if (face === "f3") return { x: along, y: H - D - 4, w: L, h: D, vertical, free, front: "inset 0 5px 0" };
  if (face === "f2") return { x: W - D - 4, y: along, w: D, h: L, vertical, free, front: "inset 5px 0 0" };
  return { x: 4, y: along, w: D, h: L, vertical, free, front: "inset -5px 0 0" };
}

/**
 * The room seen from above: four walls, the door, the centre area, and each cabinet against its wall.
 * Read-only on the room page; on the plan editor the selected cabinet can be dragged along its wall.
 */
export function FloorPlan({ items, layout, selectedId, onSelect, onSlide, scale = 1 }: {
  items: PlanItem[]; layout: Map<string, NodeLayout>; selectedId?: string | null;
  onSelect?: (id: string) => void; onSlide?: (id: string, offset: number) => void; scale?: number;
}) {
  const drag = useRef<{ id: string; start: number; offset: number; free: number; vertical: boolean } | null>(null);
  const totals: Record<Face, number> = { f1: 0, f2: 0, f3: 0, f4: 0, centre: 0 };
  for (const l of layout.values()) totals[l.face]++;

  const down = (e: RPointerEvent<HTMLButtonElement>, id: string, g: Box, offset: number) => {
    onSelect?.(id);
    if (!onSlide || g.free === 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id, start: g.vertical ? e.clientY : e.clientX, offset, free: g.free, vertical: g.vertical };
  };
  const move = (e: RPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || !onSlide) return;
    const delta = ((d.vertical ? e.clientY : e.clientX) - d.start) / scale;
    onSlide(d.id, Math.round(Math.max(-100, Math.min(100, d.offset + (delta / d.free) * 100))));
  };

  const label = (text: string, style: CSSProperties) => (
    <span aria-hidden="true" style={{ position: "absolute", fontSize: 11, fontWeight: 700, letterSpacing: ".06em", color: "#475569", ...style }}>{text}</span>
  );

  return (
    <div style={{ width: (W + 92) * scale, height: (H + 72) * scale, flex: "none" }}>
      <div style={{ position: "relative", width: W + 92, height: H + 72, transform: `scale(${scale})`, transformOrigin: "0 0" }}>
        {label("FACE 1 · NORD", { left: 0, right: 0, top: 0, textAlign: "center" })}
        {label("FACE 2 · EST", { right: 0, top: H / 2, writingMode: "vertical-rl" })}
        {label("FACE 3 · SUD", { left: 0, right: 0, bottom: 0, textAlign: "center" })}
        {label("FACE 4 · OUEST", { left: 0, top: H / 2 - 10, writingMode: "vertical-rl", transform: "rotate(180deg)" })}
        <div style={{
          position: "absolute", left: 36, top: 26, width: W, height: H, border: "10px solid #334155", borderRadius: 4,
          backgroundColor: "#F8FAFC", backgroundImage: "linear-gradient(#E2E8F0 1px, transparent 1px), linear-gradient(90deg, #E2E8F0 1px, transparent 1px)",
          backgroundSize: "24px 24px", boxShadow: "inset 0 0 0 1px #CBD5E1",
        }}>
          <div aria-hidden="true" style={{ position: "absolute", left: 22, bottom: -10, width: 70, height: 10, background: "#F8FAFC" }} />
          <div aria-hidden="true" style={{ position: "absolute", left: 22, bottom: 0, width: 70, height: 70, borderTopRightRadius: 70, borderTop: "1.5px dashed #94A3B8", borderRight: "1.5px dashed #94A3B8" }} />
          <span style={{ position: "absolute", left: 30, bottom: 8, fontSize: 11, color: "#64748B" }}>Porte</span>
          <div aria-hidden="true" style={{ position: "absolute", left: 150, top: 150, width: W - 300, height: 200, border: "1.5px dashed var(--accent-mid)", borderRadius: 10, background: "color-mix(in srgb, var(--accent-soft) 35%, transparent)" }} />
          <span aria-hidden="true" style={{ position: "absolute", left: 160, top: 156, fontSize: 11, fontWeight: 600, color: "var(--accent)" }}>CENTRE</span>
          {items.map((it) => {
            const l = layout.get(it.id);
            if (!l) return null;
            const g = geometry(l.face, l.order, totals[l.face], l.offset);
            const on = it.id === selectedId;
            const face = FACES.find((f) => f.key === l.face)!;
            return (
              <button key={it.id} type="button" title={it.title}
                aria-label={`${it.title}, ${face.label}, position ${l.order} sur ${totals[l.face]}`} aria-pressed={onSelect ? on : undefined}
                onPointerDown={(e) => down(e, it.id, g, l.offset)} onPointerMove={move} onPointerUp={() => { drag.current = null; }}
                onClick={() => onSelect?.(it.id)}
                style={{
                  position: "absolute", left: g.x, top: g.y, width: g.w, height: g.h, padding: 0, borderRadius: 3, touchAction: "none",
                  cursor: onSlide ? (on ? "grab" : "pointer") : "pointer", display: "flex", alignItems: "center", justifyContent: "center",
                  background: on ? "linear-gradient(135deg, var(--accent-soft), var(--accent-mid))" : "linear-gradient(135deg, #F1F5F9, #CBD5E1)",
                  border: on ? "2px solid var(--accent)" : "1px solid #94A3B8", color: on ? "var(--accent-dark)" : "#334155",
                  boxShadow: `${on ? "0 0 0 5px color-mix(in srgb, var(--accent) 18%, transparent)" : "0 3px 6px rgba(15,23,42,.2)"}, ${g.front} ${on ? "var(--accent)" : "#475569"}`,
                }}>
                <span className="mono" style={{ fontSize: 11, fontWeight: 600, writingMode: g.vertical ? "vertical-rl" : undefined, overflow: "hidden", whiteSpace: "nowrap", maxWidth: g.vertical ? undefined : g.w - 8, maxHeight: g.vertical ? g.h - 8 : undefined }}>{it.code}</span>
                {it.fill !== null && (
                  <span aria-hidden="true" style={{ position: "absolute", background: "rgba(15,23,42,.15)", borderRadius: 2, ...(g.vertical ? { top: 6, bottom: 6, width: 4, [l.face === "f2" ? "right" : "left"]: 5 } : { left: 6, right: 6, height: 4, [l.face === "f3" ? "top" : "bottom"]: 5 }) }}>
                    <span style={{ position: "absolute", left: 0, bottom: 0, background: it.fill >= 0.9 ? "#DC2626" : "#334155", borderRadius: 2, ...(g.vertical ? { width: "100%", height: `${Math.round(it.fill * 100)}%` } : { height: "100%", width: `${Math.round(it.fill * 100)}%` }) }} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
