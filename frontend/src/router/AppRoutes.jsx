import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { DashboardLayout } from '../apps/restaurant/layouts/DashboardLayout';
import { ProtectedRoute } from '../apps/restaurant/components/ProtectedRoute';
import { Loader } from '../shared/components/Loader';
import { isDesktopApp } from '../offline';
import { restaurantPath } from '../shared/utils/appPaths';

// Lazy-loaded Restaurant & Customer route components
const Dashboard = lazy(() => import('../apps/restaurant/pages/Dashboard').then((m) => ({ default: m.Dashboard })));
const Orders = lazy(() => import('../apps/restaurant/pages/Orders').then((m) => ({ default: m.Orders })));
const ManualBilling = lazy(() =>
  import('../apps/restaurant/pages/ManualBilling').then((m) => ({ default: m.ManualBilling }))
);
const Menu = lazy(() => import('../apps/restaurant/pages/Menu').then((m) => ({ default: m.Menu })));
const Categories = lazy(() => import('../apps/restaurant/pages/Categories').then((m) => ({ default: m.Categories })));
const Tables = lazy(() => import('../apps/restaurant/pages/Tables').then((m) => ({ default: m.Tables })));
const QRCodes = lazy(() => import('../apps/restaurant/pages/QRCodes').then((m) => ({ default: m.QRCodes })));
const Reports = lazy(() => import('../apps/restaurant/pages/Reports').then((m) => ({ default: m.Reports })));
const RestaurantProfile = lazy(() =>
  import('../apps/restaurant/pages/RestaurantProfile').then((m) => ({ default: m.RestaurantProfile }))
);
const Settings = lazy(() => import('../apps/restaurant/pages/Settings').then((m) => ({ default: m.Settings })));
const Subscription = lazy(() => import('../apps/restaurant/pages/Subscription').then((m) => ({ default: m.Subscription })));
const SubscriptionInvoices = lazy(() =>
  import('../apps/restaurant/pages/SubscriptionInvoices').then((m) => ({ default: m.SubscriptionInvoices }))
);
const SubscriptionCheckout = lazy(() =>
  import('../apps/restaurant/pages/SubscriptionCheckout').then((m) => ({ default: m.SubscriptionCheckout }))
);
const Support = lazy(() => import('../apps/restaurant/pages/Support').then((m) => ({ default: m.Support })));
const Login = lazy(() => import('../apps/restaurant/pages/Login').then((m) => ({ default: m.Login })));
const Signup = lazy(() => import('../apps/restaurant/pages/Signup').then((m) => ({ default: m.Signup })));
const Onboarding = lazy(() => import('../apps/restaurant/pages/Onboarding').then((m) => ({ default: m.Onboarding })));
const CustomerMenu = lazy(() => import('../apps/customer/pages/CustomerMenu').then((m) => ({ default: m.CustomerMenu })));
const CustomerOrderTrack = lazy(() =>
  import('../apps/customer/pages/CustomerOrderTrack').then((m) => ({ default: m.CustomerOrderTrack }))
);

// Lazy-loaded Web Panels (unused on Electron Desktop)
const PublicRoutes = lazy(() => import('../apps/public/PublicRoutes'));
const AdminPanelApp = lazy(() => import('../apps/admin/AdminPanelApp'));

const renderCustomerRoutes = () => (
  <>
    <Route path="/menu/:restaurantSlug/:tableId" element={<CustomerMenu />} />
    <Route path="/menu/:restaurantSlug/:tableId/:qrToken" element={<CustomerMenu />} />
    <Route path="/menu/:restaurantSlug" element={<CustomerMenu />} />
    <Route path="/menu/track/:orderId" element={<CustomerOrderTrack />} />
    <Route path="/order/:restaurantSlug/:tableNumber" element={<CustomerMenu />} />
    <Route path="/order/:restaurantSlug/:tableNumber/:qrToken" element={<CustomerMenu />} />
    <Route path="/order/:restaurantSlug" element={<CustomerMenu />} />
    <Route path="/order/track/:orderId" element={<CustomerOrderTrack />} />
  </>
);

const renderRestaurantChildRoutes = () => (
  <>
    <Route index element={<Dashboard />} />
    <Route path="orders" element={<Orders />} />
    <Route path="billing/manual" element={<ManualBilling />} />
    <Route path="billing/manual/:orderId" element={<ManualBilling />} />
    <Route path="menu" element={<Menu />} />
    <Route path="categories" element={<Categories />} />
    <Route path="tables" element={<Tables />} />
    <Route path="qr-codes" element={<QRCodes />} />
    <Route path="reports" element={<Reports />} />
    <Route path="payments" element={<Navigate to={restaurantPath('/reports?tab=finance')} replace />} />
    <Route path="finance" element={<Navigate to={restaurantPath('/reports?tab=finance')} replace />} />
    <Route path="analytics" element={<Navigate to={restaurantPath('/reports?tab=analytics')} replace />} />
    <Route path="profile" element={<RestaurantProfile />} />
    <Route path="settings" element={<Settings />} />
    <Route path="subscription" element={<Subscription />} />
    <Route path="subscription/checkout" element={<SubscriptionCheckout />} />
    <Route path="subscription/invoices" element={<SubscriptionInvoices />} />
    <Route path="support" element={<Support />} />
  </>
);

export const AppRoutes = () => {
  if (isDesktopApp()) {
    return (
      <Suspense fallback={<Loader fullScreen message="Loading page..." />}>
        <Routes>
          {renderCustomerRoutes()}
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route
            path="/onboarding"
            element={
              <ProtectedRoute requireRestaurant={false}>
                <Onboarding />
              </ProtectedRoute>
            }
          />
          <Route
            path="/"
            element={
              <ProtectedRoute requireRestaurant={true}>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            {renderRestaurantChildRoutes()}
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    );
  }

  return (
    <Suspense fallback={<Loader fullScreen message="Loading page..." />}>
      <Routes>
        {renderCustomerRoutes()}

        {/* Restaurant Panel (/restaurant/*) */}
        <Route path="/restaurant/login" element={<Login />} />
        <Route path="/restaurant/signup" element={<Signup />} />
        <Route
          path="/restaurant/onboarding"
          element={
            <ProtectedRoute requireRestaurant={false}>
              <Onboarding />
            </ProtectedRoute>
          }
        />
        <Route
          path="/restaurant"
          element={
            <ProtectedRoute requireRestaurant={true}>
              <DashboardLayout />
            </ProtectedRoute>
          }
        >
          {renderRestaurantChildRoutes()}
        </Route>
        <Route path="/restaurant/*" element={<Navigate to="/restaurant" replace />} />

        {/* Admin Panel (/admin/*) */}
        <Route path="/admin/*" element={<AdminPanelApp />} />

        {/* Public Marketing & Legal Website (/) */}
        <Route path="/*" element={<PublicRoutes />} />
      </Routes>
    </Suspense>
  );
};
