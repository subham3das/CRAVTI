import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FiSearch,
  FiX,
  FiRotateCcw,
  FiArrowLeft,
  FiCheckCircle,
  FiPrinter,
} from 'react-icons/fi';
import { MdLocalFireDepartment } from 'react-icons/md';
import { fetchMenuItemsApi } from '../services/menuService';
import { fetchCategoriesApi } from '../services/categoryService';
import { fetchTablesApi } from '../services/tableService';
import { fetchSettingsApi, calculateRestaurantBillApi } from '../services/settingsService';
import { createManualOrderApi } from '../../../shared/services/orderService';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import {
  isDesktopApp,
  networkMonitor,
  getOfflineBootstrapState,
  cacheManualBillingSnapshot,
  loadCachedManualBillingData,
  createOfflineManualOrder,
} from '../../../offline';
import { formatCurrency } from '../../../shared/utils/formatters';
import { safeTrim, safeLower } from '../../../shared/utils/string';
import { getImageUrl } from '../../../shared/utils/image';
import { generateKitchenSlipPdf } from '../../../shared/utils/receiptGenerator';
import { restaurantPath } from '../../../shared/utils/appPaths';
import toast from '../utils/toast';
import { PosMenuCard } from '../components/orders/pos/PosMenuCard';
import { PosTableSelector } from '../components/orders/pos/PosTableSelector';
import { PosOrderItem } from '../components/orders/pos/PosOrderItem';

