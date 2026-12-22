import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { TOKEN_KEY } from '../lib/api';
import { setCurrentCurrency } from '../lib/format';
import type { ProfilePatch, User } from '../types';

interface AuthContextValue {
  user: User | null;
  token: string | null;
  isAdmin: boolean;
  isDemo: boolean;
  isLoading: boolean;
  /** Name to greet the user with. */
  firstName: string;
  login: (username: string, password: string) => Promise<void>;
  signup: (username: string, password: string, adult: boolean) => Promise<void>;
  /** Start a fresh demo session as Alex. */
  startDemo: () => Promise<void>;
  /** Sign out and go to `to` (default: the landing page). */
  logout: (to?: string) => void;
  refreshUser: () => Promise<void>;
  updateProfile: (patch: ProfilePatch) => Promise<User>;
  /** Replace the user object after an endpoint returned a fresh one (e.g. onboarding). */
  setUserData: (user: User) => void;
  deleteAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

type AuthResponse = { token: string; user: User };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const navigate = useNavigate();

  const setUser = useCallback((u: User | null) => {
    setCurrentCurrency(u?.currency);
    setUserState(u);
  }, []);

  // On mount, validate a saved session
  useEffect(() => {
    const savedToken = localStorage.getItem(TOKEN_KEY);
    if (!savedToken) {
      setIsLoading(false);
      return;
    }
    setToken(savedToken);
    api
      .get<User>('/auth/me')
      .then((res) => setUser(res.data))
      .catch(() => {
        localStorage.removeItem(TOKEN_KEY);
        setToken(null);
      })
      .finally(() => setIsLoading(false));
  }, [setUser]);

  const acceptSession = useCallback(
    ({ token: newToken, user: newUser }: AuthResponse) => {
      localStorage.setItem(TOKEN_KEY, newToken);
      setToken(newToken);
      setUser(newUser);
      navigate(newUser.onboardingCompleted ? '/' : '/onboarding', { replace: true });
    },
    [navigate, setUser],
  );

  const login = useCallback(
    async (username: string, password: string) => {
      const res = await api.post<AuthResponse>('/auth/login', { username, password });
      acceptSession(res.data);
    },
    [acceptSession],
  );

  const signup = useCallback(
    async (username: string, password: string, adult: boolean) => {
      const res = await api.post<AuthResponse>('/auth/signup', { username, password, adult });
      acceptSession(res.data);
    },
    [acceptSession],
  );

  const startDemo = useCallback(async () => {
    const res = await api.post<AuthResponse>('/demo/start');
    acceptSession(res.data);
  }, [acceptSession]);

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
  }, [setUser]);

  const logout = useCallback((to = '/welcome') => {
    clearSession();
    navigate(to, { replace: true });
  }, [clearSession, navigate]);

  const refreshUser = useCallback(async () => {
    const res = await api.get<User>('/auth/me');
    setUser(res.data);
  }, [setUser]);

  const updateProfile = useCallback(
    async (patch: ProfilePatch) => {
      const res = await api.patch<User>('/auth/me', patch);
      setUser(res.data);
      return res.data;
    },
    [setUser],
  );

  const deleteAccount = useCallback(async () => {
    await api.delete('/auth/me');
    clearSession();
    navigate('/welcome', { replace: true });
  }, [clearSession, navigate]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isAdmin: user?.role === 'admin',
      isDemo: Boolean(user?.isDemo),
      isLoading,
      firstName: (user?.displayName || user?.username || '').split(' ')[0],
      login,
      signup,
      startDemo,
      logout,
      refreshUser,
      updateProfile,
      setUserData: setUser,
      deleteAccount,
    }),
    [user, token, isLoading, login, signup, startDemo, logout, refreshUser, updateProfile, setUser, deleteAccount],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// Convenience hook for the auth context
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
