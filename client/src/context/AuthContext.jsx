import { createContext, useContext, useState } from 'react';
import { apiRequest, clearAuth, getStoredToken, getStoredUser, storeAuth } from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => getStoredToken());
  const [user, setUser] = useState(() => getStoredUser());

  async function login(email, password) {
    const data = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    storeAuth(data.token, data.user);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }

  async function registerDoctor(name, email, password) {
    const data = await apiRequest('/api/auth/register-doctor', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    });
    storeAuth(data.token, data.user);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }

  function logout() {
    clearAuth();
    setToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ token, user, login, registerDoctor, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
