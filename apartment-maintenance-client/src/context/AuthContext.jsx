import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import API, { setUnauthorizedHandler } from "../api/axios";
import { useToast } from "./ToastContext";

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);
export const homeFor = (user) => (user ? `/${user.role}-dashboard` : "/login");

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [unreachable, setUnreachable] = useState(false);
  // Which optional parts of the portal the server has switched on.
  const [features, setFeatures] = useState({});
  // Signing out on purpose forgets the page; only an expired session returns to it.
  const [signedOut, setSignedOut] = useState(false);
  const toast = useToast();

  useEffect(() => {
    // Earlier versions kept the token in localStorage; remove it.
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    API.get("/auth/session")
      .then((res) => {
        setFeatures(res.data.features || {});
        setUser(res.data.user);
      })
      .catch((error) => {
        setUnreachable(!error.response);
        setUser(null);
      })
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser((current) => {
        if (current) toast.error("Your session has expired. Please sign in again.");
        return null;
      });
    });
  }, [toast]);

  const login = useCallback(async (email, password) => {
    const res = await API.post("/auth/login", { email, password });
    setSignedOut(false);
    if (res.data.features) setFeatures(res.data.features);
    setUser(res.data.user);
    return res.data.user;
  }, []);

  const logout = useCallback(async () => {
    await API.post("/auth/logout").catch(() => {});
    setSignedOut(true);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, ready, features, signedOut, login, logout, setUser }),
    [user, ready, features, signedOut, login, logout]
  );
  if (unreachable) {
    return (
      <div className="boot">
        <div className="empty" role="alert">
          <strong>Cannot reach the server.</strong>
          Check your connection and try again.
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>Try again</button>
        </div>
      </div>
    );
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
