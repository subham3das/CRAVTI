/**
 * Safe Image Utility for Craviti Frontend.
 * Uses local cached Electron image paths when offline on Desktop; keeps online/web untouched.
 */
import { safeString } from './string';

let offlineImageBaseUrl = '';
let offlineImageMap = {};

export const setOfflineImageCache = (baseUrl = '', map = {}) => {
  offlineImageBaseUrl = baseUrl ? String(baseUrl).replace(/\/+$/, '') : '';
  offlineImageMap = map && typeof map === 'object' ? { ...map } : {};
};

function resolveCachedOfflineImage(remoteUrl) {
  if (!remoteUrl || typeof window === 'undefined') return remoteUrl;
  const isDesktop = Boolean(window.cravitiDesktop?.isElectron);
  const isOffline =
    window.__CRAVITI_NETWORK_STATE__?.online === false || navigator.onLine === false;
  if (!isDesktop || !isOffline || !offlineImageBaseUrl) return remoteUrl;

  const filename = offlineImageMap[remoteUrl];
  if (!filename) return remoteUrl;
  return `${offlineImageBaseUrl}/${filename}`;
}

export const getImageUrl = (image, placeholder = '') => {
  let raw = '';
  if (!image) return placeholder;
  if (typeof image === 'string') {
    raw = image.trim();
  } else if (typeof image === 'object') {
    const candidate = image.secure_url || image.url;
    if (candidate && typeof candidate === 'string') {
      raw = candidate.trim();
    } else {
      raw = safeString(image).trim();
    }
  } else {
    raw = safeString(image).trim();
  }

  if (!raw) return placeholder;
  return resolveCachedOfflineImage(raw);
};

export default {
  getImageUrl,
  setOfflineImageCache,
};
