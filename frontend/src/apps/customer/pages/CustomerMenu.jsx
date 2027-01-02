import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { motion, AnimatePresence, MotionConfig } from 'framer-motion';
import {
  getSharedSocket,
  joinRestaurantRoom,
  joinTableRoom,
} from '../../../shared/services/socketClient.js';
import env from '../../../config/env';
import {
  FiSearch,
  FiX,
  FiShoppingBag,
  FiAlertCircle,
  FiWifiOff,
  FiClock,
  FiStar,
  FiArrowRight,
  FiMapPin,
  FiPlus,
} from 'react-icons/fi';
import { MdQrCodeScanner, MdRestaurantMenu } from 'react-icons/md';
import {
  fetchCustomerMenuApi,
  calculateCustomerBillPreviewApi,
  placeCustomerOrderApi,
  callWaiterApi,
  requestWaterApi,
  fetchWaterOptionsApi,
} from '../../../shared/services/orderService';
import { CustomerCartProvider, useCustomerCart } from '../context/CustomerCartContext';
import { CustomerMenuCard } from '../components/CustomerMenuCard';
import { CustomerItemModal } from '../components/CustomerItemModal';
import { CustomerCartDrawer } from '../components/CustomerCartDrawer';
import { CustomerOrderSuccessModal } from '../components/CustomerOrderSuccessModal';
import { CustomerFooter } from '../components/CustomerFooter';
import { WelcomeSplash } from '../components/WelcomeSplash';
import { CustomerMenuSkeleton } from '../components/CustomerMenuSkeleton';
import { CustomerHeroHeader } from '../components/CustomerHeroHeader';
import { CustomerEmptyState } from '../components/CustomerEmptyState';
import { GeofenceGate, LocationPausedOverlay } from '../components/GeofenceGate';
import { useCustomerGeofence } from '../hooks/useCustomerGeofence';
import { useOrderExitMonitor } from '../hooks/useOrderExitMonitor';
import {
  CallWaiterModal,
  RequestWaterModal,
  NoActiveOrderModal,
  CustomerQuickActionBar,
} from '../components/TableServiceModals';
import { ImageWithFallback } from '../../../shared/components/ImageWithFallback';
import { getImageUrl } from '../../../shared/utils/image';
import {
  buildSessionScope,
  getOrCreateGuestId,
  getOrCreateDeviceId,
  getOrCreateSessionId,
  setSessionId,
  regenerateSessionId,
  setGuestId,
  saveTableSession,
  getTableSession,
  saveActiveOrderSession,
  getActiveOrderSession,
  isOrderTerminalOrExpired,
} from '../utils/guestSession';
import {
  buildInitCacheKey,
  getCustomerInitCache,
  setCustomerInitCache,
} from '../utils/customerInitCache';
import { formatCurrency } from '../../../shared/utils/formatters';
import toast from 'react-hot-toast';

