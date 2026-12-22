import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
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
  getOrCreateGuestId,
  getOrCreateDeviceId,
  getOrCreateSessionId,
  regenerateSessionId,
  setGuestId,
  saveTableSession,
  getTableSession,
  saveActiveOrderSession,
  getActiveOrderSession,
} from '../utils/guestSession';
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

  const [restaurant, setRestaurant] = useState(null);
  const [table, setTable] = useState(null);
  const [categories, setCategories] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [activeOrder, setActiveOrder] = useState(null);
  const [settings, setSettings] = useState(null);
  const [isOrderLocked, setIsOrderLocked] = useState(false);
  const [waitingForPayment, setWaitingForPayment] = useState(false);
  const [dismissActivePrompt, setDismissActivePrompt] = useState(
    () => typeof window !== 'undefined' && window.location.search.includes('add_more')
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  // QR Geofencing validation (gates initial menu load + revalidates every 30s)
  const geofence = useCustomerGeofence({
    restaurantSlug,
    enabled: Boolean(restaurantSlug),
  });

  // Silently monitor active unpaid QR order location for restaurant staff only
  useOrderExitMonitor(activeOrder);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('ALL');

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
    const liveOrder = activeOrder || getActiveOrderSession();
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
      const res = await requestWaterApi({
        orderId: activeOrder?._id,
        restaurantSlug,
        tableIdentifier: effectiveTableIdentifier,
        productName,
        quantity,
        price,
        customerName: activeOrder?.customerName || 'Guest',
      });
      if (res.success) {
        toast.success(res.message || 'Water request sent!');
        if (res.order) {
          setActiveOrder(res.order);
          saveActiveOrderSession(res.order);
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
        const res = await fetchCustomerMenuApi(
          restaurantSlug,
          activeTable,
          guestId,
          deviceId,
          activeToken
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
          if (activeOrderData) {
            setActiveOrder(activeOrderData);
            saveActiveOrderSession(activeOrderData);
          } else {
            setActiveOrder(null);
            saveActiveOrderSession(null);
          }
          // Live sync cart items with latest prices and availability
          if (typeof syncCartRef.current === 'function') {
            syncCartRef.current(liveItems);
          }
        }
      } catch (err) {
        if (!isSilent) {
          const msg =
            err.response?.data?.message ||
            'Unable to load menu. Please scan table QR again or try again.';
          setError(msg);
        }
      } finally {
        if (!isSilent) setLoading(false);
      }
    },
    [restaurantSlug, activeTable, activeToken]
  );

  useEffect(() => {
    if (restaurantSlug && activeTable && geofence.status === 'allowed') {
      loadMenu(false);
    }
  }, [loadMenu, restaurantSlug, activeTable, geofence.status]);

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

  // Order Placement (Pay at Counter — customer online payment disabled)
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

    // Validate / Regenerate Guest Session ID
    let effectiveSessionId = getOrCreateSessionId();
    if (!effectiveSessionId) {
      effectiveSessionId = regenerateSessionId();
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
      const targetOrderId = activeOrder?._id || getActiveOrderSession()?._id;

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
        clearCart();
        setIsCartOpen(false);
        setActiveOrder(res.order);
        saveActiveOrderSession(res.order);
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

  // Loading State
  if (loading) {
    return (
      <div className="max-w-md mx-auto min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-6 text-center">
        <motion.div
          animate={{ scale: [1, 1.08, 1] }}
          transition={{ repeat: Infinity, duration: 1.5 }}
          className="w-20 h-20 rounded-2xl bg-[#16A34A] flex items-center justify-center text-white shadow-xl shadow-emerald-500/20 mb-5"
        >
          <MdQrCodeScanner className="w-10 h-10" />
        </motion.div>
        <h3 className="font-extrabold text-slate-900 text-lg">Loading Menu...</h3>
        <p className="text-xs text-slate-400 mt-1 max-w-xs">
          Connecting to dining table telemetry and live menu
        </p>
      </div>
    );
  }

  // Closed State
  if (settings?.restaurantStatus === 'closed') {
    return (
      <div className="max-w-md mx-auto min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center mb-3">
          <FiAlertCircle className="w-8 h-8" />
        </div>
        <h3 className="font-extrabold text-slate-900 text-lg">Restaurant Closed</h3>
        <p className="text-xs text-slate-500 max-w-xs mt-1 leading-relaxed">
          {restaurant?.restaurantName || 'This restaurant'} is currently closed and not accepting dining orders. Please visit during operating hours.
        </p>
      </div>
    );
  }

  // Paused State
  if (settings?.restaurantStatus === 'pause_orders' || settings?.acceptOrders === false) {
    return (
      <div className="max-w-md mx-auto min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-full bg-purple-50 text-purple-600 flex items-center justify-center mb-3">
          <FiClock className="w-8 h-8" />
        </div>
        <h3 className="font-extrabold text-slate-900 text-lg">Orders Temporarily Paused</h3>
        <p className="text-xs text-slate-500 max-w-xs mt-1 leading-relaxed">
          The restaurant has temporarily paused taking new orders. Active dining table orders are continuing. Please check back shortly!
        </p>
        {activeOrder && (
          <button
            onClick={() => navigate(`${customerBase}/track/${activeOrder._id}`)}
            className="mt-5 px-5 py-2.5 rounded-xl bg-[#16A34A] text-white font-bold text-xs shadow-md"
          >
            View Your Active Order
          </button>
        )}
      </div>
    );
  }

  // Order Locked / Bill Requested State
  if (isOrderLocked || waitingForPayment) {
    return (
      <div className="max-w-md mx-auto min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mb-3">
          <FiClock className="w-8 h-8" />
        </div>
        <h3 className="font-extrabold text-slate-900 text-lg">Bill Requested / Table Locked</h3>
        <p className="text-xs text-slate-500 max-w-xs mt-1 leading-relaxed">
          Your table bill has been requested or is awaiting settlement. Further ordering from this device is paused.
        </p>
        {activeOrder && (
          <button
            onClick={() => navigate(`${customerBase}/track/${activeOrder._id}`)}
            className="mt-5 px-5 py-2.5 rounded-xl bg-[#16A34A] text-white font-bold text-xs shadow-md"
          >
            Track Order & Settle Bill
          </button>
        )}
      </div>
    );
  }

  // Error State
  if (error) {
    return (
      <div className="max-w-md mx-auto min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center mb-3">
          <FiAlertCircle className="w-8 h-8" />
        </div>
        <h3 className="font-extrabold text-slate-900 text-lg">Menu Unavailable</h3>
        <p className="text-xs text-slate-500 max-w-xs mt-1 leading-relaxed">{error}</p>
        <button
          onClick={() => loadMenu(false)}
          className="mt-6 px-6 py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803d] text-white font-bold text-xs shadow-md active:scale-95 transition-all cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md sm:max-w-2xl md:max-w-4xl xl:max-w-6xl mx-auto min-h-screen bg-[#F8FAFC] flex flex-col relative overflow-x-hidden shadow-2xl">
      {/* Offline Banner */}
      {isOffline && (
        <div className="bg-rose-500 text-white text-xs px-4 py-2 flex items-center justify-center gap-2 sticky top-0 z-50">
          <FiWifiOff className="w-4 h-4" />
          <span>You are offline. Please check your internet connection.</span>
        </div>
      )}

      {/* Top App Header */}
      <header className="bg-white px-4 pt-4 pb-3 border-b border-slate-100 sticky top-0 z-40 shadow-2xs w-full">
        <div className="flex items-center justify-between gap-3 w-full">
          {/* Logo & Restaurant Info */}
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <ImageWithFallback
              src={getImageUrl(restaurant?.logo)}
              alt={restaurant?.restaurantName}
              type="logo"
              className="w-10 h-10 rounded-xl object-cover border border-slate-100 shadow-2xs shrink-0"
              fallbackContent={
                <div className="w-10 h-10 rounded-xl bg-[#16A34A] text-white flex items-center justify-center font-black text-sm shrink-0 shadow-2xs">
                  {restaurant?.restaurantName?.charAt(0) || 'C'}
                </div>
              }
            />

            <div className="min-w-0 flex-1">
              <h1 className="font-extrabold text-slate-900 text-base leading-tight truncate">
                {restaurant?.restaurantName ?? 'Craviti Restaurant'}
              </h1>
              {restaurant?.address?.city ? (
                <p className="text-sm text-slate-500 flex items-center gap-1 truncate">
                  <FiMapPin className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                  <span className="truncate">{restaurant.address.city}</span>
                </p>
              ) : (
                <p className="text-sm text-slate-500 truncate">Contactless Dining</p>
              )}
            </div>
          </div>

          {/* Table Chip */}
          <div className="shrink-0 bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-1.5 rounded-xl flex items-center gap-1.5 ml-auto">
            <span className="w-2 h-2 rounded-full bg-[#16A34A] animate-pulse shrink-0" />
            <span className="font-extrabold text-xs whitespace-nowrap">
              Table {table?.tableNumber || activeTable}
            </span>
          </div>
        </div>

        {/* Search Bar */}
        <div className="mt-3 relative w-full">
          <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4 pointer-events-none" />
          <input
            type="text"
            placeholder="Search delicious dishes, drinks, desserts..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full text-xs pl-10 pr-9 py-2.5 rounded-xl bg-slate-100/80 border border-slate-200/60 focus:outline-none focus:ring-2 focus:ring-[#16A34A]/30 focus:bg-white transition-all box-border"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
            >
              <FiX className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Busy Hour Status Alert */}
      {settings?.restaurantStatus === 'busy' && (
        <div className="bg-amber-500 text-white text-xs px-4 py-2 flex items-center justify-center gap-2 sticky top-[108px] z-36 font-bold shadow-xs">
          <FiClock className="w-4 h-4 shrink-0" />
          <span>High dining traffic today. Estimated preparation time ~{settings?.estimatedPreparationTime || 20} mins.</span>
        </div>
      )}

      {/* Sticky Active Order Mini-Banner (when ordering more) */}
      {activeOrder && dismissActivePrompt && (
        <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-2 flex items-center justify-between text-xs text-emerald-950 sticky top-[108px] z-35">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#16A34A] animate-pulse" />
            <span className="font-bold">Active Bill: #{activeOrder.orderNumber}</span>
            <span className="text-emerald-700 text-[11px] hidden sm:inline">• Items will be added to this bill</span>
          </div>
          <button
            type="button"
            onClick={() => navigate(`${customerBase}/track/${activeOrder._id}`)}
            className="text-[11px] font-extrabold text-[#16A34A] hover:underline"
          >
            View Live Order →
          </button>
        </div>
      )}

      {/* Sticky Category Chips Horizontal Scroll */}
      {categories.length > 0 && (
        <div
          className={`bg-white/95 backdrop-blur-md px-3 py-2 border-b border-slate-100 sticky ${
            activeOrder && dismissActivePrompt ? 'top-[144px]' : 'top-[108px]'
          } z-30 overflow-x-auto scrollbar-none no-scrollbar flex gap-2 w-full max-w-full`}
        >
          <button
            type="button"
            onClick={() => handleCategoryClick('ALL')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all shrink-0 ${
              activeCategory === 'ALL'
                ? 'bg-[#16A34A] text-white shadow-sm shadow-emerald-500/20'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All Items
          </button>

          {(Array.isArray(categories) ? categories : []).map((cat) => (
            <button
              key={cat._id}
              type="button"
              onClick={() => handleCategoryClick(cat._id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all shrink-0 ${
                activeCategory === cat._id
                  ? 'bg-[#16A34A] text-white shadow-sm shadow-emerald-500/20'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {cat.categoryName}
            </button>
          ))}
        </div>
      )}

      {/* Main Content Area with Adaptive Clearance for Persistent Sticky Bottom Checkout Bar */}
      <main className={`flex-1 p-4 ${totalCount > 0 ? 'pb-44 sm:pb-36' : 'pb-8'} space-y-6 w-full overflow-x-hidden`}>
        {menuItems.length === 0 ? (
          <div className="py-20 text-center px-4 space-y-3">
            <div className="w-16 h-16 rounded-3xl bg-emerald-50 text-[#16A34A] border border-emerald-100 flex items-center justify-center mx-auto shadow-2xs">
              <MdRestaurantMenu className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h3 className="font-extrabold text-slate-800 text-base">Menu is being prepared.</h3>
              <p className="text-xs text-slate-500 leading-relaxed max-w-xs mx-auto">
                Please check back soon.
              </p>
            </div>
            <button
              type="button"
              onClick={() => loadMenu(false)}
              className="mt-2 px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl border border-slate-200/90 shadow-2xs transition-all inline-flex items-center gap-1.5 cursor-pointer"
            >
              Refresh Menu
            </button>
          </div>
        ) : (
          <>
            {/* Popular / Recommended Items */}
            {activeCategory === 'ALL' && !(searchQuery ?? '').toString().trim() && popularItems.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center gap-1.5">
                  <FiStar className="w-4 h-4 text-amber-500 fill-amber-500" />
                  <h2 className="font-extrabold text-slate-900 text-sm">Chef's Recommendations</h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {(Array.isArray(popularItems) ? popularItems : []).map((item) => (
                    <CustomerMenuCard
                      key={item._id}
                      item={item}
                      quantity={getItemQuantity(item._id)}
                      disabled={isOrderingDisabled}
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
                  <div className="flex items-center justify-between border-b border-slate-200/80 pb-1.5">
                    <h3 className="font-extrabold text-slate-900 text-sm">{group.categoryName}</h3>
                    <span className="text-[11px] font-bold text-slate-400">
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
                <div className="flex items-center justify-between border-b border-slate-200/80 pb-1.5">
                  <h3 className="font-extrabold text-slate-900 text-sm">
                    {searchQuery ? `Search Results ("${searchQuery}")` : 'Menu Items'}
                  </h3>
                  <span className="text-[11px] font-bold text-slate-400">
                    {filteredItems.length} items
                  </span>
                </div>

                {filteredItems.length === 0 ? (
                  <div className="py-16 text-center">
                    <p className="text-slate-400 text-xs">No matching dishes found.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    {(Array.isArray(filteredItems) ? filteredItems : []).map((item) => (
                      <CustomerMenuCard
                        key={item._id}
                        item={item}
                        quantity={getItemQuantity(item._id)}
                        disabled={isOrderingDisabled}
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

      {/* Persistent Sticky Bottom Checkout Section (Always Visible During Browsing) */}
      <AnimatePresence>
        {totalCount > 0 && (
          <motion.div
            initial={{ y: 100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 100, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 350, damping: 28 }}
            className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-8px_30px_rgba(0,0,0,0.12)] px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]"
          >
            <div className="max-w-md sm:max-w-2xl md:max-w-4xl xl:max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {/* Left/Top: Items, Breakdown & Payment Selector */}
              <div className="flex items-center justify-between sm:justify-start gap-3 w-full sm:w-auto">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#16A34A] text-white flex items-center justify-center font-black text-sm shadow-sm shrink-0">
                    {totalCount}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-800">
                        {totalCount} {totalCount === 1 ? 'item' : 'items'}
                      </span>
                      <span className="text-[11px] text-slate-400 font-medium">
                        ({formatCurrency(previewSubtotal)})
                      </span>
                    </div>
                    <div className="flex items-baseline gap-1 mt-0.5">
                      <span className="text-base font-black text-slate-900 leading-tight">
                        {formatCurrency(previewGrandTotal)}
                      </span>
                      {previewGstEnabled && previewGstPercentage > 0 && (
                        <span className="text-[10px] text-slate-400 font-semibold">
                          incl. {previewGstPercentage}% GST
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Pay at Counter Note */}
              </div>

              {/* Right/Bottom: View Details Drawer & Place Order CTA */}
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  disabled={isOrderingDisabled}
                  onClick={() => setIsCartOpen(true)}
                  className="flex-1 sm:flex-initial py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <FiShoppingBag className="w-3.5 h-3.5" />
                  <span>View Details</span>
                </button>

                <button
                  type="button"
                  disabled={isOrderingDisabled}
                  onClick={() => handlePlaceOrder()}
                  className="flex-1 sm:flex-initial py-2.5 px-6 rounded-xl bg-[#16A34A] hover:bg-[#15803d] text-white font-extrabold text-xs shadow-md shadow-emerald-600/25 flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer disabled:opacity-60 disabled:pointer-events-none"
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
