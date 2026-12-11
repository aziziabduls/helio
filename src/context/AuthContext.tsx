'use client';

import { UserProfile, fetchMe, loginUser, signupUser } from '@/lib/api';
import { getSupabaseClient } from '@/lib/supabase/client';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

interface AuthContextType {
  user: UserProfile | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, password?: string) => Promise<void>;
  signup: (name: string, email: string, password?: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  isAuthModalOpen: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const TOKEN_KEY = 'helio_auth_token';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);

  const refreshUser = useCallback(async () => {
    if (process.env.NEXT_PUBLIC_FORCE_MOCK === 'true') {
      const storedToken = typeof window !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null;
      if (!storedToken) {
        setUser(null);
        setToken(null);
        setIsLoading(false);
        return;
      }
      try {
        const profile = await fetchMe(storedToken);
        setUser(profile);
        setToken(storedToken);
      } catch {
        setUser(null);
        setToken(null);
      } finally {
        setIsLoading(false);
      }
      return;
    }

    try {
      const supabase = getSupabaseClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        setUser(null);
        setToken(null);
        setIsLoading(false);
        return;
      }

      const profile = await fetchMe(session.access_token);
      setUser(profile);
      setToken(session.access_token);
    } catch (err) {
      console.error('Session expired or invalid:', err);
      setUser(null);
      setToken(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();

    if (process.env.NEXT_PUBLIC_FORCE_MOCK === 'true') return;

    const supabase = getSupabaseClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setUser(null);
        setToken(null);
        setIsLoading(false);
      } else {
        setToken(session.access_token);
        fetchMe(session.access_token)
          .then((profile) => setUser(profile))
          .catch(() => setUser(null))
          .finally(() => setIsLoading(false));
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [refreshUser]);

  const login = async (email: string, password?: string) => {
    const result = await loginUser({ email, password });
    if (typeof window !== 'undefined' && process.env.NEXT_PUBLIC_FORCE_MOCK === 'true') {
      localStorage.setItem(TOKEN_KEY, result.token);
    }
    setToken(result.token);
    setUser(result.user);
    setIsAuthModalOpen(false);
  };

  const signup = async (name: string, email: string, password?: string) => {
    const result = await signupUser({ name, email, password });
    if (typeof window !== 'undefined' && process.env.NEXT_PUBLIC_FORCE_MOCK === 'true') {
      localStorage.setItem(TOKEN_KEY, result.token);
    }
    setToken(result.token);
    setUser(result.user);
    setIsAuthModalOpen(false);
  };

  const logout = async () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(TOKEN_KEY);
    }
    if (process.env.NEXT_PUBLIC_FORCE_MOCK !== 'true') {
      const supabase = getSupabaseClient();
      await supabase.auth.signOut();
    }
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        login,
        signup,
        logout,
        refreshUser,
        isAuthModalOpen,
        openAuthModal: () => setIsAuthModalOpen(true),
        closeAuthModal: () => setIsAuthModalOpen(false),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
