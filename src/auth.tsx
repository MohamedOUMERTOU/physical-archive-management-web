import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { get, getToken, post, setToken, setUnauthorizedHandler, User } from "./api";

type AuthState = {
  user: User | null;
  loading: boolean;
  login: (tenantSlug: string, email: string, password: string) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(!!getToken());

  const logout = useCallback(() => { setToken(null); setUser(null); }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    if (!getToken()) return;
    get<User>("/auth/me").then(setUser).catch(logout).finally(() => setLoading(false));
  }, [logout]);

  const login = async (tenantSlug: string, email: string, password: string) => {
    const r = await post<{ accessToken: string }>("/auth/login", { tenantSlug, email, password });
    setToken(r.accessToken);
    setUser(await get<User>("/auth/me"));
  };

  return <AuthContext.Provider value={{ user, loading, login, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth outside AuthProvider");
  return ctx;
}

/** Admins and archivists change data; viewers only read. Same rule as @CanWrite() in the API. */
export const canWrite = (u: User | null) => u?.role === "admin" || u?.role === "archivist";