export const ManualBilling = () => {
  const navigate = useNavigate();
  const { restaurant } = useAuth();
  const { settings: liveSettings } = useSettings();
  const searchInputRef = useRef(null);

  const [categories, setCategories] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [tables, setTables] = useState([]);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('ALL');
  const [foodTypeFilter, setFoodTypeFilter] = useState('all'); // all | veg | non-veg
  const [quickFilter, setQuickFilter] = useState('all'); // all | popular | offers

  // Order Creation State
  const [selectedTableId, setSelectedTableId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [cartItems, setCartItems] = useState([]);
  const [orderNotes, setOrderNotes] = useState('');
  const [generateKitchenSlip, setGenerateKitchenSlip] = useState(false);

  const resetOrderForm = useCallback(() => {
    setSelectedTableId('');
    setCustomerName('');
    setCustomerPhone('');
    setCartItems([]);
    setOrderNotes('');
    setGenerateKitchenSlip(false);
  }, []);

  // Load menu, categories, tables, settings on mount (API when online, SQLite cache when offline)
  useEffect(() => {
    let isMounted = true;
    const applyLoadedData = (cats, items, tbls, loadedSettings) => {
      if (Array.isArray(cats)) setCategories(cats);
      if (Array.isArray(items)) setMenuItems(items);
      if (Array.isArray(tbls)) setTables(tbls);
      if (loadedSettings) setSettings(loadedSettings);
    };

    const loadInitialData = async () => {
      let hydratedFromCache = false;
      try {
        setLoading(true);
        if (isDesktopApp() || networkMonitor.isOffline()) {
          if (isDesktopApp()) {
            await getOfflineBootstrapState().catch(() => null);
          }
          const cached = await loadCachedManualBillingData(restaurant?._id);
          if (!isMounted) return;
          if (cached.menuItems.length > 0 || networkMonitor.isOffline()) {
            applyLoadedData(cached.categories, cached.menuItems, cached.tables, cached.settings);
            hydratedFromCache = true;
            setLoading(false);
          }
          if (isDesktopApp()) {
            const isOnline = await networkMonitor.verifyConnectivity();
            if (!isOnline) return;
          } else if (networkMonitor.isOffline()) {
            return;
          }
        }

        const [catRes, menuRes, tablesRes, setRes] = await Promise.all([
          fetchCategoriesApi().catch(() => ({ success: false, data: [] })),
          fetchMenuItemsApi({ limit: 1000 }).catch(() => ({ success: false, data: { items: [] } })),
          fetchTablesApi({ limit: 200 }).catch(() => ({ success: false, tables: [] })),
          fetchSettingsApi().catch(() => ({ success: false, data: null })),
        ]);

        if (!isMounted) return;

        const cats = catRes.success && Array.isArray(catRes.data) ? catRes.data : [];
        const items = menuRes.success && Array.isArray(menuRes.data?.items) ? menuRes.data.items : [];
        const tbls = tablesRes.success && Array.isArray(tablesRes.tables) ? tablesRes.tables : [];
        const loadedSettings = setRes?.data?.settings || setRes?.settings || setRes?.data || null;

        if (cats.length > 0 || items.length > 0 || tbls.length > 0 || !hydratedFromCache) {
          applyLoadedData(cats, items, tbls, setRes?.success ? loadedSettings : null);
        }

        cacheManualBillingSnapshot({
          restaurantId: restaurant?._id,
          categories: cats,
          menuItems: items,
          tables: tbls,
          settings: setRes?.success ? loadedSettings : null,
          restaurantProfile: restaurant || null,
          replaceItems: items.length > 0,
        }).catch(() => {});
      } catch (err) {
        console.error('Error loading manual billing prerequisites:', err);
        if (!hydratedFromCache) {
          toast.error('Failed to load menu items or tables');
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadInitialData();
    const unsubscribeNetwork = networkMonitor.subscribe((state, prev) => {
      if (state.online && prev && !prev.online) {
        loadInitialData();
      }
    });
    const timer = setTimeout(() => searchInputRef.current?.focus(), 100);
    return () => {
      isMounted = false;
      unsubscribeNetwork();
      clearTimeout(timer);
    };
  }, [restaurant?._id]);

  // Instant menu filtering
  const filteredMenuItems = useMemo(() => {
    let items = Array.isArray(menuItems) ? menuItems : [];

    if (activeCategory !== 'ALL') {
      items = items.filter((item) => (item.categoryId?._id || item.categoryId) === activeCategory);
    }

    if (foodTypeFilter !== 'all') {
      const ft = safeLower(foodTypeFilter);
      items = items.filter((item) => safeLower(item.foodType) === ft);
    }

    if (quickFilter === 'popular') {
      items = items.filter((item) => item.popular || item.recommended);
    } else if (quickFilter === 'offers') {
      items = items.filter(
        (item) =>
          item.discountType &&
          item.discountType !== 'none' &&
          Number(item.discountValue) > 0
      );
    }

    const q = safeLower(searchQuery);
    if (q) {
      items = items.filter(
        (item) =>
          safeLower(item.itemName).includes(q) || safeLower(item.description).includes(q)
      );
    }

    return items;
  }, [menuItems, activeCategory, foodTypeFilter, quickFilter, searchQuery]);

  const popularItems = useMemo(() => {
    const items = Array.isArray(menuItems) ? menuItems : [];
    return items
      .filter((item) => (item.popular || item.recommended) && item.availability !== 'out_of_stock')
      .slice(0, 6);
  }, [menuItems]);

  const cartQuantityMap = useMemo(() => {
    const map = new Map();
    cartItems.forEach((c) => {
      const id = c.itemId || c.menuItemId;
      map.set(id, (map.get(id) || 0) + c.quantity);
    });
    return map;
  }, [cartItems]);

  const totalCartCount = useMemo(
    () => cartItems.reduce((acc, c) => acc + c.quantity, 0),
    [cartItems]
  );

  // Cart Handlers
  const handleAddItem = useCallback((item) => {
    setCartItems((prev) => {
      const idx = prev.findIndex((c) => (c.itemId || c.menuItemId) === (item._id || item.itemId));
      if (idx > -1) {
        return prev.map((c, i) => (i === idx ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [
        ...prev,
        {
          itemId: item._id,
          menuItemId: item._id,
          itemName: item.itemName,
          price: Number(item.price) || 0,
          sellingPrice: Number(item.sellingPrice) || Number(item.price) || 0,
          quantity: 1,
          notes: '',
          foodType: item.foodType || 'veg',
          image: getImageUrl(item.image),
        },
      ];
    });
  }, []);

  const handleUpdateQuantity = useCallback((index, newQty) => {
    const qty = parseInt(newQty, 10);
    setCartItems((prev) => {
      if (isNaN(qty) || qty <= 0) return prev.filter((_, i) => i !== index);
      return prev.map((c, i) => (i === index ? { ...c, quantity: qty } : c));
    });
  }, []);

  const handleSetQuantityByItemId = useCallback((item, newQty) => {
    const qty = parseInt(newQty, 10);
    setCartItems((prev) => {
      const idx = prev.findIndex((c) => (c.itemId || c.menuItemId) === item._id);
      if (idx === -1) {
        if (qty > 0) {
          return [
            ...prev,
            {
              itemId: item._id,
              menuItemId: item._id,
              itemName: item.itemName,
              price: Number(item.price) || 0,
              sellingPrice: Number(item.sellingPrice) || Number(item.price) || 0,
              quantity: qty,
              notes: '',
              foodType: item.foodType || 'veg',
              image: getImageUrl(item.image),
            },
          ];
        }
        return prev;
      }
      if (isNaN(qty) || qty <= 0) return prev.filter((_, i) => i !== idx);
      return prev.map((c, i) => (i === idx ? { ...c, quantity: qty } : c));
    });
  }, []);

  const handleUpdateItemNotes = useCallback((index, notes) => {
    setCartItems((prev) => prev.map((c, i) => (i === index ? { ...c, notes } : c)));
  }, []);

  const handleRemoveItem = useCallback((index) => {
    setCartItems((prev) => prev.filter((_, i) => i !== index));
  }, []);

  // Sync live Socket.IO settings updates into Manual Billing immediately
  const activeSettings = liveSettings || settings;

  const [serverTotals, setServerTotals] = useState(null);

  useEffect(() => {
    if (!Array.isArray(cartItems) || cartItems.length === 0) {
      setServerTotals(null);
      return undefined;
    }

    if (networkMonitor.isOffline()) {
      return undefined;
    }

    let cancelled = false;
    calculateRestaurantBillApi({
      items: cartItems.map((item) => ({
        itemId: item.itemId || item.menuItemId,
        menuItemId: item.menuItemId || item.itemId,
        originalPrice: item.price || item.sellingPrice || 0,
        sellingPrice: item.sellingPrice || item.price || 0,
        quantity: item.quantity,
      })),
      billDiscount: { type: 'none', value: 0 },
      packagingCharge: 0,
    })
      .then((res) => {
        if (cancelled) return;
        const data = res?.data || res;
        if (data && typeof data.grandTotal === 'number') {
          setServerTotals(data);
        }
      })
      .catch(() => {
        // Keep previous totals on transient error
      });

    return () => {
      cancelled = true;
    };
  }, [cartItems, activeSettings]);

  const calculations = useMemo(() => {
    if (cartItems.length === 0) {
      return {
        subtotal: 0,
        itemDiscounts: 0,
        serviceChargeEnabled: false,
        serviceChargeType: 'percentage',
        serviceChargeValue: 0,
        serviceChargeAmount: 0,
        gstEnabled: false,
        gstRate: 0,
        gstAmount: 0,
        grandTotal: 0,
      };
    }

    if (serverTotals && !networkMonitor.isOffline()) {
      return {
        subtotal: serverTotals.subtotal,
        itemDiscounts: serverTotals.discount,
        serviceChargeEnabled: Boolean(serverTotals.serviceChargeEnabled),
        serviceChargeType: serverTotals.serviceChargeType || 'percentage',
        serviceChargeValue: Number(serverTotals.serviceChargeValue || 0),
        serviceChargeAmount: serverTotals.serviceChargeAmount,
        gstEnabled: Boolean(serverTotals.gstEnabled),
        gstRate: Number(serverTotals.gstPercentage || 0),
        gstAmount: serverTotals.gstAmount,
        grandTotal: serverTotals.grandTotal,
      };
    }

    // Display-only item sum while awaiting backend response or in offline desktop mode
    let subtotal = 0;
    let itemDiscounts = 0;
    cartItems.forEach((item) => {
      const original = Number(item.price || item.sellingPrice || 0);
      const selling = Number(item.sellingPrice || item.price || 0);
      subtotal += original * item.quantity;
      itemDiscounts += Math.max(0, (original - selling) * item.quantity);
    });
    const afterDiscount = Math.max(0, Math.round((subtotal - itemDiscounts) * 100) / 100);

    return {
      subtotal: Math.round(subtotal * 100) / 100,
      itemDiscounts: Math.round(itemDiscounts * 100) / 100,
      serviceChargeEnabled: Boolean(activeSettings?.serviceChargeEnabled),
      serviceChargeType: activeSettings?.serviceChargeType || 'percentage',
      serviceChargeValue: Number(activeSettings?.serviceChargeValue || 0),
      serviceChargeAmount: 0,
      gstEnabled: activeSettings?.gstEnabled !== false,
      gstRate: activeSettings?.gstEnabled !== false ? Number(activeSettings?.gstPercentage ?? 0) : 0,
      gstAmount: 0,
      grandTotal: afterDiscount,
    };
  }, [cartItems, serverTotals, activeSettings]);

  // Create live order & redirect to Live Orders
  const handleGenerateOrder = useCallback(async () => {
    if (cartItems.length === 0) {
      toast.error('Please add at least one item to the order');
      return;
    }

    if (!selectedTableId) {
      toast.error('Please select a dining table');
      return;
    }

    const payload = {
      action: 'generate_live_order',
      billType: 'dine_in',
      tableId: selectedTableId,
      customerName: safeTrim(customerName),
      customerPhone: safeTrim(customerPhone),
      sendToKitchen: true,
      generateKitchenSlip,
      notes: safeTrim(orderNotes),
      items: cartItems.map((c) => ({
        itemId: c.itemId || c.menuItemId,
        menuItemId: c.menuItemId || c.itemId,
        itemName: c.itemName,
        originalPrice: c.price,
        sellingPrice: c.sellingPrice,
        quantity: c.quantity,
        notes: c.notes || '',
        foodType: c.foodType,
      })),
    };

    try {
      setSubmitting(true);

      if (networkMonitor.isOffline()) {
        const selectedTable = tables.find((t) => t._id === selectedTableId) || null;
        const offlineRes = await createOfflineManualOrder({
          restaurantId: restaurant?._id,
          payload,
          calculations,
          selectedTable,
        });
        const offlineOrder = offlineRes?.order;
        if (generateKitchenSlip && offlineOrder) {
          generateKitchenSlipPdf(offlineOrder, { isReprint: false });
        }
        toast.success(
          generateKitchenSlip
            ? `Offline order ${offlineOrder?.orderNumber || ''} & Kitchen Slip generated!`
            : `Offline order ${offlineOrder?.orderNumber || ''} sent to Live Orders!`
        );
        navigate(restaurantPath('/orders'), {
          replace: true,
          state: { highlightOrderId: offlineOrder?._id },
        });
        return;
      }

      const res = await createManualOrderApi(payload);
      const order = res?.order || res?.data?.order || res?.data;

      if (res?.success && order) {
        if (generateKitchenSlip) {
          generateKitchenSlipPdf(order, { isReprint: false });
        }
        toast.success(
          generateKitchenSlip
            ? `Order #${order.orderNumber} sent to Live Orders & Kitchen Slip generated!`
            : `Order #${order.orderNumber} sent to Live Orders!`
        );
        navigate(restaurantPath('/orders'), {
          replace: true,
          state: { highlightOrderId: order._id },
        });
      } else {
        toast.error(res?.message || 'Failed to generate order');
      }
    } catch (err) {
      console.error('Failed to create manual order:', err);
      toast.error(err.response?.data?.message || err.message || 'Error creating order');
    } finally {
      setSubmitting(false);
    }
  }, [cartItems, selectedTableId, customerName, customerPhone, orderNotes, generateKitchenSlip, navigate, tables, restaurant?._id, calculations, resetOrderForm]);

  // Keyboard shortcuts (Ctrl+F search, Ctrl+B generate order)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        if (!submitting && cartItems.length > 0) {
          handleGenerateOrder();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [submitting, cartItems.length, handleGenerateOrder]);

  return (
    <div className="bg-white flex-1 flex flex-col min-h-0 lg:h-full lg:overflow-hidden">
      {/* Top POS Workspace Bar */}
      <div className="shrink-0 px-4 sm:px-5 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(restaurantPath('/orders'))}
            className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
            title="Back to Live Orders"
          >
            <FiArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#16A34A]" />
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
                Manual Billing
              </h1>
            </div>
            <p className="text-xs text-slate-500 hidden sm:block">
              Select table, add items, and send order to Live Order Management
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden xl:flex items-center gap-2 text-[11px] font-medium text-slate-500 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl">
            <span>
              <kbd className="px-1.5 py-0.5 bg-white border border-slate-200 text-slate-800 rounded text-[10px] font-mono">
                Ctrl+F
              </kbd>{' '}
              Search
            </span>
            <span className="text-slate-300">|</span>
            <span>
              <kbd className="px-1.5 py-0.5 bg-white border border-slate-200 text-slate-800 rounded text-[10px] font-mono">
                Ctrl+B
              </kbd>{' '}
              Generate Order
            </span>
          </div>

          {cartItems.length > 0 && (
            <button
              type="button"
              onClick={resetOrderForm}
              className="px-3 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <FiRotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Main 70 / 30 POS Split */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 lg:overflow-hidden">
        {/* LEFT (70%): Search, Filters, Categories, Popular Items & Menu Grid */}
        <section className="w-full lg:w-[68%] xl:w-[70%] bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col min-h-0 lg:h-full">
          {/* Search, Filters & Category Bar */}
          <div className="shrink-0 bg-white border-b border-slate-200 px-4 sm:px-5 py-2.5 space-y-2.5">
            <div className="flex flex-wrap gap-2.5 items-center">
              <div className="relative flex-1 min-w-[220px]">
                <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  placeholder="Search menu items, dishes..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full text-sm font-medium pl-10 pr-9 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A] focus:bg-white transition-all text-slate-900 placeholder:text-slate-400"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                    title="Clear search"
                  >
                    <FiX className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Quick Actions: Popular / Offers */}
              <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200/80 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setQuickFilter('all')}
                  className={`px-3 py-2 rounded-lg transition-colors cursor-pointer ${
                    quickFilter === 'all'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setQuickFilter(quickFilter === 'popular' ? 'all' : 'popular')}
                  className={`px-3 py-2 rounded-lg transition-colors cursor-pointer ${
                    quickFilter === 'popular'
                      ? 'bg-amber-500 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Popular
                </button>
                <button
                  type="button"
                  onClick={() => setQuickFilter(quickFilter === 'offers' ? 'all' : 'offers')}
                  className={`px-3 py-2 rounded-lg transition-colors cursor-pointer ${
                    quickFilter === 'offers'
                      ? 'bg-[#16A34A] text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Offers
                </button>
              </div>

              {/* Veg / Non-Veg Switch */}
              <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-bold shrink-0 border border-slate-200/80">
                <button
                  type="button"
                  onClick={() => setFoodTypeFilter('all')}
                  className={`px-3 py-2 rounded-lg transition-colors cursor-pointer ${
                    foodTypeFilter === 'all'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setFoodTypeFilter('veg')}
                  className={`px-3 py-2 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer ${
                    foodTypeFilter === 'veg'
                      ? 'bg-[#16A34A] text-white shadow-2xs'
                      : 'text-emerald-700 hover:bg-emerald-50'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      foodTypeFilter === 'veg' ? 'bg-white' : 'bg-[#16A34A]'
                    }`}
                  />
                  Veg
                </button>
                <button
                  type="button"
                  onClick={() => setFoodTypeFilter('non-veg')}
                  className={`px-3 py-2 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer ${
                    foodTypeFilter === 'non-veg'
                      ? 'bg-rose-600 text-white shadow-2xs'
                      : 'text-rose-700 hover:bg-rose-50'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      foodTypeFilter === 'non-veg' ? 'bg-white' : 'bg-rose-600'
                    }`}
                  />
                  Non-Veg
                </button>
              </div>
            </div>

            {/* Category Pills */}
            <div className="flex items-center gap-2 overflow-x-auto scrollbar-none no-scrollbar">
              <button
                type="button"
                onClick={() => setActiveCategory('ALL')}
                className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                  activeCategory === 'ALL'
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                All Items ({menuItems.length})
              </button>

              {categories.map((cat) => (
                <button
                  key={cat._id}
                  type="button"
                  onClick={() => setActiveCategory(cat._id)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                    activeCategory === cat._id
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {cat.categoryName}
                </button>
              ))}
            </div>
          </div>

          {/* Menu Body */}
          <div className="flex-1 min-h-0 lg:overflow-y-auto p-4 sm:p-5 space-y-4 bg-slate-50/50">
            {!searchQuery &&
              activeCategory === 'ALL' &&
              quickFilter === 'all' &&
              popularItems.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <MdLocalFireDepartment className="w-4 h-4 text-amber-500" />
                    <h2 className="font-extrabold text-xs text-slate-800 uppercase tracking-wider">
                      Popular Items
                    </h2>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5">
                    {popularItems.map((item) => {
                      const qty = cartQuantityMap.get(item._id) || 0;
                      return (
                        <button
                          key={`quick-${item._id}`}
                          type="button"
                          onClick={() => handleAddItem(item)}
                          className="p-3 bg-white rounded-xl border border-slate-200 hover:border-[#16A34A] text-left transition-colors flex flex-col justify-between cursor-pointer active:scale-[0.98]"
                        >
                          <span className="font-bold text-xs text-slate-800 line-clamp-1">
                            {item.itemName}
                          </span>
                          <div className="flex items-center justify-between mt-1.5 text-xs">
                            <span className="font-extrabold text-slate-900">
                              {formatCurrency(item.sellingPrice || item.price || 0)}
                            </span>
                            {qty > 0 && (
                              <span className="w-5 h-5 rounded-full bg-[#16A34A] text-white text-[10px] font-bold flex items-center justify-center">
                                {qty}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

            {loading ? (
              <div className="flex flex-col items-center justify-center h-64 text-slate-400 text-xs font-semibold space-y-2">
                <div className="w-6 h-6 border-2 border-slate-300 border-t-[#16A34A] rounded-full animate-spin" />
                <span>Loading live restaurant menu...</span>
              </div>
            ) : filteredMenuItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-64 bg-white rounded-2xl border border-dashed border-slate-200 text-center p-6">
                <p className="text-slate-800 font-bold text-sm">No menu items found</p>
                <p className="text-slate-400 text-xs mt-1 max-w-xs">
                  Try clearing your search query or switching category and filters.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3.5">
                {filteredMenuItems.map((item) => (
                  <PosMenuCard
                    key={item._id}
                    item={item}
                    quantity={cartQuantityMap.get(item._id) || 0}
                    onAdd={handleAddItem}
                    onUpdateQuantity={(newQty) => handleSetQuantityByItemId(item, newQty)}
                  />
                ))}
              </div>
            )}
          </div>
        </section>

        {/* RIGHT (30%): Order Cart (Table, Optional Customer, Items, Notes, Generate Order) */}
        <aside className="w-full lg:w-[32%] xl:w-[30%] bg-white flex flex-col min-h-0 lg:h-full lg:overflow-hidden">
          {/* Table Selection & Optional Customer */}
          <div className="p-3.5 border-b border-slate-200 bg-white space-y-2.5 shrink-0">
            <PosTableSelector
              tables={tables}
              selectedTableId={selectedTableId}
              onSelectTable={setSelectedTableId}
            />

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Customer Name (Optional)"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full text-xs px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A] focus:bg-white"
              />
              <input
                type="tel"
                placeholder="Phone (Optional)"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="w-full text-xs px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A] focus:bg-white"
              />
            </div>
          </div>

          {/* Order Items List */}
          <div className="flex-1 min-h-[140px] lg:overflow-y-auto p-3.5 space-y-2 bg-white">
            <div className="flex items-center justify-between pb-1.5 border-b border-slate-100">
              <span className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                Order Items ({totalCartCount})
              </span>
              {cartItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCartItems([])}
                  className="text-xs font-bold text-rose-600 hover:text-rose-700 cursor-pointer"
                >
                  Clear All
                </button>
              )}
            </div>

            {cartItems.length === 0 ? (
              <div className="py-12 text-center text-slate-400 space-y-1.5">
                <p className="text-xs font-bold text-slate-600">Order cart is empty</p>
                <p className="text-[11px] max-w-xs mx-auto text-slate-400">
                  Select a table and tap menu items on the left to add them.
                </p>
              </div>
            ) : (
              cartItems.map((item, idx) => (
                <PosOrderItem
                  key={`${item.itemId || item.menuItemId}-${idx}`}
                  item={item}
                  index={idx}
                  onUpdateQuantity={handleUpdateQuantity}
                  onUpdateNotes={handleUpdateItemNotes}
                  onRemove={handleRemoveItem}
                />
              ))
            )}
          </div>

          {/* Notes, Order Summary & Generate Order */}
          <div className="p-3.5 border-t border-slate-200 space-y-3 bg-slate-50/70 shrink-0 text-xs">
            <input
              type="text"
              placeholder="Order / kitchen notes (optional)..."
              value={orderNotes}
              onChange={(e) => setOrderNotes(e.target.value)}
              className="w-full text-xs px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
            />

            <div className="space-y-1 pt-1 border-t border-slate-200 text-[11px]">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-bold text-slate-900 font-mono">
                  {formatCurrency(calculations.subtotal)}
                </span>
              </div>

              {calculations.itemDiscounts > 0 && (
                <div className="flex justify-between text-[#16A34A] font-bold">
                  <span>Item Discounts</span>
                  <span className="font-mono">-{formatCurrency(calculations.itemDiscounts)}</span>
                </div>
              )}

              {calculations.serviceChargeAmount > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>
                    Service Charge
                    {calculations.serviceChargeType === 'percentage' && calculations.serviceChargeValue > 0
                      ? ` (${calculations.serviceChargeValue}%)`
                      : ''}
                  </span>
                  <span className="font-bold text-slate-900 font-mono">
                    {formatCurrency(calculations.serviceChargeAmount)}
                  </span>
                </div>
              )}

              {calculations.gstAmount > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>GST ({calculations.gstRate}%)</span>
                  <span className="font-bold text-slate-900 font-mono">
                    {formatCurrency(calculations.gstAmount)}
                  </span>
                </div>
              )}

              <div className="flex justify-between items-baseline pt-2 mt-1 border-t border-slate-300">
                <span className="text-xs font-black uppercase text-slate-800 tracking-wider">
                  Estimated Total
                </span>
                <span className="text-2xl font-black text-slate-900 tracking-tight font-mono">
                  {formatCurrency(calculations.grandTotal)}
                </span>
              </div>
            </div>

            <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-slate-200 cursor-pointer select-none">
              <span className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <input
                  type="checkbox"
                  checked={generateKitchenSlip}
                  onChange={(e) => setGenerateKitchenSlip(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 accent-[#16A34A] cursor-pointer"
                />
                <FiPrinter className="w-3.5 h-3.5 text-amber-600" />
                <span>Generate Kitchen Slip</span>
              </span>
              <span className="text-[10px] font-semibold text-slate-400">80mm KOT</span>
            </label>

            <button
              type="button"
              disabled={submitting || cartItems.length === 0}
              onClick={handleGenerateOrder}
              className="w-full py-3.5 px-4 rounded-xl bg-[#16A34A] hover:bg-[#15803d] text-white font-black text-sm flex items-center justify-center gap-2 transition-colors active:scale-[0.99] disabled:opacity-50 cursor-pointer"
              title="Generate Order (Ctrl+B)"
            >
              <FiCheckCircle className="w-4 h-4" />
              <span>{submitting ? 'Generating Order...' : 'Generate Order'}</span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default ManualBilling;
