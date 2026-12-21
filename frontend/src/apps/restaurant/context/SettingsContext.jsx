import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { getSharedSocket, joinRestaurantRoom } from '../../../shared/services/socketClient.js';
import { fetchSettingsApi, updateSettingsApi } from '../services/settingsService';
import { useAuth } from './AuthContext';
import { isDesktopApp, networkMonitor, getOfflineBootstrapState } from '../../../offline';
import { isRestaurantPath } from '../../../shared/utils/appPaths';
import toast from 'react-hot-toast';
import env from '../../../config/env.js';

const SettingsContext = createContext(null);

export const SettingsProvider = ({ children }) => {
  const { pathname } = useLocation();
  const onRestaurantRoute = isRestaurantPath(pathname);
  const { restaurant } = useAuth();
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(false);

  // Load settings once when restaurant is authenticated
  const reloadSettings = useCallback(async () => {
    if (!onRestaurantRoute) return;
    if (!restaurant?._id) return;
    if (isDesktopApp()) {
      try {
        const cached = await getOfflineBootstrapState();
        if (cached?.settings) {
          setSettings(cached.settings);
        }
        if (networkMonitor.isOffline()) {
          return;
        }
      } catch {
        // continue to API fetch
      }
    }
    try {
      setLoading(true);
      const res = await fetchSettingsApi();
      if (res.success && res.settings) {
        setSettings(res.settings);
      }
    } catch (err) {
      console.warn('Failed to load restaurant settings:', err.message);
    } finally {
      setLoading(false);
    }
  }, [restaurant?._id]);

  useEffect(() => {
    reloadSettings();
  }, [reloadSettings]);

  // Real-time synchronization via Socket.IO
  useEffect(() => {
    if (!restaurant?._id) return;

    const socket = getSharedSocket();
    const leaveRoom = joinRestaurantRoom(restaurant._id);

    const onSettingsUpdated = (payload) => {
      const updated = payload?.data?.settings || payload?.settings || payload?.data || payload;
      if (updated && typeof updated === 'object') {
        setSettings((prev) => (prev ? { ...prev, ...updated } : updated));
      }
    };

    socket.on('restaurant.settings.updated', onSettingsUpdated);
    socket.on('settings-updated', onSettingsUpdated);

    return () => {
      socket.off('restaurant.settings.updated', onSettingsUpdated);
      socket.off('settings-updated', onSettingsUpdated);
      leaveRoom();
    };
  }, [restaurant?._id]);

  const updateSettings = async (data) => {
    try {
      setLoading(true);
      const res = await updateSettingsApi(data);
      if (res.success && res.settings) {
        setSettings(res.settings);
        toast.success(res.message || 'Settings saved successfully');
        return res.settings;
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to save settings';
      toast.error(msg);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  return (
    <SettingsContext.Provider
      value={{
        settings,
        loading,
        reloadSettings,
        updateSettings,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
};

export const useSettings = () => {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
};

