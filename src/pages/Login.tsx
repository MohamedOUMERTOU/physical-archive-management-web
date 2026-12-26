import { FormEvent, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { post } from "../api";
import { useAuth } from "../auth";
import { ErrorBox, Field } from "../components/ui";

/** Login, or first-time creation of a cabinet (tenant) and its admin. */
export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "setup">("login");
  const [f, setF] = useState({ tenantSlug: localStorage.getItem("archives.slug") ?? "", email: "", password: "", name: "", adminName: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/" replace />;

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      if (mode === "setup") {
        await post("/setup", { name: f.name, slug: f.tenantSlug, adminEmail: f.email, adminName: f.adminName, adminPassword: f.password });
      }
      await login(f.tenantSlug.trim(), f.email.trim(), f.password);
      localStorage.setItem("archives.slug", f.tenantSlug.trim());
      navigate("/");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <form className="card" onSubmit={submit}>
        <div className="brand" style={{ fontSize: 24, color: "var(--ink)", marginBottom: 8 }}><span className="brand-logo" aria-hidden="true" />Archives</div>
        <p className="muted s13" style={{ margin: "0 0 18px" }}>Gestion des archives physiques</p>
        <div className="tabs" role="tablist">
          <button type="button" role="tab" aria-selected={mode === "login"} onClick={() => setMode("login")}>Se connecter</button>
          <button type="button" role="tab" aria-selected={mode === "setup"} onClick={() => setMode("setup")}>Créer un cabinet</button>
        </div>
        <div className="stack" style={{ gap: 14 }}>
          {mode === "setup" && (
            <>
              <Field label="Nom du cabinet"><input className="input" required value={f.name} onChange={set("name")} placeholder="Cabinet Idrissi" /></Field>
              <Field label="Votre nom"><input className="input" required value={f.adminName} onChange={set("adminName")} placeholder="Y. Idrissi" /></Field>
            </>
          )}
          <Field label="Identifiant du cabinet">
            <input className="input" required value={f.tenantSlug} onChange={set("tenantSlug")} placeholder="cabinet-demo"
              pattern="[a-z0-9\-]+" title="minuscules, chiffres et tirets" autoComplete="organization" />
          </Field>
          <Field label="E-mail"><input className="input" type="email" required value={f.email} onChange={set("email")} autoComplete="email" /></Field>
          <Field label="Mot de passe">
            <input className="input" type="password" required minLength={mode === "setup" ? 10 : 1} value={f.password} onChange={set("password")}
              autoComplete={mode === "setup" ? "new-password" : "current-password"} />
          </Field>
          <ErrorBox error={error} />
          <button className="btn primary" disabled={busy}>{busy ? "…" : mode === "login" ? "Se connecter" : "Créer et se connecter"}</button>
        </div>
      </form>
    </div>
  );
}
