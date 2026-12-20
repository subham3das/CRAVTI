import { getMyRestaurantApi } from '../apps/restaurant/services/restaurantService';
import { fetchSettingsApi } from '../apps/restaurant/services/settingsService';
import { fetchCategoriesApi } from '../apps/restaurant/services/categoryService';
import { fetchMenuItemsApi } from '../apps/restaurant/services/menuService';
import { fetchTablesApi } from '../apps/restaurant/services/tableService';
import { fetchLiveOrdersApi, fetchHistoricalOrdersApi } from '../shared/services/orderService';
import { setOfflineImageCache, getImageUrl } from '../shared/utils/image';

const BOOTSTRAP_VERSION = '1.0.0';

function getBootstrapBridge() {
  if (typeof window === 'undefined') return null;
  return window.cravitiDesktop?.isElectron ? window.cravitiDesktop.bootstrap || null : null;
}

export function isDesktopApp() {
  return Boolean(typeof window !== 'undefined' && window.cravitiDesktop?.isElectron === true);
}

/**
 * Deterministic lightweight FNV-1a checksum across core restaurant datasets
 * so incremental background checks skip unnecessary SQLite writes.
 */
export function computeDatasetChecksum(dataset = {}) {
  const input = JSON.stringify({
    r: dataset.restaurantProfile?._id || '',
    ru: dataset.restaurantProfile?.updatedAt || '',
    s: dataset.settings?.updatedAt || '',
    c: (dataset.categories || []).map((x) => `${x._id}:${x.updatedAt || x.categoryName}`),
    m: (dataset.items || []).map(
      (x) => `${x._id}:${x.updatedAt || ''}:${x.price}:${x.sellingPrice}:${x.availability}`
    ),
    t: (dataset.tables || []).map((x) => `${x._id}:${x.updatedAt || ''}:${x.tableNumber}:${x.status}`),
  });

  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `v1-${hash.toString(16).padStart(8, '0')}`;
}

export async function getOfflineBootstrapState() {
  const bridge = getBootstrapBridge();
  if (!bridge) {
    return {
      isDesktop: false,
      setupState: { completed: false, status: 'not_supported' },
      user: null,
      restaurantProfile: null,
      settings: null,
      operationalOrders: [],
      imageMap: {},
      imageBaseUrl: '',
    };
  }

  const state = await bridge.getState();
  setOfflineImageCache(state?.imageBaseUrl || '', state?.imageMap || {});
  return {
    isDesktop: true,
    ...state,
  };
}

export async function saveDesktopAuthSession({
  user = null,
  restaurant = null,
  token = '',
  refreshToken = '',
  sessionMeta = {},
} = {}) {
  const authBridge =
    typeof window !== 'undefined' && window.cravitiDesktop?.isElectron
      ? window.cravitiDesktop.auth || null
      : null;
  if (!authBridge?.saveSession) {
    console.warn('[SESSION_TRACE] Saving session skipped: window.cravitiDesktop.auth.saveSession unavailable');
    return null;
  }
  try {
    console.info(
      '[SESSION_TRACE] saveDesktopAuthSession CALLED',
      JSON.stringify({
        hasUser: Boolean(user),
        hasRestaurant: Boolean(restaurant),
        tokenLen: token ? String(token).length : 0,
      })
    );
    const res = await authBridge.saveSession({ user, restaurant, token, refreshToken, sessionMeta });
    console.info('[SESSION_TRACE] RETURN SUCCESS', JSON.stringify(res || {}));
    if (!res?.saved || !res?.found || !res?.tokenLength) {
      throw new Error(`Desktop auth persistence verification failed: ${JSON.stringify(res)}`);
    }
    return res;
  } catch (err) {
    console.error('[SESSION_TRACE] saveDesktopAuthSession FAILED:', err?.message, err?.stack);
    throw err;
  }
}