const CustomerMenuContent = () => {
  const { restaurantSlug, tableNumber, tableId, qrToken } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const customerBase = pathname.toLowerCase().startsWith('/menu') ? '/menu' : '/order';

  const queryTable = searchParams.get('table') || searchParams.get('tableNumber') || searchParams.get('tableId');
  const storedSession = getTableSession();
  const fallbackStoredTable = storedSession && storedSession.restaurantSlug === restaurantSlug
    ? (storedSession.tableNumber || storedSession.tableId)
    : null;
  const activeTable = tableNumber || tableId || queryTable || fallbackStoredTable || '1';
  const activeToken = qrToken || searchParams.get('token') || searchParams.get('qrToken') || '';
  const sessionScope = useMemo(
    () => buildSessionScope(restaurantSlug, activeTable),
    [restaurantSlug, activeTable]
  );
  const sessionId = useMemo(
    () => getOrCreateSessionId(sessionScope),
    [sessionScope]
  );
  const initKey = useMemo(
    () => buildInitCacheKey(sessionScope, sessionId),
    [sessionScope, sessionId]
  );
  const initialCacheRef = useRef(undefined);
  if (initialCacheRef.current === undefined) {
    initialCacheRef.current = initKey ? getCustomerInitCache(initKey) : null;
  }
  const initialCache = initialCacheRef.current;
  const initialMenu = initialCache?.menuPayload || null;

  const {
    cart,
    addToCart,
    updateQuantity,
    removeFromCart,
    clearCart,
    getItemQuantity,
    syncCartWithLiveMenu,
    totalCount,
    subtotal,
    discount,
    grandTotal,
  } = useCustomerCart();

  const [restaurant, setRestaurant] = useState(() => initialMenu?.restaurant || null);
  const [table, setTable] = useState(() => initialMenu?.table || null);
  const [categories, setCategories] = useState(() => initialMenu?.categories || []);
  const [menuItems, setMenuItems] = useState(() => initialMenu?.menuItems || []);
  const [activeOrder, setActiveOrder] = useState(() => initialMenu?.activeOrder || null);
  const [settings, setSettings] = useState(() => initialMenu?.settings || null);
  const [isOrderLocked, setIsOrderLocked] = useState(() => Boolean(initialMenu?.isOrderLocked));
  const [waitingForPayment, setWaitingForPayment] = useState(() => Boolean(initialMenu?.waitingForPayment));
  const [dismissActivePrompt, setDismissActivePrompt] = useState(
    () =>
      Boolean(initialCache?.dismissActivePrompt) ||
      (typeof window !== 'undefined' && window.location.search.includes('add_more'))
  );
  const [loading, setLoading] = useState(() => !initialMenu);
  const [error, setError] = useState(null);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [showWelcome, setShowWelcome] = useState(() => !initialCache?.welcomeShown);
  const handleWelcomeComplete = useCallback(() => {
    setShowWelcome(false);
    if (initKey) {
      setCustomerInitCache(initKey, { welcomeShown: true });
    }
  }, [initKey]);
  const brandColor = restaurant?.brandColor || '#16A34A';

  const loadedInitKeyRef = useRef(initialMenu ? initKey : null);
  const prevInitKeyRef = useRef(initKey);

  // QR Geofencing validation (runs once per session + revalidates silently every 30s)
  const geofence = useCustomerGeofence({
    restaurantSlug,
    enabled: Boolean(restaurantSlug),
    sessionKey: initKey,
  });

  // Mark welcome screen shown once displayed after entering menu so rapid navigation never replays it
  useEffect(() => {
    if (showWelcome && geofence.hasEnteredMenu && initKey) {
      setCustomerInitCache(initKey, { welcomeShown: true });
    }
  }, [showWelcome, geofence.hasEnteredMenu, initKey]);

  // Silently monitor active unpaid QR order location for restaurant staff only
  useOrderExitMonitor(activeOrder);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState(() => initialCache?.uiState?.searchQuery || '');
  const [activeCategory, setActiveCategory] = useState(() => initialCache?.uiState?.activeCategory || 'ALL');

  // Re-hydrate or reset cleanly if restaurant/table session key changes without unmount
  useEffect(() => {
    if (prevInitKeyRef.current === initKey) return;
    prevInitKeyRef.current = initKey;

    const nextCache = initKey ? getCustomerInitCache(initKey) : null;
    const nextMenu = nextCache?.menuPayload || null;

    setRestaurant(nextMenu?.restaurant || null);
    setTable(nextMenu?.table || null);
    setCategories(nextMenu?.categories || []);
    setMenuItems(nextMenu?.menuItems || []);
    setActiveOrder(nextMenu?.activeOrder || null);
    setSettings(nextMenu?.settings || null);
    setIsOrderLocked(Boolean(nextMenu?.isOrderLocked));
    setWaitingForPayment(Boolean(nextMenu?.waitingForPayment));
    setDismissActivePrompt(
      Boolean(nextCache?.dismissActivePrompt) ||
        (typeof window !== 'undefined' && window.location.search.includes('add_more'))
    );
    setLoading(!nextMenu);
    setError(null);
    setShowWelcome(!nextCache?.welcomeShown);
    setSearchQuery(nextCache?.uiState?.searchQuery || '');
    setActiveCategory(nextCache?.uiState?.activeCategory || 'ALL');
    loadedInitKeyRef.current = nextMenu ? initKey : null;
  }, [initKey]);

  // Persist dismissed active-order prompt & filter UI state for seamless SPA back navigation
  useEffect(() => {
    if (dismissActivePrompt && initKey) {
      setCustomerInitCache(initKey, { dismissActivePrompt: true });
    }
  }, [dismissActivePrompt, initKey]);

  useEffect(() => {
    if (!initKey) return;
    if (!searchQuery && activeCategory === 'ALL' && !getCustomerInitCache(initKey)) return;
    setCustomerInitCache(initKey, {
      uiState: { searchQuery, activeCategory },
    });
  }, [initKey, searchQuery, activeCategory]);

  // Modals & Drawers
  const [selectedItem, setSelectedItem] = useState(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [placedOrder, setPlacedOrder] = useState(null);
  const [isPlacingOrder, setIsPlacingOrder] = useState(false);
  const isOrderingDisabled = isPlacingOrder || geofence.isPaused;

  // Customer Table Service states
  const [isCallWaiterOpen, setIsCallWaiterOpen] = useState(false);
  const [isRequestWaterOpen, setIsRequestWaterOpen] = useState(false);
  const [isNoActiveOrderOpen, setIsNoActiveOrderOpen] = useState(false);
  const [waterOptions, setWaterOptions] = useState([]);
  const [waiterCooldown, setWaiterCooldown] = useState(0);
  const [isCallingWaiter, setIsCallingWaiter] = useState(false);
  const [isRequestingWater, setIsRequestingWater] = useState(false);

  // Waiter Cooldown Timer (30 seconds)
  useEffect(() => {
    if (waiterCooldown <= 0) return;
    const timer = setInterval(() => {
      setWaiterCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [waiterCooldown]);

  // Fetch Water Options
  const handleOpenWaterModal = async () => {
    setIsRequestWaterOpen(true);
    try {
      const res = await fetchWaterOptionsApi(restaurantSlug);
      if (res.success && res.data) {
        setWaterOptions(res.data);
      }
    } catch (err) {
      console.warn('Failed to load water options:', err);
    }
  };

  // Live Order Button Handler (Always Visible)
  const handleLiveOrderClick = () => {
    const sessionId = getOrCreateSessionId(sessionScope);
    const liveOrder = activeOrder || getActiveOrderSession(sessionScope, sessionId);
    if (liveOrder?._id) {
      navigate(`${customerBase}/track/${liveOrder._id}`);
    } else {
      setIsNoActiveOrderOpen(true);
    }
  };

  // Add More Items Handler (when clicked on Menu page)
  const handleAddMoreClick = () => {
    const menuEl = document.querySelector('main') || document.getElementById('menu-items-section');
    if (menuEl) {
      menuEl.scrollIntoView({ behavior: 'smooth' });
    } else {
      window.scrollTo({ top: 320, behavior: 'smooth' });
    }
    toast('Browse menu dishes below and add items to your active order.', {
      icon: '➕',
      duration: 3500,
    });
  };

  // Call Waiter API Handler
  const handleCallWaiterConfirm = async () => {
    if (isCallingWaiter || waiterCooldown > 0) return;
    try {
      setIsCallingWaiter(true);
      const effectiveTableIdentifier = table?.tableNumber || activeTable;
      const res = await callWaiterApi({
        orderId: activeOrder?._id,
        restaurantSlug,
        tableIdentifier: effectiveTableIdentifier,
        customerName: activeOrder?.customerName || 'Guest',
        sessionId: getOrCreateSessionId(sessionScope),
        guestId: getOrCreateGuestId(),
      });
      if (res.success) {
        toast.success(res.message || 'Waiter has been notified.');
        setWaiterCooldown(30);
        setIsCallWaiterOpen(false);
      } else {
        toast.error(res.message || 'Failed to call waiter');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Failed to call waiter');
    } finally {
      setIsCallingWaiter(false);
    }
  };

  // Request Water API Handler
  const handleWaterSubmit = async ({ productName, quantity, price }) => {
    if (isRequestingWater) return;
    try {
      setIsRequestingWater(true);
      const effectiveTableIdentifier = table?.tableNumber || activeTable;
      const currentSessionId = getOrCreateSessionId(sessionScope);
      const res = await requestWaterApi({
        orderId: activeOrder?._id,
        restaurantSlug,
        tableIdentifier: effectiveTableIdentifier,
        productName,
        quantity,
        price,
        customerName: activeOrder?.customerName || 'Guest',
        sessionId: currentSessionId,
        guestId: getOrCreateGuestId(),
      });
      if (res.success) {
        toast.success(res.message || 'Water request sent!');
        if (res.order) {
          if (res.order.sessionId) setSessionId(res.order.sessionId, sessionScope);
          setActiveOrder(res.order);
          saveActiveOrderSession(res.order, sessionScope, currentSessionId);
          if (initKey) {
            const cached = getCustomerInitCache(initKey);
            if (cached?.menuPayload) {
              setCustomerInitCache(initKey, {
                menuPayload: { ...cached.menuPayload, activeOrder: res.order },
              });
            }
          }
        }
        setIsRequestWaterOpen(false);
      } else {
        toast.error(res.message || 'Failed to request water');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Failed to request water');
    } finally {
      setIsRequestingWater(false);
    }
  };

  // Category refs for smooth scrolling
  const categorySectionRefs = useRef({});

  // Prevent duplicate double submission ref
  const isSubmittingRef = useRef(false);

  // Keep a stable ref for syncCartWithLiveMenu to prevent loadMenu recreating on cart changes
  const syncCartRef = useRef(syncCartWithLiveMenu);
  useEffect(() => {
    syncCartRef.current = syncCartWithLiveMenu;
  }, [syncCartWithLiveMenu]);

  // 1. Offline Network Listener
  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // 2. Fetch Restaurant, Table, Menu & Active Table Order (Single Source of Truth)
  const loadMenu = useCallback(
    async (isSilent = false) => {
      try {
        if (!isSilent) setLoading(true);
        setError(null);
        const guestId = getOrCreateGuestId();
        const deviceId = getOrCreateDeviceId();
        const sessionId = getOrCreateSessionId(sessionScope);
        const res = await fetchCustomerMenuApi(
          restaurantSlug,
          activeTable,
          guestId,
          deviceId,
          activeToken,
          sessionId
        );
        if (res.success && (res.data || res.restaurant)) {
          const restaurantData = res.data?.restaurant || res.restaurant || null;
          const tableData = res.data?.table || res.table || null;
          const categoriesData = res.data?.categories || res.categories || [];
          const liveItems = res.data?.menuItems || res.data?.items || res.items || res.menuItems || [];
          const settingsData = res.data?.settings || res.settings || null;
          const activeOrderData = res.data?.activeOrder || res.activeOrder || null;
          const orderLocked = Boolean(res.data?.isOrderLocked ?? res.isOrderLocked);
          const paymentWaiting = Boolean(res.data?.waitingForPayment ?? res.waitingForPayment);

          setRestaurant(restaurantData);
          setTable(tableData);
          if (tableData) {
            saveTableSession({
              restaurantId: restaurantData?._id,
              restaurantSlug,
              tableId: tableData._id,
              tableNumber: tableData.tableNumber,
              tableName: tableData.tableName,
            });
          }
          setCategories(categoriesData);
          setMenuItems(liveItems);
          setSettings(settingsData);
          setIsOrderLocked(orderLocked);
          setWaitingForPayment(paymentWaiting);
          const belongsToThisSession =
            activeOrderData &&
            !isOrderTerminalOrExpired(activeOrderData) &&
            (!activeOrderData.sessionId || activeOrderData.sessionId === sessionId);

          const resolvedActiveOrder = belongsToThisSession ? activeOrderData : null;

          let didRotateSession = false;
          if (belongsToThisSession) {
            setActiveOrder(activeOrderData);
            saveActiveOrderSession(activeOrderData, sessionScope, sessionId);
          } else {
            const hadStoredOrder = Boolean(getActiveOrderSession(sessionScope));
            setActiveOrder(null);
            saveActiveOrderSession(null, sessionScope);
            if (hadStoredOrder) {
              didRotateSession = true;
              regenerateSessionId(sessionScope);
            }
          }

          if (initKey && !didRotateSession) {
            loadedInitKeyRef.current = initKey;
            setCustomerInitCache(initKey, {
              menuPayload: {
                restaurant: restaurantData,
                table: tableData,
                categories: categoriesData,
                menuItems: liveItems,
                settings: settingsData,
                activeOrder: resolvedActiveOrder,
                isOrderLocked: orderLocked,
                waitingForPayment: paymentWaiting,
                loadedAt: Date.now(),
              },
            });
          }

          // Live sync cart items with latest prices and availability
          if (typeof syncCartRef.current === 'function') {
            syncCartRef.current(liveItems);
          }
        }
      } catch (err) {
        if (!isSilent) {
          loadedInitKeyRef.current = null;
          const msg =
            err.response?.data?.message ||
            'Unable to load menu. Please scan table QR again or try again.';
          setError(msg);
        }
      } finally {
        if (!isSilent) setLoading(false);
      }
    },
    [restaurantSlug, activeTable, activeToken, sessionScope, initKey]
  );

  useEffect(() => {
    if (!restaurantSlug || !activeTable || geofence.status !== 'allowed') return;
    if (loadedInitKeyRef.current === initKey) return;
    loadedInitKeyRef.current = initKey;
    loadMenu(false);
  }, [loadMenu, restaurantSlug, activeTable, geofence.status, initKey]);

  // 3. Real-Time Socket.IO Synchronization with Restaurant Panel (shared socket)
  useEffect(() => {
    if (!restaurant?._id) return undefined;
    const socket = getSharedSocket();
    const leaveRest = joinRestaurantRoom(restaurant._id);
    const leaveSlug = restaurantSlug ? joinRestaurantRoom(restaurantSlug) : () => {};
    const leaveTable = table?._id ? joinTableRoom(table._id) : () => {};

    const handleMenuSync = () => {
      loadMenu(true);
    };

    socket.on('menu.updated', handleMenuSync);
    socket.on('menu-updated', handleMenuSync);
    socket.on('category.updated', handleMenuSync);
    socket.on('category-updated', handleMenuSync);
    socket.on('restaurant.updated', handleMenuSync);
    socket.on('restaurant.settings.updated', handleMenuSync);

    return () => {
      socket.off('menu.updated', handleMenuSync);
      socket.off('menu-updated', handleMenuSync);
      socket.off('category.updated', handleMenuSync);
      socket.off('category-updated', handleMenuSync);
      socket.off('restaurant.updated', handleMenuSync);
      socket.off('restaurant.settings.updated', handleMenuSync);
      leaveRest();
      leaveSlug();
      leaveTable();
    };
  }, [restaurant?._id, restaurantSlug, table?._id, loadMenu]);

  // Memoized Item Event Handlers to prevent re-rendering unaffected menu cards
  const handleAddToCart = useCallback(
    (item) => {
      if (geofence.isPaused) return;
      addToCart(item, 1);
    },
    [addToCart, geofence.isPaused]
  );

  const handleUpdateQuantity = useCallback(
    (itemId, qty) => {
      if (geofence.isPaused) return;
      updateQuantity(itemId, qty);
    },
    [updateQuantity, geofence.isPaused]
  );

  const handleOpenModal = useCallback(
    (item) => {
      if (geofence.isPaused) return;
      setSelectedItem(item);
    },
    [geofence.isPaused]
  );

  // Filtered menu items
  const filteredItems = useMemo(() => {
    let list = Array.isArray(menuItems) ? menuItems : [];

    if ((searchQuery ?? '').toString().trim()) {
      const q = (searchQuery ?? '').toString().trim().toLowerCase();
      list = list.filter(
        (i) =>
          i.itemName?.toLowerCase().includes(q) ||
          i.description?.toLowerCase().includes(q)
      );
    }

    if (activeCategory !== 'ALL') {
      list = list.filter(
        (i) =>
          i.categoryId?._id === activeCategory ||
          i.categoryId === activeCategory ||
          i.categoryId?.categoryName === activeCategory
      );
    }

    return list;
  }, [menuItems, searchQuery, activeCategory]);

  // Popular items
  const popularItems = useMemo(() => {
    return (Array.isArray(menuItems) ? menuItems : []).filter((i) => i.popular || i.recommended).slice(0, 5);
  }, [menuItems]);

  // Items grouped by category
  const groupedItems = useMemo(() => {
    if (activeCategory !== 'ALL' || (searchQuery ?? '').toString().trim()) {
      return null;
    }

    const groups = {};
    for (const cat of categories) {
      groups[cat._id] = {
        categoryName: cat.categoryName,
        items: [],
      };
    }

    const otherKey = 'other';
    groups[otherKey] = { categoryName: 'Specialties', items: [] };

    for (const item of (Array.isArray(menuItems) ? menuItems : [])) {
      const catId = item.categoryId?._id || item.categoryId || otherKey;
      if (groups[catId]) {
        groups[catId].items.push(item);
      } else {
        groups[otherKey].items.push(item);
      }
    }

    return Object.entries(groups).filter(([_, group]) => group.items.length > 0);
  }, [menuItems, categories, activeCategory, searchQuery]);

  // Category scroll handler
  const handleCategoryClick = (catId) => {
    setActiveCategory(catId);
    if (catId === 'ALL') {
      window.scrollTo({ top: 180, behavior: 'smooth' });
    } else {
      const el = categorySectionRefs.current[catId];
      if (el) {
        const offset = 120;
        const bodyRect = document.body.getBoundingClientRect().top;
        const elementRect = el.getBoundingClientRect().top;
        const elementPosition = elementRect - bodyRect;
        const offsetPosition = elementPosition - offset;
        window.scrollTo({ top: offsetPosition, behavior: 'smooth' });
      }
    }
  };

  // Server-calculated bill preview (frontends never calculate taxes or service charges)
  const [billPreview, setBillPreview] = useState(null);

  useEffect(() => {
    if (!restaurantSlug || !Array.isArray(cart) || cart.length === 0) {
      setBillPreview(null);
      return undefined;
    }

    let cancelled = false;
    calculateCustomerBillPreviewApi({
      restaurantSlug,
      items: cart.map((i) => ({
        menuItemId: i.menuItemId,
        quantity: i.quantity,
      })),
    })
      .then((res) => {
        if (cancelled) return;
        const data = res?.data || res;
        if (data && typeof data.grandTotal === 'number') {
          setBillPreview(data);
        }
      })
      .catch(() => {
        // Retain prior preview silently if a transient network error occurs
      });

    return () => {
      cancelled = true;
    };
  }, [cart, restaurantSlug, settings]);

  const previewSubtotal = billPreview?.subtotal ?? subtotal;
  const previewDiscount = billPreview?.discount ?? discount;
  const previewServiceCharge = billPreview?.serviceChargeAmount ?? 0;
  const previewServiceChargeEnabled = Boolean(billPreview?.serviceChargeEnabled);
  const previewServiceChargeType = billPreview?.serviceChargeType || 'percentage';
  const previewServiceChargeValue = Number(billPreview?.serviceChargeValue || 0);
  const previewGstEnabled = Boolean(billPreview?.gstEnabled);
  const previewGstPercentage = Number(billPreview?.gstPercentage || 0);
  const previewTax = billPreview?.gstAmount ?? 0;
  const previewGrandTotal = billPreview?.grandTotal ?? grandTotal;

  // Order Placement (Pay at Counter)
  const handlePlaceOrder = async ({ customerName, customerPhone } = {}) => {
    if (isSubmittingRef.current || isPlacingOrder) return;
    if (geofence.isPaused) {
      toast.error('You are outside the restaurant service area.');
      return;
    }

    // Resolve required identifiers
    const effectiveSlug = (restaurantSlug || restaurant?.slug || storedSession?.restaurantSlug || '').trim();
    const effectiveTableId = (table?._id || tableId || storedSession?.tableId || '').toString().trim();
    const effectiveTableNumber = (table?.tableNumber || tableNumber || storedSession?.tableNumber || activeTable || '').toString().trim();
    const effectiveTableIdentifier = effectiveTableId || effectiveTableNumber;

    // Validate / Create Guest Session ID in localStorage (scoped per restaurant + table)
    let effectiveSessionId = getOrCreateSessionId(sessionScope);
    if (!effectiveSessionId) {
      effectiveSessionId = regenerateSessionId(sessionScope);
    }

    if (!effectiveSlug) {
      toast.error('Restaurant information is missing. Please reload or re-scan the QR code.');
      return;
    }

    if (!cart || cart.length === 0) {
      toast.error('Your cart is empty. Please add items before placing order.');
      return;
    }

    if (!effectiveTableIdentifier) {
      toast.error('Invalid table information. Please scan QR code again.');
      return;
    }

    try {
      isSubmittingRef.current = true;
      setIsPlacingOrder(true);

      const guestId = getOrCreateGuestId();
      const deviceId = getOrCreateDeviceId();
      const targetOrderId =
        (activeOrder && !isOrderTerminalOrExpired(activeOrder) ? activeOrder._id : null) ||
        getActiveOrderSession(sessionScope, effectiveSessionId)?._id ||
        undefined;

      const completeCartItems = cart.map((i) => ({
        menuItemId: i.menuItemId || i._id,
        itemId: i.menuItemId || i._id,
        itemName: i.itemName || i.name || 'Dish',
        name: i.itemName || i.name || 'Dish',
        quantity: Math.max(1, parseInt(i.quantity, 10) || 1),
        price: Number(i.price) || 0,
        sellingPrice: Number(i.sellingPrice) || Number(i.price) || 0,
        notes: i.specialInstructions?.trim() || '',
        specialInstructions: i.specialInstructions?.trim() || '',
        discount: Number(i.discount) || 0,
        foodType: i.foodType || 'veg',
        image: getImageUrl(i.image),
      }));

      // Pay at Counter flow: order placed directly; staff marks payment received after collection
      const orderPayload = {
        orderId: targetOrderId,
        activeOrderId: targetOrderId,
        restaurantSlug: effectiveSlug,
        restaurantId: restaurant?._id || storedSession?.restaurantId,
        tableId: effectiveTableId || effectiveTableIdentifier,
        tableNumber: effectiveTableNumber,
        tableIdentifier: effectiveTableIdentifier,
        guestId,
        deviceId,
        sessionId: effectiveSessionId,
        customerName: customerName?.trim() || 'Guest',
        customerPhone: customerPhone?.trim() || '',
        paymentMethod: 'cash',
        latitude: geofence.coords?.latitude,
        longitude: geofence.coords?.longitude,
        items: completeCartItems.map((i) => ({
          menuItemId: i.menuItemId,
          quantity: i.quantity,
          specialInstructions: i.notes || '',
        })),
      };

      const res = await placeCustomerOrderApi(orderPayload);
      if (res.success && res.order) {
        if (res.guestId) setGuestId(res.guestId);
        const savedSessionId = res.sessionId || res.order.sessionId || effectiveSessionId;
        setSessionId(savedSessionId, sessionScope);
        clearCart();
        setIsCartOpen(false);
        setActiveOrder(res.order);
        saveActiveOrderSession(res.order, sessionScope, savedSessionId);
        if (initKey) {
          const cached = getCustomerInitCache(initKey);
          if (cached?.menuPayload) {
            setCustomerInitCache(initKey, {
              menuPayload: { ...cached.menuPayload, activeOrder: res.order },
            });
          }
        }
        setPlacedOrder(res.order);
        toast.success(
          res.appended
            ? 'Items added to your active bill!'
            : 'Order placed successfully! Pay at counter.'
        );
      } else {
        throw new Error(res.message || 'Failed to place order.');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to place order. Please try again.';
      toast.error(msg);
      setIsCartOpen(true);
    } finally {
      setIsPlacingOrder(false);
      isSubmittingRef.current = false;
    }
  };

  // QR Geofence Gate: block menu until location is verified inside the restaurant
  if (!geofence.hasEnteredMenu && geofence.status !== 'allowed') {
    return (
      <GeofenceGate
        status={geofence.status}
        distance={geofence.distance}
        radius={geofence.radius}
        accuracy={geofence.accuracy}
        acceptableAccuracy={geofence.acceptableAccuracy}
        goodReadingsCount={geofence.goodReadingsCount}
        requiredReadings={geofence.requiredReadings}
        isRetrying={geofence.isRetrying}
        onRetry={geofence.retry}
        onGoBack={() => {
          if (window.history.length > 1) {
            navigate(-1);
          } else {
            navigate('/');
          }
        }}
      />
    );
  }

  // Loading State (skeleton loader + non-blocking branded Namaskar welcome splash)
  if (loading) {
    return (
      <MotionConfig reducedMotion="user">
        <WelcomeSplash
          restaurant={restaurant}
          isVisible={showWelcome}
          brandColor={brandColor}
          onComplete={handleWelcomeComplete}
        />
        <CustomerMenuSkeleton />
      </MotionConfig>
    );
  }

  // Closed State
  if (settings?.restaurantStatus === 'closed') {
    return (
      <MotionConfig reducedMotion="user">
        <CustomerEmptyState
          fullScreen
          variant="closed"
          brandColor={brandColor}
          message={`${restaurant?.restaurantName || 'This restaurant'} is currently closed and not accepting dining orders. Please visit during operating hours.`}
        />
      </MotionConfig>
    );
  }

  // Paused State
  if (settings?.restaurantStatus === 'pause_orders' || settings?.acceptOrders === false) {
    return (
      <MotionConfig reducedMotion="user">
        <CustomerEmptyState
          fullScreen
          variant="paused"
          brandColor={brandColor}
          actionLabel={activeOrder ? 'View Your Active Order' : undefined}
          onAction={activeOrder ? () => navigate(`${customerBase}/track/${activeOrder._id}`) : undefined}
        />
      </MotionConfig>
    );
  }

  // Order Locked / Bill Requested State
  if (isOrderLocked || waitingForPayment) {
    return (
      <MotionConfig reducedMotion="user">
        <CustomerEmptyState
          fullScreen
          variant="paused"
          brandColor={brandColor}
          title="Bill Requested / Table Locked"
          message="Your table bill has been requested or is awaiting payment at the counter. Further ordering from this device is paused."
          actionLabel={activeOrder ? 'Track Order & Settle Bill' : undefined}
          onAction={activeOrder ? () => navigate(`${customerBase}/track/${activeOrder._id}`) : undefined}
        />
      </MotionConfig>
    );
  }

  // Error State
  if (error) {
    return (
      <MotionConfig reducedMotion="user">
        <CustomerEmptyState
          fullScreen
          variant="network_error"
          brandColor={brandColor}
          message={error}
          actionLabel="Retry"
          onAction={() => loadMenu(false)}
        />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <WelcomeSplash
        restaurant={restaurant}
        isVisible={showWelcome}
        brandColor={brandColor}
        onComplete={handleWelcomeComplete}
      />
      <div
        className="w-full max-w-md sm:max-w-2xl md:max-w-4xl xl:max-w-6xl mx-auto min-h-screen bg-[#F8FAFC] flex flex-col relative overflow-x-hidden shadow-2xl"
        style={{ '--craviti-brand': brandColor }}
      >
        {/* Offline Banner */}
        {isOffline && (
          <div className="bg-rose-500 text-white text-xs px-4 py-2 flex items-center justify-center gap-2 sticky top-0 z-50 font-semibold">
            <FiWifiOff className="w-4 h-4" />
            <span>You are offline. Please check your internet connection.</span>
          </div>
        )}

        {/* Premium Restaurant Hero Banner */}
        <CustomerHeroHeader
          restaurant={restaurant}
          table={table}
          activeTable={activeTable}
          settings={settings}
          brandColor={brandColor}
        />

        {/* Busy Hour Status Alert */}
        {settings?.restaurantStatus === 'busy' && (
          <div className="mx-4 mt-3 bg-amber-50 border border-amber-200 text-amber-900 text-xs px-3.5 py-2.5 rounded-2xl flex items-center gap-2 font-semibold shadow-2xs">
            <FiClock className="w-4 h-4 shrink-0 text-amber-600" />
            <span>High dining traffic today. Estimated preparation time ~{settings?.estimatedPreparationTime || 20} mins.</span>
          </div>
        )}

        {/* Active Order Mini-Banner (when ordering more) */}
        {activeOrder && dismissActivePrompt && (
          <div className="mx-4 mt-3 bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 rounded-2xl flex items-center justify-between text-xs text-emerald-950 shadow-2xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full animate-pulse shrink-0" style={{ backgroundColor: brandColor }} />
              <span className="font-bold truncate">Active Bill: #{activeOrder.orderNumber}</span>
              <span className="text-emerald-700 text-[11px] hidden sm:inline">• Items add to this bill</span>
            </div>
            <button
              type="button"
              onClick={() => navigate(`${customerBase}/track/${activeOrder._id}`)}
              className="text-[11px] font-extrabold hover:underline shrink-0 ml-2 cursor-pointer"
              style={{ color: brandColor }}
            >
              View Live →
            </button>
          </div>
        )}

        {/* Sticky Modern Menu Header: Search + Cart Button + Animated Category Chips */}
        <header className="bg-white/95 backdrop-blur-lg mt-3 pt-3 pb-2.5 px-4 border-y border-slate-100 sticky top-0 z-40 shadow-[0_4px_20px_rgba(15,23,42,0.04)] w-full space-y-3">
          {/* Search + Quick Cart Trigger */}
          <div className="flex items-center gap-2.5">
            <div className="relative flex-1 min-w-0">
              <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4 pointer-events-none" />
              <input
                type="text"
                placeholder="Search dishes, drinks, desserts..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search menu items"
                className="w-full text-xs sm:text-sm pl-10 pr-9 py-2.5 rounded-2xl bg-slate-100/85 border border-slate-200/70 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-400/60 focus:bg-white transition-all box-border"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1.5 rounded-full cursor-pointer"
                >
                  <FiX className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              aria-label={`Open cart (${totalCount} items)`}
              className="relative w-11 h-11 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white flex items-center justify-center shadow-sm active:scale-95 transition-all shrink-0 cursor-pointer"
            >
              <FiShoppingBag className="w-4 h-4" />
              {totalCount > 0 && (
                <motion.span
                  key={totalCount}
                  initial={{ scale: 0.7 }}
                  animate={{ scale: 1 }}
                  className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full text-[10px] font-black text-white flex items-center justify-center ring-2 ring-white shadow-sm"
                  style={{ backgroundColor: brandColor }}
                >
                  {totalCount}
                </motion.span>
              )}
            </button>
          </div>

          {/* Animated Category Chips */}
          {categories.length > 0 && (
            <nav
              aria-label="Menu categories"
              className="overflow-x-auto scrollbar-none no-scrollbar flex items-center gap-2 w-full max-w-full pb-0.5"
            >
              {[
                { _id: 'ALL', categoryName: 'All Items' },
                ...(Array.isArray(categories) ? categories : []),
              ].map((cat) => {
                const isActive = activeCategory === cat._id;
                return (
                  <button
                    key={cat._id}
                    type="button"
                    onClick={() => handleCategoryClick(cat._id)}
                    className={`relative px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                      isActive ? 'text-white' : 'bg-slate-100/90 text-slate-600 hover:bg-slate-200/80'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="activeCustomerCategory"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-full shadow-sm"
                        style={{ backgroundColor: brandColor }}
                      />
                    )}
                    <span className="relative z-10">{cat.categoryName}</span>
                  </button>
                );
              })}
            </nav>
          )}
        </header>

        {/* Main Content Area with Adaptive Clearance for Persistent Sticky Bottom Checkout Bar */}
        <main className={`flex-1 p-4 ${totalCount > 0 ? 'pb-44 sm:pb-36' : 'pb-10'} space-y-7 w-full overflow-x-hidden`}>
          {menuItems.length === 0 ? (
            <CustomerEmptyState
              variant="no_items"
              brandColor={brandColor}
              actionLabel="Refresh Menu"
              onAction={() => loadMenu(false)}
            />
          ) : (
            <>
              {/* Popular / Recommended Items */}
              {activeCategory === 'ALL' && !(searchQuery ?? '').toString().trim() && popularItems.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-amber-50 border border-amber-200/70 flex items-center justify-center">
                        <FiStar className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                      </span>
                      <h2 className="font-black text-slate-900 text-base tracking-tight">Chef&apos;s Recommendations</h2>
                    </div>
                    <span className="text-[11px] font-bold text-slate-400">
                      {popularItems.length} picks
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    {(Array.isArray(popularItems) ? popularItems : []).map((item) => (
                      <CustomerMenuCard
                        key={item._id}
                        item={item}
                        quantity={getItemQuantity(item._id)}
                        disabled={isOrderingDisabled}
                        brandColor={brandColor}
                        onAdd={handleAddToCart}
                        onUpdateQuantity={handleUpdateQuantity}
                        onOpenModal={handleOpenModal}
                      />
                    ))}
                  </div>
                </section>
              )}

            {/* Grouped Section or Filtered Flat List */}
            {groupedItems ? (
              groupedItems.map(([catId, group]) => (
                <section
                  key={catId}
                  ref={(el) => (categorySectionRefs.current[catId] = el)}
                  className="space-y-3 pt-2"
                >
                  <div className="flex items-center justify-between border-b border-slate-200/70 pb-2">
                    <h3 className="font-black text-slate-900 text-base tracking-tight">{group.categoryName}</h3>
                    <span className="text-[11px] font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
                      {group.items.length} {group.items.length === 1 ? 'item' : 'items'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    {(Array.isArray(group?.items) ? group.items : []).map((item) => (
                      <CustomerMenuCard
                        key={item._id}
                        item={item}
                        quantity={getItemQuantity(item._id)}
                        disabled={isOrderingDisabled}
                        brandColor={brandColor}
                        onAdd={handleAddToCart}
                        onUpdateQuantity={handleUpdateQuantity}
                        onOpenModal={handleOpenModal}
                      />
                    ))}
                  </div>
                </section>
              ))
            ) : (
              <section className="space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200/70 pb-2">
                  <h3 className="font-black text-slate-900 text-base tracking-tight">
                    {searchQuery ? `Results for "${searchQuery}"` : 'Menu Items'}
                  </h3>
                  <span className="text-[11px] font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
                    {filteredItems.length} {filteredItems.length === 1 ? 'item' : 'items'}
                  </span>
                </div>

                {filteredItems.length === 0 ? (
                  <CustomerEmptyState
                    variant="search_empty"
                    brandColor={brandColor}
                    actionLabel="Clear Search"
                    onAction={() => {
                      setSearchQuery('');
                      setActiveCategory('ALL');
                    }}
                  />
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    {(Array.isArray(filteredItems) ? filteredItems : []).map((item) => (
                      <CustomerMenuCard
                        key={item._id}
                        item={item}
                        quantity={getItemQuantity(item._id)}
                        disabled={isOrderingDisabled}
                        brandColor={brandColor}
                        onAdd={handleAddToCart}
                        onUpdateQuantity={handleUpdateQuantity}
                        onOpenModal={handleOpenModal}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </main>

      {/* Craviti Customer Ordering Footer with Adaptive Clearance for Sticky Cart */}
      <CustomerFooter className={`w-full ${totalCount > 0 ? 'pb-36 sm:pb-28' : 'pb-10'}`} />

      {/* Premium Floating Glassmorphic Bottom Cart Bar */}
      <AnimatePresence>
        {totalCount > 0 && (
          <motion.div
            initial={{ y: 110, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 110, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            className="fixed bottom-0 left-0 right-0 z-40 px-3 pt-2 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] pointer-events-none"
          >
            <div className="max-w-md sm:max-w-2xl md:max-w-4xl xl:max-w-6xl mx-auto pointer-events-auto bg-slate-950/95 backdrop-blur-xl text-white rounded-2xl border border-slate-700/60 shadow-[0_14px_40px_rgba(15,23,42,0.45)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {/* Left: Animated Item Count & Total */}
              <div className="flex items-center justify-between sm:justify-start gap-3 w-full sm:w-auto">
                <div className="flex items-center gap-3">
                  <motion.div
                    key={totalCount}
                    initial={{ scale: 0.85 }}
                    animate={{ scale: 1 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 24 }}
                    className="w-10 h-10 rounded-xl text-white flex items-center justify-center font-black text-sm shadow-md shrink-0"
                    style={{ backgroundColor: brandColor }}
                  >
                    {totalCount}
                  </motion.div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-100">
                        {totalCount} {totalCount === 1 ? 'item' : 'items'} added
                      </span>
                      <span className="text-[11px] text-slate-300 font-medium">
                        ({formatCurrency(previewSubtotal)})
                      </span>
                    </div>
                    <div className="flex items-baseline gap-1.5 mt-0.5">
                      <motion.span
                        key={previewGrandTotal}
                        initial={{ y: -4, opacity: 0.7 }}
                        animate={{ y: 0, opacity: 1 }}
                        transition={{ duration: 0.18 }}
                        className="text-lg font-black text-white leading-tight tracking-tight"
                      >
                        {formatCurrency(previewGrandTotal)}
                      </motion.span>
                      {previewGstEnabled && previewGstPercentage > 0 && (
                        <span className="text-[10px] text-slate-300 font-semibold">
                          incl. {previewGstPercentage}% GST
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Right: View Cart Drawer & Floating Place Order CTA */}
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  disabled={isOrderingDisabled}
                  onClick={() => setIsCartOpen(true)}
                  className="flex-1 sm:flex-initial py-2.5 px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/20 font-bold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <FiShoppingBag className="w-3.5 h-3.5" />
                  <span>View Cart</span>
                </button>

                <button
                  type="button"
                  disabled={isOrderingDisabled}
                  onClick={() => handlePlaceOrder()}
                  style={{ backgroundColor: brandColor }}
                  className="flex-1 sm:flex-initial py-2.5 px-6 rounded-xl text-white font-extrabold text-xs shadow-lg flex items-center justify-center gap-2 hover:brightness-105 active:scale-95 transition-all cursor-pointer disabled:opacity-60 disabled:pointer-events-none"
                >
                  {isPlacingOrder ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin shrink-0" />
                      <span>Placing Order...</span>
                    </>
                  ) : (
                    <>
                      <span>Place Order</span>
                      <FiArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Item Details Bottom Sheet Modal */}
      <CustomerItemModal
        item={selectedItem}
        isOpen={Boolean(selectedItem) && !geofence.isPaused}
        onClose={() => setSelectedItem(null)}
        onAddToCart={(item, qty, instructions) => {
          if (geofence.isPaused) return;
          addToCart(item, qty, instructions);
        }}
      />

      {/* Cart Drawer Bottom Sheet */}
      <CustomerCartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cart={cart}
        subtotal={previewSubtotal}
        discount={previewDiscount}
        serviceCharge={previewServiceCharge}
        serviceChargeEnabled={previewServiceChargeEnabled}
        serviceChargeType={previewServiceChargeType}
        serviceChargeValue={previewServiceChargeValue}
        tax={previewTax}
        gstEnabled={previewGstEnabled}
        gstPercentage={previewGstPercentage}
        grandTotal={previewGrandTotal}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={removeFromCart}
        onPlaceOrder={handlePlaceOrder}
        tableNumber={table?.tableNumber || activeTable}
        restaurantName={restaurant?.restaurantName || 'Restaurant'}
        isPlacingOrder={isPlacingOrder}
        disabled={geofence.isPaused}
        hasActiveOrder={Boolean(activeOrder)}
      />

      {/* Continuous Geofence Pause Overlay (preserves cart, auto-resumes when back inside) */}
      <LocationPausedOverlay
        isVisible={geofence.isPaused}
        distance={geofence.distance}
        radius={geofence.radius}
        isRetrying={geofence.isRetrying}
        onRetry={geofence.retry}
      />

      {/* Order Placed Success Modal */}
      <CustomerOrderSuccessModal
        isOpen={Boolean(placedOrder)}
        order={placedOrder}
        onTrackOrder={() => {
          const ordId = placedOrder._id;
          setPlacedOrder(null);
          navigate(`${customerBase}/track/${ordId}`);
        }}
        onOrderMore={() => {
          setPlacedOrder(null);
        }}
      />

      {/* QR Active Order Session Prompt */}
      <AnimatePresence>
        {activeOrder && !dismissActivePrompt && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDismissActivePrompt(true)}
              className="fixed inset-0 bg-slate-900/75 backdrop-blur-sm cursor-pointer"
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative bg-white w-full max-w-sm rounded-3xl shadow-2xl p-6 text-center z-10 overflow-hidden"
            >
              {/* Close (X) Button */}
              <button
                type="button"
                onClick={() => setDismissActivePrompt(true)}
                className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors z-20"
                aria-label="Close"
              >
                <FiX className="w-5 h-5" />
              </button>

              <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-[#16A34A] flex items-center justify-center mx-auto mb-4 border border-emerald-100 shadow-inner">
                <MdRestaurantMenu className="w-8 h-8" />
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#16A34A] bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                Active Dining Table
              </span>
              <h3 className="text-xl font-black text-slate-900 mt-2">
                You already have an active order.
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Order <strong>#{activeOrder.orderNumber}</strong> is active on Table {table?.tableNumber || activeTable}.
              </p>

              <div className="bg-slate-50 border border-slate-100 rounded-2xl p-3.5 my-4 text-xs space-y-1.5 text-left">
                <div className="flex justify-between">
                  <span className="text-slate-400">Current Status:</span>
                  <span className="font-bold text-slate-800 capitalize">{activeOrder.status}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Current Total:</span>
                  <span className="font-extrabold text-[#16A34A]">{formatCurrency(activeOrder.grandTotal)}</span>
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => navigate(`${customerBase}/track/${activeOrder._id}`)}
                  className="w-full py-3.5 px-4 rounded-xl bg-[#16A34A] hover:bg-[#15803d] text-white font-bold text-xs shadow-md shadow-emerald-500/20 flex items-center justify-center gap-2 active:scale-95 transition-all"
                >
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse shrink-0" />
                  <span>Watch Live Order</span>
                  <FiArrowRight className="w-4 h-4 ml-0.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setDismissActivePrompt(true)}
                  className="w-full py-2.5 px-4 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold text-xs transition-colors flex items-center justify-center gap-1.5"
                >
                  <FiPlus className="w-3.5 h-3.5" />
                  <span>Order More</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Floating Customer Quick Actions Bar: Call Waiter, Request Water, Add More, Live Order */}
      <CustomerQuickActionBar
        onCallWaiter={() => setIsCallWaiterOpen(true)}
        onRequestWater={handleOpenWaterModal}
        onAddMore={handleAddMoreClick}
        onLiveOrder={handleLiveOrderClick}
        hasActiveOrder={Boolean(activeOrder && activeOrder._id)}
        waiterCooldown={waiterCooldown}
        className={totalCount > 0 ? 'bottom-[88px] sm:bottom-[80px]' : 'bottom-4'}
      />

      {/* Table Service Modals */}
      <CallWaiterModal
        isOpen={isCallWaiterOpen}
        onClose={() => setIsCallWaiterOpen(false)}
        onConfirm={handleCallWaiterConfirm}
        cooldown={waiterCooldown}
        isLoading={isCallingWaiter}
        tableNumber={table?.tableNumber || activeTable}
      />

      <RequestWaterModal
        isOpen={isRequestWaterOpen}
        onClose={() => setIsRequestWaterOpen(false)}
        onSubmit={handleWaterSubmit}
        onSubmitWater={handleWaterSubmit}
        options={waterOptions}
        waterOptions={waterOptions}
        isLoading={isRequestingWater}
        tableNumber={table?.tableNumber || activeTable}
      />

      <NoActiveOrderModal
        isOpen={isNoActiveOrderOpen}
        onClose={() => setIsNoActiveOrderOpen(false)}
      />
      </div>
    </MotionConfig>
  );
};

export const CustomerMenu = () => {
  const { restaurantSlug, tableNumber, tableId } = useParams();
  const activeTable = tableNumber || tableId || '1';
  const storageKey = `craviti_cart_${restaurantSlug}_${activeTable}`;

  return (
    <CustomerCartProvider storageKey={storageKey}>
      <CustomerMenuContent />
    </CustomerCartProvider>
  );
};

export default CustomerMenu;
