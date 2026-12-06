import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api from '../api/axios';
import { disconnectPulseSocket } from '../lib/socket';

const AuthContext = createContext(null);

export function getDashboardPathByRole(role) {
  if (role === 'admin') return '/admin';
  if (role === 'organizer') return '/organizer';
  if (role === 'participant') return '/participant';
  return '/';
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const response = await api.get('/auth/me');
      setUser(response.data?.user || null);
      return response.data?.user || null;
    } catch {
      setUser(null);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const response = await api.get('/auth/me');
        if (active) {
          setUser(response.data?.user || null);
        }
      } catch {
        if (active) {
          setUser(null);
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async ({ email, password }) => {
    const response = await api.post('/auth/login', { email, password });
    const authenticatedUser = response.data?.user || null;
    setUser(authenticatedUser);
    return authenticatedUser;
  }, []);

  const register = useCallback(async ({ name, email, password, role }) => {
    const response = await api.post('/auth/register', {
      name,
      email,
      password,
      role,
    });
    const createdUser = response.data?.user || null;
    setUser(createdUser);
    return createdUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      disconnectPulseSocket();
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      login,
      register,
      logout,
      refreshUser,
    }),
    [user, isLoading, login, register, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return context;
}