export async function getDesktopAuthSession() {
  const authBridge =
    typeof window !== 'undefined' && window.cravitiDesktop?.isElectron
      ? window.cravitiDesktop.auth || null
      : null;
  if (!authBridge?.getSession) {
    console.warn('[SESSION_TRACE] Loading session skipped: window.cravitiDesktop.auth.getSession unavailable');
    return null;
  }
  try {
    const res = await authBridge.getSession();
    console.info(
      '[SESSION_TRACE] Loading session IPC response',
      JSON.stringify({
        found: Boolean(res),
        hasUser: Boolean(res?.user),
        hasRestaurant: Boolean(res?.restaurant),
        tokenLen: res?.token ? String(res.token).length : 0,
        expiresAt: res?.expiresAt || null,
      })
    );
    return res;
  } catch (err) {
    console.error('[SESSION_TRACE] Loading session IPC FAILED:', err?.message, err?.stack);
    return null;
  }
}

export async function clearDesktopAuthCache() {
  const bridge = getBootstrapBridge();
  const authBridge =
    typeof window !== 'undefined' && window.cravitiDesktop?.isElectron
      ? window.cravitiDesktop.auth || null
      : null;
  console.warn('[SESSION_TRACE] Clearing session (clearDesktopAuthCache CALLED)', new Error().stack);
  try {
    if (authBridge?.clearSession) {
      await authBridge.clearSession();
    } else if (bridge?.clearAuth) {
      await bridge.clearAuth();
    }
  } catch (err) {
    console.error('[SESSION_TRACE] Clearing session IPC FAILED:', err?.message);
  }
}

