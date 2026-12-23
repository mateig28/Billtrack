import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import api, { clearOfflineData, SESSION_EXPIRED_EVENT, TOKEN_KEY } from '../lib/api';
import { setCurrentCurrency } from '../lib/format';
import { hasSavedTheme, useTheme } from '../lib/theme';
import type { ProfilePatch, User } from '../types';

interface AuthContextValue {
  user: User | null;
  token: string | null;
  isAdmin: boolean;
  isDemo: boolean;
  isLoading: boolean;
  /** There is a saved session, but Vireo couldn't be reached to open it. */
  isUnreachable: boolean;
  /** Try the saved session again. */
  retrySession: () => void;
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
  const [isUnreachable, setIsUnreachable] = useState(false);
  const navigate = useNavigate();
  const { setTheme } = useTheme();

  const setUser = useCallback((u: User | null) => {
    setCurrentCurrency(u?.currency);
    setUserState(u);
  }, []);

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    clearOfflineData();
    setToken(null);
    setUser(null);
  }, [setUser]);

  // Validate a saved session. A dropped connection or a server hiccup must not sign anyone out.
  const retrySession = useCallback(() => {
    const savedToken = localStorage.getItem(TOKEN_KEY);
    if (!savedToken) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setIsUnreachable(false);
    setToken(savedToken);
    api
      .get<User>('/auth/me')
      .then((res) => setUser(res.data))
      .catch((err) => {
        if (axios.isAxiosError(err) && err.response?.status === 401) clearSession();
        else setIsUnreachable(true);
      })
      .finally(() => setIsLoading(false));
  }, [setUser, clearSession]);

  useEffect(retrySession, [retrySession]);

  // Signed-in pages send people to the landing page once there is no user.
  useEffect(() => {
    window.addEventListener(SESSION_EXPIRED_EVENT, clearSession);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, clearSession);
  }, [clearSession]);

  const acceptSession = useCallback(
    ({ token: newToken, user: newUser }: AuthResponse) => {
      localStorage.setItem(TOKEN_KEY, newToken);
      clearOfflineData();
      setIsUnreachable(false);
      setToken(newToken);
      setUser(newUser);
      // A new device starts in the theme picked during setup.
      if (newUser.preferences?.theme && !hasSavedTheme()) setTheme(newUser.preferences.theme);
      navigate(newUser.onboardingCompleted ? '/' : '/onboarding', { replace: true });
    },
    [navigate, setUser, setTheme],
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
      isUnreachable,
      retrySession,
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
    [user, token, isLoading, isUnreachable, retrySession, login, signup, startDemo, logout, refreshUser, updateProfile, setUser, deleteAccount],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// Convenience hook for the auth context
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
