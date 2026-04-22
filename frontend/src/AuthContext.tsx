import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { authStore } from './authStore';
import { api } from './api';
import { registerForPush } from './push';

export type User = {
  id: string;
  phone: string;
  name?: string | null;
  car_model?: string | null;
  car_plate?: string | null;
  profile_completed: boolean;
};

type AuthCtx = {
  user: User | null;
  loading: boolean;
  setAuth: (token: string, user: User) => Promise<void>;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
  setUser: (u: User) => void;
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const token = await authStore.getToken();
      if (!token) { setUser(null); return; }
      const me = await api.me();
      setUser(me);
      registerForPush().catch(() => {});
    } catch (e) {
      await authStore.clear();
      setUser(null);
    }
  }, []);

  useEffect(() => {
    (async () => {
      await refresh();
      setLoading(false);
    })();
  }, [refresh]);

  const setAuth = useCallback(async (token: string, u: User) => {
    await authStore.saveToken(token);
    setUser(u);
    registerForPush().catch(() => {});
  }, []);

  const logout = useCallback(async () => {
    await authStore.clear();
    setUser(null);
  }, []);

  return (
    <Ctx.Provider value={{ user, loading, setAuth, refresh, logout, setUser }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be inside AuthProvider');
  return v;
}
