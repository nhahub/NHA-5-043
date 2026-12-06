import { useState, useCallback, useEffect, useMemo } from "react";
import { AuthContext } from "./AuthContext.js";
import { setSessionExpiredHandler } from "../../api/client.js";
import * as authService from "../../services/authService.js";

export function AuthProvider({ children }) {
  const [logoutPending, setLogoutPending] = useState(false);
  const [user, setUser] = useState(null);
  const [restoring, setRestoring] = useState(true);
  const [restoreError, setRestoreError] = useState(false);

  const loadSession = useCallback(
    () =>
      authService
        .restoreSession()
        .then(setUser)
        .catch(() => setRestoreError(true))
        .finally(() => setRestoring(false)),
    [],
  );

  const retry = () => {
    setRestoreError(false);
    setRestoring(true);
    loadSession();
  };

  useEffect(() => {
    loadSession();
    setSessionExpiredHandler(() => setUser(null));
  }, [loadSession]);

  const login = useCallback(async (email, password) => {
    const signedInUser = await authService.login(email, password);
    setLogoutPending(false);
    setUser(signedInUser);
    return signedInUser;
  }, []);

  const logout = useCallback(() => {
    setLogoutPending(true);
    setUser(null);
    authService.logout();
  }, []);

  const updateUser = useCallback((updatedUser) => {
    setLogoutPending(false);
    setUser(updatedUser ? { ...updatedUser } : null);
  }, []);

  const clearLogoutPending = useCallback(() => setLogoutPending(false), []);

  const value = useMemo(
    () => ({
      user,
      login,
      logout,
      updateUser,
      logoutPending,
      clearLogoutPending,
    }),
    [user, login, logout, updateUser, logoutPending, clearLogoutPending]
  );

  if (restoring) {
    return <p className="p-10 text-center text-[14px] text-[#64748B]">Loading…</p>;
  }

  if (restoreError) {
    return (
      <div className="p-10 text-center text-[14px] text-[#64748B]">
        <p>We can’t reach the server right now.</p>
        <button type="button" onClick={retry} className="mt-3 font-bold text-[#2563EB] hover:underline">
          Try again
        </button>
      </div>
    );
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
