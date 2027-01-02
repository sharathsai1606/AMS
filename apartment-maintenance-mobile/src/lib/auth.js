import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Alert } from "react-native";
import { api, loadToken, saveToken, setExpiredHandler } from "./api";

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [features, setFeatures] = useState({});
  const [ready, setReady] = useState(false);
  const [offline, setOffline] = useState(false);

  const start = useCallback(async () => {
    setReady(false);
    setOffline(false);
    try {
      if (await loadToken()) {
        const res = await api.get("/auth/session");
        setFeatures(res.data.features || {});
        setUser(res.data.user);
        if (!res.data.user) await saveToken(null);
      }
    } catch (error) {
      // No connection is not a sign-out: keep the token and offer to retry.
      if (!error.response) setOffline(true);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    start();
  }, [start]);

  useEffect(() => {
    setExpiredHandler(() => {
      saveToken(null);
      setUser(null);
      Alert.alert("Signed out", "Your session has expired. Please sign in again.");
    });
  }, []);

  const login = useCallback(async (email, password) => {
    const res = await api.post("/auth/login", { email, password });
    await saveToken(res.data.token);
    setFeatures(res.data.features || {});
    setUser(res.data.user);
  }, []);

  const logout = useCallback(async () => {
    await api.post("/auth/logout").catch(() => {});
    await saveToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, features, ready, offline, retry: start, login, logout }),
    [user, features, ready, offline, start, login, logout]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
