import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { signupApi, loginApi, getMeApi } from '../services/authService';
import { getMyRestaurantApi } from '../services/restaurantService';
import {
  isDesktopApp,
  networkMonitor,
  getOfflineBootstrapState,
  saveDesktopAuthSession,
  getDesktopAuthSession,
  clearDesktopAuthCache,
} from '../../../offline';
import { isRestaurantPath } from '../../../shared/utils/appPaths';

const AuthContext = createContext(null);

const isJwtExpired = (token) => {
  if (!token || typeof token !== 'string') return true;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const payload = JSON.parse(atob(parts[1]));
    if (!payload.exp) return false;
    return Date.now() >= (payload.exp - 10) * 1000;
  } catch {
    return false;
  }
};

export const AuthProvider = ({ children }) => {
  const { pathname } = useLocation();
  const onRestaurantRoute = isRestaurantPath(pathname);
  const [user, setUser] = useState(null);
  const [restaurant, setRestaurant] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchSession = useCallback(async () => {
    // Non-restaurant routes (Public website, Customer QR, Admin panel) never verify restaurant session
    if (!onRestaurantRoute) {
      setUser(null);
      setRestaurant(null);
      setLoading(false);
      return;
    }

    // STRICT TOKEN ISOLATION: Restaurant Panel only uses restaurantAccessToken
    let token =
      localStorage.getItem('restaurantAccessToken') ||
      localStorage.getItem('craviti_token');

    let hydratedDesktopSession = false;
    if (isDesktopApp()) {
      console.info(
        '[SESSION_TRACE] AuthContext startup: hydrating from SQLite',
        JSON.stringify({ pathname, hasLocalStorageToken: Boolean(token) })
      );
      console.info('[DesktopDebug] App Startup: Desktop AuthContext hydrating from SQLite');
      try {
        const [savedSession, cached] = await Promise.all([
          getDesktopAuthSession(),
          getOfflineBootstrapState(),
        ]);

        const restoredToken = token || savedSession?.token || '';
        const restoredRefresh =
          localStorage.getItem('restaurantRefreshToken') || savedSession?.refreshToken || '';
        const restoredUser = savedSession?.user || cached?.user || null;
        const restoredRestaurant =
          savedSession?.restaurant || cached?.restaurantProfile || null;

        console.info(
          '[SESSION_TRACE] AuthContext received session from SQLite',
          JSON.stringify({
            hasSavedSession: Boolean(savedSession),
            hasUser: Boolean(restoredUser),
            hasRestaurant: Boolean(restoredRestaurant),
            restoredTokenLen: restoredToken ? String(restoredToken).length : 0,
            expiresAt: savedSession?.expiresAt || null,
          })
        );

        if (restoredUser && restoredToken) {
          const tokenExpired = isJwtExpired(restoredToken);
          if (tokenExpired) {
            const isOnline = await networkMonitor.verifyConnectivity();
            if (isOnline) {
              console.warn('[SESSION_TRACE] SQLite token expired while online -> clearing session cleanly');
              localStorage.removeItem('restaurantAccessToken');
              localStorage.removeItem('restaurantRefreshToken');
              localStorage.removeItem('craviti_token');
              localStorage.removeItem('craviti_user');
              await clearDesktopAuthCache();
              setUser(null);
              setRestaurant(null);
              setLoading(false);
              return;
            }
          }

          if (!token) {
            localStorage.setItem('restaurantAccessToken', restoredToken);
            localStorage.setItem('craviti_token', restoredToken);
            if (restoredRefresh) {
              localStorage.setItem('restaurantRefreshToken', restoredRefresh);
            }
            token = restoredToken;
          }
          console.info('[DesktopDebug] Session Loaded', {
            userId: restoredUser._id || restoredUser.id,
            hasToken: true,
            hasRestaurant: Boolean(restoredRestaurant?._id || restoredUser.restaurantId),
          });
          console.info('[DesktopDebug] Restore Triggered');
          setUser(restoredUser);
          setRestaurant(restoredRestaurant);
          hydratedDesktopSession = true;
          // Fast desktop startup: render dashboard immediately without blocking on network
          setLoading(false);
        } else if (restoredUser && (restoredRestaurant || restoredUser.restaurantId)) {
          const isOnline = await networkMonitor.verifyConnectivity();
          if (!isOnline) {
            console.info('[DesktopDebug] Session Loaded (offline fallback user without token)');
            console.info('[DesktopDebug] Restore Triggered');
            setUser(restoredUser);
            setRestaurant(restoredRestaurant);
            hydratedDesktopSession = true;
            setLoading(false);
          } else {
            console.info('[SESSION_TRACE] AuthContext startup: auth_user exists without token while online', {
              userEmail: restoredUser?.email || null,
            });
            console.info('[DesktopDebug] Session Missing (token missing while online — login required once)');
          }
        } else {
          console.info('[SESSION_TRACE] AuthContext startup: no session in SQLite');
          console.info('[DesktopDebug] Session Missing (SQLite empty)');
        }
      } catch (err) {
        console.warn('[DesktopDebug] SQLite session read failed:', err?.message);
      }

      if (hydratedDesktopSession) {
        const isOnline = await networkMonitor.verifyConnectivity();
        if (!isOnline) {
          console.info('[DesktopDebug] Offline Detected — skipping background /auth/me');
          setLoading(false);
          return;
        }
      }
    }

    if (!token) {
      if (!hydratedDesktopSession) {
        setUser(null);
        setRestaurant(null);
      }
      setLoading(false);
      return;
    }

    try {
      if (isDesktopApp()) {
        console.info('[DesktopDebug] Backend Request: GET /auth/me');
      }
      const res = await getMeApi();
      if (res.success && res.data) {
        setUser(res.data.user);
        setRestaurant(res.data.restaurant);
        if (isDesktopApp()) {
          saveDesktopAuthSession({
            user: res.data.user,
            restaurant: res.data.restaurant || null,
            token,
            refreshToken: localStorage.getItem('restaurantRefreshToken') || '',
          });
        }
      }
    } catch (err) {
      console.warn('Session verification failed:', err.message);
      // ONLY clear storage if server explicitly rejected authentication (401)
      // Network errors, cold-start delays, or 500s must never wipe user session
      if (err.response?.status === 401) {
        console.warn('[SESSION_TRACE] 401 in AuthContext fetchSession (/auth/me) -> clearing session', {
          message: err.response?.data?.message || err.message,
        });
        localStorage.removeItem('restaurantAccessToken');
        localStorage.removeItem('restaurantRefreshToken');
        localStorage.removeItem('craviti_token');
        if (isDesktopApp()) {
          await clearDesktopAuthCache();
        }
        setUser(null);
        setRestaurant(null);
      } else if (isDesktopApp() && hydratedDesktopSession && !err.response) {
        networkMonitor.setOnline(false);
      }
    } finally {
      if (!hydratedDesktopSession) {
        setLoading(false);
      }
    }
  }, [onRestaurantRoute]);

  useEffect(() => {
    fetchSession();
  }, [fetchSession]);

  const signup = async (userData) => {
    const res = await signupApi(userData);
    if (res.success && res.data) {
      const token = res.data.token || res.data.accessToken;
      const refreshToken = res.data.refreshToken || token;
      localStorage.setItem('restaurantAccessToken', token);
      localStorage.setItem('restaurantRefreshToken', refreshToken);
      localStorage.setItem('craviti_token', token);
      if (isDesktopApp()) {
        await saveDesktopAuthSession({
          user: res.data.user,
          restaurant: null,
          token,
          refreshToken,
        });
      }
      setUser(res.data.user);
      setRestaurant(null);
      return res.data;
    }
    throw new Error(res.message || 'Signup failed');
  };

  const login = async (credentials) => {
    const res = await loginApi(credentials);
    if (res.success && res.data) {
      const token = res.data.token || res.data.accessToken;
      const refreshToken = res.data.refreshToken || token;
      console.info(
        '[SESSION_TRACE] LOGIN SUCCESS',
        JSON.stringify({
          isDesktop: isDesktopApp(),
          userEmail: res.data.user?.email || null,
          hasRestaurant: Boolean(res.data.restaurant),
          tokenLength: token ? String(token).length : 0,
        })
      );
      localStorage.setItem('restaurantAccessToken', token);
      localStorage.setItem('restaurantRefreshToken', refreshToken);
      localStorage.setItem('craviti_token', token);
      if (isDesktopApp()) {
        console.info('[SESSION_TRACE] saveDesktopAuthSession CALLED');
        await saveDesktopAuthSession({
          user: res.data.user,
          restaurant: res.data.restaurant || null,
          token,
          refreshToken,
        });
      }
      setUser(res.data.user);
      setRestaurant(res.data.restaurant || null);
      return res.data;
    }
    throw new Error(res.message || 'Login failed');
  };

  const logout = () => {
    console.warn('[SESSION_TRACE] Logout called in AuthContext', new Error().stack);
    localStorage.removeItem('restaurantAccessToken');
    localStorage.removeItem('restaurantRefreshToken');
    localStorage.removeItem('craviti_token');
    localStorage.removeItem('craviti_user');
    if (isDesktopApp()) {
      clearDesktopAuthCache();
    }
    setUser(null);
    setRestaurant(null);
  };

  const refreshRestaurant = async () => {
    try {
      const res = await getMyRestaurantApi();
      if (res.success && res.data) {
        setRestaurant(res.data);
      }
    } catch (error) {
      console.error('Failed to refresh restaurant:', error.message);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        restaurant,
        subscription: restaurant?.subscription || null,
        loading,
        isAuthenticated: !!user,
        hasRestaurant: !!(user?.restaurantId || restaurant?._id),
        signup,
        login,
        logout,
        setRestaurant,
        refreshRestaurant,
        refreshUser: fetchSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