function extractImageUrls(restaurantProfile, menuItems = []) {
  const urls = [];
  const logoUrl = getImageUrl(restaurantProfile?.logo);
  if (logoUrl && /^https?:\/\//i.test(logoUrl)) urls.push(logoUrl);

  for (const item of menuItems) {
    const imgUrl = getImageUrl(item?.image);
    if (imgUrl && /^https?:\/\//i.test(imgUrl)) urls.push(imgUrl);
  }
  return urls;
}

/**
 * Full Desktop Offline Bootstrap Setup.
 * Downloads Restaurant, Menu, Images, Tables, Settings & Operational state atomically into SQLite.
 */
export async function runOfflineBootstrap({
  user = null,
  restaurant = null,
  onStep = () => {},
  force = true,
} = {}) {
  const bridge = getBootstrapBridge();
  if (!bridge) {
    return { skipped: true, reason: 'not_desktop' };
  }

  try {
    console.info('[OfflineBootstrap] START');

    // Step 1: Restaurant profile, user permissions & settings
    console.info('[OfflineBootstrap] DOWNLOAD_RESTAURANT');
    onStep('restaurant', 'in_progress');
    const [restRes, setRes] = await Promise.all([
      getMyRestaurantApi(),
      fetchSettingsApi(),
    ]);
    const restaurantProfile = restRes?.data || restRes?.restaurant || restaurant;
    const settings = setRes?.data?.settings || setRes?.settings || setRes?.data || null;
    if (!restaurantProfile?._id) {
      throw new Error('Restaurant profile unavailable');
    }
    onStep('restaurant', 'done');

    // Step 2: Menu & categories
    console.info('[OfflineBootstrap] DOWNLOAD_MENU');
    onStep('menu', 'in_progress');
    const [catRes, menuRes] = await Promise.all([
      fetchCategoriesApi(),
      fetchMenuItemsApi({ limit: 1000 }),
    ]);
    const categories = Array.isArray(catRes?.data) ? catRes.data : [];
    const items = Array.isArray(menuRes?.data?.items) ? menuRes.data.items : [];
    onStep('menu', 'done');

    // Check dataset checksum to avoid redundant SQLite rewrites during background refresh
    const checksum = computeDatasetChecksum({
      restaurantProfile,
      settings,
      categories,
      items,
      tables: [],
    });

    // Step 3: Images cache (menu items + restaurant logo) — non-fatal if an image host fails
    console.info('[OfflineBootstrap] DOWNLOAD_IMAGES');
    onStep('images', 'in_progress');
    let imgResult = { total: 0, downloaded: 0, skipped: 0, failed: 0, imageMap: {}, imageBaseUrl: '' };
    try {
      const imageUrls = extractImageUrls(restaurantProfile, items);
      imgResult = (await bridge.cacheImages(imageUrls)) || imgResult;
      setOfflineImageCache(imgResult?.imageBaseUrl || '', imgResult?.imageMap || {});
    } catch (imgErr) {
      console.warn('[OfflineBootstrap] Non-fatal image cache warning:', imgErr?.message, imgErr?.stack);
    }
    onStep('images', 'done');

    // Step 4: Tables + operational live & recent completed orders snapshot
    console.info('[OfflineBootstrap] DOWNLOAD_TABLES');
    onStep('tables', 'in_progress');
    const [tablesRes, ordersRes, histRes] = await Promise.all([
      fetchTablesApi({ limit: 200 }),
      fetchLiveOrdersApi().catch(() => ({ success: false, orders: [] })),
      fetchHistoricalOrdersApi({ status: 'completed', limit: 300 }).catch(() => ({
        success: false,
        data: { orders: [] },
      })),
    ]);
    const tables = Array.isArray(tablesRes?.tables) ? tablesRes.tables : [];
    const liveOrdersList = Array.isArray(ordersRes?.orders) ? ordersRes.orders : [];
    const histOrdersList = Array.isArray(histRes?.data?.orders) ? histRes.data.orders : [];
    const mergedById = new Map();
    for (const o of [...histOrdersList, ...liveOrdersList]) {
      const id = String(o?._id || o?.id || '');
      if (id) mergedById.set(id, o);
    }
    const operationalOrders = Array.from(mergedById.values());
    onStep('tables', 'done');

    // Step 5: Save versioned bundle atomically into SQLite
    console.info('[OfflineBootstrap] SAVE_SQLITE');
    onStep('settings', 'in_progress');
    const fullChecksum = computeDatasetChecksum({
      restaurantProfile,
      settings,
      categories,
      items,
      tables,
    });

    const currentState = !force ? await bridge.getState() : null;
    if (!force && currentState?.setupState?.checksum === fullChecksum) {
      onStep('settings', 'done');
      return {
        unchanged: true,
        setupState: currentState.setupState,
        checksum: fullChecksum,
        imageStats: imgResult,
      };
    }

    const userSnapshot = user
      ? {
          _id: user._id || user.id || null,
          name: user.name || '',
          email: user.email || '',
          role: user.role || 'owner',
          permissions: Array.isArray(user.permissions) ? user.permissions : [],
          restaurantId: user.restaurantId || restaurantProfile._id,
        }
      : null;

    console.info('[OfflineBootstrap] SAVE_SETTINGS');
    const saved = await bridge.saveBundle({
      restaurantId: restaurantProfile._id,
      user: userSnapshot,
      restaurantProfile,
      settings,
      categories,
      items,
      tables,
      operationalOrders,
      version: BOOTSTRAP_VERSION,
      checksum: fullChecksum || checksum,
    });

    if (!saved?.setupState?.completed) {
      throw new Error('SQLite setupState.completed was not persisted as true');
    }
    console.info('[OfflineBootstrap] MARK_COMPLETED', saved.setupState);
    onStep('settings', 'done');

    return {
      unchanged: false,
      setupState: saved?.setupState,
      checksum: fullChecksum,
      imageStats: imgResult,
    };
  } catch (err) {
    console.error('[OfflineBootstrap] EXCEPTION:', err?.message, err?.stack);
    throw new Error(
      err?.response?.data?.message ||
        err?.message ||
        'Offline setup failed. Please retry when internet is available.'
    );
  }
}

export async function runBackgroundDeltaRefresh({ user = null, restaurant = null, force = false } = {}) {
  if (!isDesktopApp()) return null;
  try {
    const state = await getOfflineBootstrapState();
    if (!state?.setupState?.completed) return null;
    return await runOfflineBootstrap({
      user: user || state.user || null,
      restaurant: restaurant || state.restaurantProfile || null,
      force,
    });
  } catch {
    return null;
  }
}
