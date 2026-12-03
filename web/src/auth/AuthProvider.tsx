import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { ApiError, api } from "../api/client";
import type { UpdateProfileInput, UserProfile, UserRole } from "../api/types";

const SESSION_KEY = "smritic-care.web-session.v1";

interface Session {
  token: string;
  user: UserProfile;
}

interface AuthContextValue {
  user: UserProfile | null;
  token: string | null;
  ready: boolean;
  sessionError: string | null;
  login: (input: { email: string; password: string; role: UserRole }) => Promise<void>;
  register: (input: { fullName: string; email: string; password: string; role: UserRole; age?: number; language?: string }) => Promise<void>;
  updateProfile: (input: UpdateProfileInput) => Promise<UserProfile>;
  setProfileImageUrl: (profileImageUrl: string | null) => void;
  refreshProfile: () => Promise<UserProfile>;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredSession(): Session | null {
  try {
    const value = sessionStorage.getItem(SESSION_KEY);
    if (!value) return null;
    const parsed = JSON.parse(value) as Partial<Session>;
    return typeof parsed.token === "string" && parsed.user?.id ? parsed as Session : null;
  } catch {
    return null;
  }
}

function writeStoredSession(session: Session | null): void {
  try {
    if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // The in-memory session still works for this tab if storage is unavailable.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(readStoredSession);
  const [ready, setReady] = useState(!session);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const saveSession = useCallback((next: Session | null) => {
    writeStoredSession(next);
    setSession(next);
    setSessionError(null);
  }, []);

  const signOut = useCallback(() => saveSession(null), [saveSession]);

  const refreshProfile = useCallback(async () => {
    if (!session?.token) throw new Error("Please sign in again.");
    const result = await api.me(session.token);
    const next = { token: session.token, user: result.user };
    saveSession(next);
    return result.user;
  }, [saveSession, session]);

  const setProfileImageUrl = useCallback((profileImageUrl: string | null) => {
    if (!session) return;
    saveSession({ token: session.token, user: { ...session.user, profileImageUrl } });
  }, [saveSession, session]);

  useEffect(() => {
    if (!session?.token) {
      setReady(true);
      return;
    }

    let active = true;
    api.me(session.token)
      .then((result) => {
        if (active) saveSession({ token: session.token, user: result.user });
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof ApiError && error.status === 401) {
          saveSession(null);
        } else {
          setSessionError(error instanceof Error ? error.message : "Unable to refresh the session.");
        }
      })
      .finally(() => {
        if (active) setReady(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (input: { email: string; password: string; role: UserRole }) => {
    const result = await api.login(input);
    saveSession({ token: result.token, user: result.user });
    setReady(true);
  }, [saveSession]);

  const register = useCallback(async (input: { fullName: string; email: string; password: string; role: UserRole; age?: number; language?: string }) => {
    const result = await api.signup(input);
    saveSession({ token: result.token, user: result.user });
    setReady(true);
  }, [saveSession]);

  const updateProfile = useCallback(async (input: UpdateProfileInput) => {
    if (!session?.token) throw new Error("Please sign in again.");
    const result = await api.updateMe(session.token, input);
    saveSession({ token: session.token, user: result.user });
    return result.user;
  }, [saveSession, session]);

  const value = useMemo<AuthContextValue>(() => ({
    user: session?.user ?? null,
    token: session?.token ?? null,
    ready,
    sessionError,
    login,
    register,
    updateProfile,
    setProfileImageUrl,
    refreshProfile,
    signOut,
  }), [session, ready, sessionError, login, register, updateProfile, setProfileImageUrl, refreshProfile, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider.");
  return context;
}
