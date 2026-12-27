import { CSSProperties, ReactNode } from "react";
import { LevelType, TreeNode } from "../api";

export type LevelKind = "room" | "cabinet" | "shelf" | "box" | "transit" | "virtual" | "other";

/** Guess what a level is from its name and role, so each cabinet admin's own words get a fitting icon. */
export function levelKind(level: LevelType | undefined, node?: Pick<TreeNode, "kind">): LevelKind {
  if (node?.kind === "transit") return "transit";
  if (node?.kind === "virtual") return "virtual";
  if (!level) return "other";
  if (level.canHoldDocuments) return "box";
  const n = level.name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (level.depth === 0 || /salle|local|depot|batiment|magasin|piece/.test(n)) return "room";
  if (/armoire|placard|coffre|meuble|caisson|compactus|classeur|tiroir/.test(n)) return "cabinet";
  if (/etagere|rayon|rayonnage|tablette|travee|niveau|planche/.test(n)) return "shelf";
  return "other";
}

const steel = "linear-gradient(90deg, #CBD5E1, #F8FAFC 50%, #CBD5E1)";
const kraft = "linear-gradient(90deg, #B07F48, #DDB781 50%, #A47440)";
const abs = (st: CSSProperties): CSSProperties => ({ position: "absolute", ...st });

/** Little drawings of the real furniture (as in the mockups), drawn on a 32 px grid. */
const ART: Record<LevelKind, ReactNode> = {
  room: <>
    <span style={abs({ inset: 3, border: "3px solid #334155", borderRadius: 2, background: "#F8FAFC", backgroundImage: "linear-gradient(#E2E8F0 1px, transparent 1px), linear-gradient(90deg, #E2E8F0 1px, transparent 1px)", backgroundSize: "5px 5px" })} />
    <span style={abs({ left: 8, top: 7, width: 16, height: 5, borderRadius: 1, background: "linear-gradient(135deg, #F1F5F9, #94A3B8)", boxShadow: "inset 0 -1.5px 0 #475569" })} />
    <span style={abs({ left: 7, bottom: 3, width: 7, height: 3, background: "#F8FAFC" })} />
  </>,
  cabinet: <>
    <span style={abs({ left: 6, top: 2, width: 20, height: 28, borderRadius: 2, background: steel, boxShadow: "inset 0 0 0 1px #94A3B8, 0 3px 4px -2px rgba(15,23,42,.5)" })} />
    <span style={abs({ left: 15.5, top: 4, width: 1, height: 24, background: "#94A3B8" })} />
    <span style={abs({ left: 13, top: 13, width: 1.5, height: 5, borderRadius: 1, background: "#475569" })} />
    <span style={abs({ left: 17.5, top: 13, width: 1.5, height: 5, borderRadius: 1, background: "#475569" })} />
  </>,
  shelf: <>
    <span style={abs({ left: 4, top: 3, width: 24, height: 26, borderRadius: 2, background: "linear-gradient(#2B3442, #3D4859)", boxShadow: "inset 0 0 0 2px #CBD5E1" })} />
    {[7, 11, 15, 19].map((x) => <span key={x} style={abs({ left: x, top: 6, width: 3, height: 8, borderRadius: .5, background: kraft })} />)}
    <span style={abs({ left: 4, top: 14, width: 24, height: 2, background: "#CBD5E1" })} />
    {[7, 11].map((x) => <span key={x} style={abs({ left: x, top: 18, width: 3, height: 8, borderRadius: .5, background: kraft })} />)}
    <span style={abs({ left: 4, top: 26, width: 24, height: 2, background: "#CBD5E1" })} />
  </>,
  box: <>
    <span style={abs({ left: 9, top: 2, width: 14, height: 28, borderRadius: 2, background: kraft, boxShadow: "inset 0 0 0 1px rgba(70,45,15,.3), 0 2px 0 rgba(0,0,0,.2)" })} />
    <span style={abs({ left: 11, top: 5, width: 10, height: 3, borderRadius: 1, background: "var(--accent)" })} />
    <span style={abs({ left: 11, top: 10, width: 10, height: 9, borderRadius: 1, background: "#FFFDF6" })} />
    <span style={abs({ left: 13, top: 23, width: 6, height: 3, borderRadius: 9, background: "#3B2A17" })} />
  </>,
  transit: <>
    {[[3, 9, -8], [9, 5, 5], [12, 12, 0]].map(([l, t, r]) => (
      <span key={l} style={abs({ left: l, top: t, width: 17, height: 12, borderRadius: 2, background: "#fff", transform: `rotate(${r}deg)`, boxShadow: "0 1px 2px rgba(15,23,42,.3), inset 0 0 0 1px #E2E8F0", backgroundImage: "linear-gradient(to bottom right, transparent 47%, #CBD5E1 50%, transparent 53%), linear-gradient(to bottom left, transparent 47%, #CBD5E1 50%, transparent 53%)", backgroundSize: "100% 60%", backgroundRepeat: "no-repeat" })} />
    ))}
  </>,
  virtual: <>
    <span style={abs({ left: 8, top: 3, width: 16, height: 26, borderRadius: "2px 4px 4px 2px", background: "linear-gradient(90deg, #5B21B6, #7C3AED 30%, #6D28D9)", boxShadow: "0 2px 3px rgba(15,23,42,.35)" })} />
    <span style={abs({ left: 11, top: 9, width: 10, height: 6, borderRadius: 1, background: "#FFFDF6" })} />
  </>,
  other: <span style={abs({ inset: 6, borderRadius: 4, background: steel, boxShadow: "inset 0 0 0 1px #94A3B8" })} />,
};

/** A small drawing of the level's real furniture: room plan, steel cabinet, open shelf, cardboard box… */
export function LevelIcon({ kind, size = 28 }: { kind: LevelKind; size?: number }) {
  return (
    <span aria-hidden="true" style={{ width: size, height: size, flex: "none", display: "inline-block", position: "relative" }}>
      <span style={{ position: "absolute", left: 0, top: 0, width: 32, height: 32, transform: `scale(${size / 32})`, transformOrigin: "0 0" }}>{ART[kind]}</span>
    </span>
  );
}
