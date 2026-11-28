"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  fetchSessionUser,
  getCachedSessionUser,
  isSessionStale,
  seedSessionCache,
  type SessionUser,
} from "@/lib/clientSession";

type AuthContextValue = {
  user: SessionUser | null;
  loading: boolean;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({
  children,
  initialUser,
}: {
  children: React.ReactNode;
  initialUser?: SessionUser | null;
}) {
  const cached = getCachedSessionUser();
  const seed = cached !== undefined ? cached : initialUser;
  if (cached === undefined && initialUser !== undefined) {
    seedSessionCache(initialUser);
  }

  const [user, setUser] = useState<SessionUser | null>(seed ?? null);
  const [loading, setLoading] = useState(seed === undefined);

  const refresh = useCallback(async () => {
    const next = await fetchSessionUser({ force: true });
    setUser(next);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (initialUser !== undefined) {
      seedSessionCache(initialUser);
      setUser(initialUser);
      setLoading(false);
      return;
    }

    const hit = getCachedSessionUser();
    if (hit !== undefined) {
      setLoading(false);
      if (isSessionStale()) {
        fetchSessionUser({ force: true })
          .then((next) => setUser(next))
          .catch(() => {});
      }
      return;
    }

    let active = true;
    fetchSessionUser()
      .then((next) => {
        if (active) setUser(next);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialUser]);

  const value = useMemo(
    () => ({ user, loading, refresh }),
    [user, loading, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
