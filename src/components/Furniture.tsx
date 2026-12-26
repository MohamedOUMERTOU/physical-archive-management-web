import { CSSProperties, ReactNode } from "react";

/**
 * The drawn furniture of the mockups, in CSS: a steel cabinet seen open, cardboard archive boxes standing
 * on its shelves, a box seen in 3D, a folder. No images: everything is gradients and shadows.
 */

/** A steel frame with a dark inside; its children are shelf rows (CabinetRow). */
export function Cabinet({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <div className="cab" style={style}><div className="cab-in">{children}</div></div>;
}

/** One shelf: what stands on it, then the steel plank. */
export function CabinetRow({ children }: { children: ReactNode }) {
  return <div><div className="cab-row">{children}</div><div className="plank" /></div>;
}

/** The spine of an archive box standing on a shelf: colour band (the company), label, finger hole. */
export function BoxSpine({ color, label, small }: { color: string; label?: string; small?: boolean }) {
  return (
    <span className={"kbox-face" + (small ? " sm" : "")}>
      <span className="band" style={{ background: color }} />
      {label !== undefined && <span className="lab">{label}</span>}
      <span className="hole" />
    </span>
  );
}

/** An archive box seen in 3D, front label with its cote: the picture of the selected box. */
export function Box3D({ color, cote, caption, scale = 1 }: { color: string; cote: string; caption?: string; scale?: number }) {
  return (
    <div aria-hidden="true" style={{ width: 190 * scale, height: 160 * scale, flex: "none" }}>
      <div style={{ position: "relative", width: 190, height: 160, transform: `scale(${scale})`, transformOrigin: "0 0" }}>
        <div style={{ position: "absolute", left: 10, top: 0, width: 130, height: 30, background: "linear-gradient(90deg, #E9CC9A, #DDB781)", transform: "skewX(-53deg)", transformOrigin: "0 100%" }} />
        <div style={{ position: "absolute", left: 140, top: 30, width: 40, height: 116, background: "linear-gradient(#B88750, #9C6D3B)", transform: "skewY(-36.87deg)", transformOrigin: "0 0" }} />
        <div style={{ position: "absolute", left: 10, top: 30, width: 130, height: 116, background: "linear-gradient(#DDB781, #C9995E)", boxShadow: "inset 0 0 0 1px rgba(70,45,15,.25)" }}>
          <div style={{ position: "absolute", left: 14, right: 14, top: 10, height: 10, borderRadius: 2, background: color }} />
          <div style={{ position: "absolute", left: 12, right: 12, top: 26, height: 52, background: "#FFFDF6", borderRadius: 2, boxShadow: "inset 0 0 0 1px rgba(0,0,0,.1)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3, padding: "0 4px", overflow: "hidden" }}>
            <span style={{ font: "600 12px var(--mono)", color: "#0F172A", whiteSpace: "nowrap", maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis" }}>{cote}</span>
            {caption && <span style={{ fontSize: 10, color: "#475569", whiteSpace: "nowrap", maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis" }}>{caption}</span>}
          </div>
          <div style={{ position: "absolute", left: "50%", bottom: 12, width: 34, height: 11, marginLeft: -17, borderRadius: 999, background: "radial-gradient(ellipse at 50% 30%, #2A1C0E, #5C3F1F)", boxShadow: "inset 0 2px 3px rgba(0,0,0,.6)" }} />
        </div>
        <div style={{ position: "absolute", left: 0, right: 0, bottom: -4, height: 14, borderRadius: "50%", background: "radial-gradient(closest-side, rgba(15,23,42,.25), transparent)" }} />
      </div>
    </div>
  );
}

/** A folder with a few sheets and its cote on a label: the picture of a folder record. */
export function FolderArt({ color, cote }: { color: string; cote: string }) {
  return (
    <div aria-hidden="true" style={{ position: "relative", width: 120, height: 96, flex: "none" }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: 44, height: 16, borderRadius: "6px 10px 0 0", background: color, filter: "brightness(.85)" }} />
      <div style={{ position: "absolute", left: 10, top: 8, width: 96, height: 74, background: "#fff", borderRadius: 3, boxShadow: "0 1px 3px rgba(0,0,0,.2)", transform: "rotate(-4deg)" }} />
      <div style={{ position: "absolute", left: 16, top: 6, width: 96, height: 74, background: "#F8FAFC", borderRadius: 3, boxShadow: "0 1px 3px rgba(0,0,0,.2)", padding: 12, display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={{ height: 4, width: "70%", background: "#CBD5E1", borderRadius: 2 }} /><span style={{ height: 4, background: "#E2E8F0", borderRadius: 2 }} /><span style={{ height: 4, width: "80%", background: "#E2E8F0", borderRadius: 2 }} />
      </div>
      <div style={{ position: "absolute", left: 0, top: 14, width: 120, height: 82, borderRadius: "4px 8px 8px 8px", background: color, boxShadow: "0 14px 20px -12px rgba(15,23,42,.6), inset 0 0 0 1px rgba(0,0,0,.08)" }} />
      <div style={{ position: "absolute", left: 12, top: 50, width: 78, height: 28, background: "#FFFDF6", borderRadius: 2, display: "flex", alignItems: "center", justifyContent: "center", font: "600 11px var(--mono)", color: "#0F172A", overflow: "hidden", padding: "0 4px", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{cote}</div>
    </div>
  );
}
