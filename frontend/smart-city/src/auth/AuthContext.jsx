// src/auth/AuthContext.jsx
import React, { createContext, useContext, useEffect, useState } from "react";
import axios from "axios";
import { API_BASE } from "../config";

/**
 * AuthContext responsibilities:
 * - keep `user` and `token` in React state for immediate re-renders
 * - persist display identity for page reloads while the HttpOnly cookie is verified
 */

const AUTH_KEY = "user"; // keep same key you already used for compatibility
const clearLegacyTokens = () => {
  try {
    for (const key of ["token", "accessToken", "authToken"]) localStorage.removeItem(key);
  } catch (error) {
    console.warn("Unable to clear legacy authentication tokens:", error.message);
  }
};

const api = axios.create({
  baseURL: `${API_BASE}/city-api`,
  withCredentials: true, // if your server uses cookies
});

const AuthContext = createContext({
  user: null,
  token: null,
  loading: true,
  login: async () => {},
  logout: () => {},
  refresh: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  // The HttpOnly session cookie, not cached browser state, is authoritative.
  useEffect(() => {
    let active = true;
    clearLegacyTokens();
    api.get("/citizen/auth/me")
      .then(({ data }) => {
        if (!active) return;
        setUser(data.user);
        setToken(null);
        try {
          localStorage.setItem(AUTH_KEY, JSON.stringify({ user: data.user }));
        } catch (error) {
          console.warn("Unable to persist session identity:", error.message);
        }
        window.dispatchEvent(new Event("authChanged"));
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setToken(null);
        localStorage.removeItem(AUTH_KEY);
        window.dispatchEvent(new Event("authChanged"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // convenience: persist minimal data
  const persist = (u) => {
    try {
      localStorage.setItem(AUTH_KEY, JSON.stringify({ user: u }));
    } catch (e) {
      console.warn("Failed to persist auth:", e);
    }
  };

  const login = (u) => {
    clearLegacyTokens();
    setUser(u);
    setToken(null);
    persist(u);
  };

  const logout = () => {
    clearLegacyTokens();
    setUser(null);
    setToken(null);
    localStorage.removeItem(AUTH_KEY);
    api.post("/citizen/logout").catch((err) => {
      console.error("Logout request failed:", err.message);
    });
  };

  // optional: refresh user from server using token (background)
  const refresh = async () => {
    try {
      const res = await api.get("/citizen/auth/me");
      const u = res.data.user;
      setUser(u);
      persist(u);
      return u;
    } catch (err) {
      console.error("Session refresh failed:", err.message);
      logout();
      return null;
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, token, loading, login, logout, refresh, api }}
    >
      {children}
    </AuthContext.Provider>
  );
}
