import axios from 'axios';
import toast from 'react-hot-toast';
import env from '../../config/env.js';
import { isPublicCustomerPath, isRestaurantPath, restaurantPath } from '../utils/appPaths';

export const api = axios.create({
  baseURL: env.API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
});

/**
 * Dedicated Public API instance for Customer QR Ordering
 * NEVER attaches Authorization headers, tokens, or cookies
 */
export const publicApi = axios.create({
  baseURL: env.API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: false,
});

publicApi.interceptors.request.use((config) => {
  delete config.headers.Authorization;
  config.withCredentials = false;
  return config;
});

/**
 * Safely inspect JWT expiration without throwing
 */
const isTokenExpired = (token) => {
  if (!token || typeof token !== 'string') return true;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const payload = JSON.parse(atob(parts[1]));
    if (!payload.exp) return false;
    // Check if token expiration (with 10-second buffer) is in the past
    return Date.now() >= (payload.exp - 10) * 1000;
  } catch {
    return false;
  }
};

let isClearingExpiredSession = false;

/**
 * Helper to identify public customer ordering routes
 * Never strips tokens from restaurant admin endpoints (/menu, /orders, /categories, etc.)
 */
export const isPublicCustomerRoute = (url = '', pathname = '') => {
  const cleanPath = typeof pathname === 'string' ? pathname.toLowerCase() : '';
  const cleanUrl = typeof url === 'string' ? url.toLowerCase() : '';

  if (isPublicCustomerPath(cleanPath)) return true;
  if (
    cleanUrl.startsWith('/order/') ||
    cleanUrl.startsWith('/customer/') ||
    cleanUrl.startsWith('/payment/create-order') ||
    cleanUrl.startsWith('/payment/verify') ||
    cleanUrl === '/order' ||
    cleanUrl === '/customer'
  ) {
    return true;
  }
  return false;
};

