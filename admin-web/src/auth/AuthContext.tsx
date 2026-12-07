import { useQueryClient } from "@tanstack/react-query";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

import { registerApiSessionHooks } from "../api/apiClient";
import { adminApi } from "../api/endpoints";
import {
  clearMemoryTokens,
  getMemoryRefreshToken,
  setMemoryTokens,
} from "../api/tokenMemory";
import type { AuthUserDto } from "../api/types";

interface AuthContextValue {
  readonly user: AuthUserDto | null;
  readonly signIn: (identifier: string, password: string) => Promise<void>;
  readonly completeForcedRotation: (
    currentPassword: string,
    newPassword: string,
  ) => Promise<void>;
  readonly signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Auth provider holding tokens strictly in JS memory with silent single-flight rotation. */
export function AuthProvider({
  children,
  initialUser = null,
}: {
  readonly children: React.ReactNode;
  readonly initialUser?: AuthUserDto | null;
}) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUserDto | null>(initialUser);

  useEffect(() => {
    registerApiSessionHooks({
      onRefreshed: (nextUser) => setUser(nextUser),
      onCleared: () => {
        queryClient.clear();
        setUser(null);
      },
      onPasswordChangeRequired: () => {
        setUser((prev) =>
          prev ? { ...prev, mustRotatePassword: true } : prev,
        );
      },
    });
  }, [queryClient]);

  const signIn = useCallback(async (identifier: string, password: string) => {
    const res = await adminApi.login(identifier, password);
    setMemoryTokens(res.accessToken, res.refreshToken);
    setUser(res.user);
  }, []);

  const completeForcedRotation = useCallback(
    async (currentPassword: string, newPassword: string) => {
      if (!user) throw new Error("No active session");
      await adminApi.changePassword(currentPassword, newPassword);
      try {
        const refreshed = await adminApi.login(user.email, newPassword);
        setMemoryTokens(refreshed.accessToken, refreshed.refreshToken);
        queryClient.clear();
        setUser({ ...refreshed.user, mustRotatePassword: false });
      } catch {
        clearMemoryTokens();
        queryClient.clear();
        setUser(null);
        throw new Error(
          "Password updated. Please sign in with your new password.",
        );
      }
    },
    [queryClient, user],
  );

  const signOut = useCallback(async () => {
    const refreshToken = getMemoryRefreshToken();
    try {
      await adminApi.logout(refreshToken);
    } catch {
      // Clear client state safely even if backend is unreachable.
    } finally {
      clearMemoryTokens();
      queryClient.clear();
      setUser(null);
    }
  }, [queryClient]);

  return (
    <AuthContext.Provider
      value={{ user, signIn, completeForcedRotation, signOut }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