api.interceptors.request.use(
  (config) => {
    // When sending FormData, allow browser to automatically generate multipart boundary
    if (config.data instanceof FormData) {
      delete config.headers['Content-Type'];
    }

    const currentPath = typeof window !== 'undefined' ? window.location.pathname : '';
    const isPublicCustomer = isPublicCustomerRoute(config.url, currentPath);
    const reqUrl = String(config.url || '').toLowerCase();

    // Prevent offline Desktop App from hanging 30s on non-login / non-health backend calls
    if (
      typeof window !== 'undefined' &&
      window.cravitiDesktop?.isElectron === true &&
      window.__cravitiOffline?.networkMonitor?.isOffline?.() &&
      !reqUrl.includes('/health') &&
      !reqUrl.includes('/auth/login') &&
      !reqUrl.includes('/auth/signup')
    ) {
      console.info('[DesktopDebug] Offline Detected — blocked backend request:', config.url);
      const offlineErr = new Error('Desktop Offline Mode');
      offlineErr.config = config;
      offlineErr.code = 'ERR_NETWORK';
      offlineErr.isOfflineBypass = true;
      return Promise.reject(offlineErr);
    }

    // STRICT TOKEN ISOLATION:
    // Only customer ordering routes omit authentication headers and cookies
    if (isPublicCustomer) {
      delete config.headers.Authorization;
      config.withCredentials = false;
      return config;
    }

    // Restaurant requests MUST use restaurantAccessToken (or craviti_token fallback)
    const token =
      localStorage.getItem('restaurantAccessToken') ||
      localStorage.getItem('craviti_token');

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    } else {
      delete config.headers.Authorization;
    }

    // Diagnostic logging for development & troubleshooting
    if (import.meta.env?.DEV || (typeof window !== 'undefined' && window.__CRAVITI_DEBUG__)) {
      console.debug('[Restaurant API Request]', {
        url: config.url,
        method: config.method,
        hasToken: !!token,
        authAttached: !!config.headers.Authorization,
        storageKey: token ? 'restaurantAccessToken' : 'none',
      });
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Global Axios Error Handling (Standard 13)
api.interceptors.response.use(
  (response) => {
    if (typeof window !== 'undefined' && window.cravitiDesktop?.isElectron === true) {
      window.__cravitiOffline?.networkMonitor?.setOnline?.(true);
    }
    return response;
  },
  async (error) => {
    if (!error.response) {
      if (typeof window !== 'undefined' && window.cravitiDesktop?.isElectron === true) {
        window.__cravitiOffline?.networkMonitor?.setOnline?.(false);
        return Promise.reject(error);
      }
      // Network failure (web)
      toast.error('Network error. Connecting to Craviti production server...');
      return Promise.reject(error);
    }

    const { status, data } = error.response;
    const serverMessage = data?.message || data?.error || '';
    const currentPath = typeof window !== 'undefined' ? window.location.pathname : '';
    const originalRequest = error.config;

    switch (status) {
      case 401: {
        const isPublic = isPublicCustomerRoute(originalRequest?.url, currentPath);
        // Never logout, warn, or redirect on public customer routes, non-restaurant apps, or auth pages
        if (
          isPublic ||
          !isRestaurantPath(currentPath) ||
          currentPath === restaurantPath('/login') ||
          currentPath === restaurantPath('/signup')
        ) {
          return Promise.reject(error);
        }

        const currentToken =
          localStorage.getItem('restaurantAccessToken') ||
          localStorage.getItem('craviti_token');

        console.warn('[SESSION_TRACE] 401 interceptor triggered', {
          url: originalRequest?.url,
          currentPath,
          hasToken: !!currentToken,
          tokenExpired: isTokenExpired(currentToken),
          isRetry: !!originalRequest?._retry,
          serverMessage,
        });
        console.warn('[Restaurant API 401 Unauthorized]', {
          url: originalRequest?.url,
          currentPath,
          hasToken: !!currentToken,
          tokenExpired: isTokenExpired(currentToken),
          isRetry: !!originalRequest?._retry,
          serverMessage,
        });

        // 2. Defensive Retry: If request hasn't been retried yet, and we have a valid, unexpired token,
        // re-attach the Authorization header and retry once instead of immediately logging out.
        if (originalRequest && !originalRequest._retry && currentToken && !isTokenExpired(currentToken)) {
          originalRequest._retry = true;
          originalRequest.headers = originalRequest.headers || {};
          originalRequest.headers.Authorization = `Bearer ${currentToken}`;
          console.info('[Restaurant API] Retrying request once with active token...', originalRequest.url);
          return api(originalRequest);
        }

        // 3. Genuine Session Expiration: Only logout if retry also failed or token is genuinely missing / expired
        if (originalRequest?._retry || !currentToken || isTokenExpired(currentToken)) {
          if (isClearingExpiredSession) {
            return Promise.reject(error);
          }
          isClearingExpiredSession = true;

          console.error('[Restaurant Auth] Genuine session expiration detected. Logging out.', {
            triggerSource: 'Axios 401 Interceptor',
            url: originalRequest?.url,
            storageKey: currentToken ? 'restaurantAccessToken (expired/rejected)' : 'none',
          });

          localStorage.removeItem('restaurantAccessToken');
          localStorage.removeItem('restaurantRefreshToken');
          localStorage.removeItem('craviti_token');
          localStorage.removeItem('craviti_user');

          // CRITICAL (Electron Desktop): clear SQLite auth cache BEFORE redirecting,
          // otherwise AuthContext re-hydrates the expired token and loops forever.
          if (typeof window !== 'undefined' && window.cravitiDesktop?.isElectron === true) {
            try {
              if (window.cravitiDesktop.auth?.clearSession) {
                await window.cravitiDesktop.auth.clearSession();
              } else if (window.cravitiDesktop.bootstrap?.clearAuth) {
                await window.cravitiDesktop.bootstrap.clearAuth();
              }
            } catch (clearErr) {
              console.warn('[Restaurant Auth] Failed to clear Electron SQLite session:', clearErr?.message);
            }
          }

          const loginUrl = restaurantPath('/login');
          toast.error('Session expired. Please log in again.');
          if (window.location.pathname !== loginUrl) {
            window.location.href = loginUrl;
          } else {
            isClearingExpiredSession = false;
          }
        }
        break;
      }

      case 403:
        // Forbidden
        if (serverMessage && isRestaurantPath(currentPath)) {
          toast.error(serverMessage || 'Access denied.');
        }
        if (
          (error.response?.data?.error === 'SUBSCRIPTION_EXPIRED' || error.response?.data?.redirectUrl === '/subscription') &&
          isRestaurantPath(currentPath) &&
          window.location.pathname !== restaurantPath('/subscription')
        ) {
          window.location.href = restaurantPath('/subscription');
        }
        break;

      case 404:
        // Not Found
        // Don't toast 404 for silent background active-session checks
        if (!error.config?.url?.includes('active-session') && serverMessage) {
          console.warn(`[API 404] Resource not found: ${error.config?.url}`);
        }
        break;

      case 422:
        // Unprocessable Entity / Validation
        toast.error(serverMessage || 'Validation failed. Please check form values.');
        break;

      case 429:
        // Rate Limited
        toast.error('Too many requests. Please slow down and try again shortly.');
        break;

      case 500:
      default:
        if (status >= 500) {
          toast.error(serverMessage || 'Internal server error. Please try again later.');
        }
        break;
    }

    return Promise.reject(error);
  }
);

export default api;
