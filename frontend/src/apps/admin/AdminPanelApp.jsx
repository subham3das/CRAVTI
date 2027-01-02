import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AdminAuthProvider } from './contexts/AdminAuthContext';
import { AdminLayout } from './layouts/AdminLayout';
import { AdminProtectedRoute } from './components/AdminProtectedRoute';
import { PageLoader } from './components/PageLoader';
import { NotFoundPage } from '../../shared/components/NotFoundPage';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Restaurants = lazy(() => import('./pages/Restaurants'));
const Subscriptions = lazy(() => import('./pages/Subscriptions'));
const SubscriptionInvoices = lazy(() => import('./pages/SubscriptionInvoices'));
const Payments = lazy(() => import('./pages/Payments'));
const Support = lazy(() => import('./pages/Support'));
const Announcements = lazy(() => import('./pages/Announcements'));
const SystemHealth = lazy(() => import('./pages/SystemHealth'));
const Admins = lazy(() => import('./pages/Admins'));
const Settings = lazy(() => import('./pages/Settings'));
const Login = lazy(() => import('./pages/Login'));

export const AdminPanelApp = () => {
  return (
    <AdminAuthProvider>
      <Suspense fallback={<PageLoader message="Loading admin console..." />}>
        <Routes>
          <Route path="login" element={<Login />} />

          <Route
            path="/"
            element={
              <AdminProtectedRoute>
                <AdminLayout />
              </AdminProtectedRoute>
            }
          >
            <Route index element={<Dashboard />} />
            <Route path="restaurants" element={<Restaurants />} />
            <Route path="restaurants/:restaurantId" element={<Restaurants />} />
            <Route path="subscriptions" element={<Subscriptions />} />
            <Route path="invoices" element={<SubscriptionInvoices />} />
            <Route path="payments" element={<Payments />} />
            <Route path="support" element={<Support />} />
            <Route path="announcements" element={<Announcements />} />
            <Route path="health" element={<SystemHealth />} />
            <Route path="admins" element={<Admins />} />
            <Route path="settings" element={<Settings />} />

            {/* Legacy redirects under /admin */}
            <Route path="verification" element={<Navigate to="/admin/restaurants?status=pending" replace />} />
            <Route path="revenue" element={<Navigate to="/admin/subscriptions" replace />} />
            <Route path="finance" element={<Navigate to="/admin/payments" replace />} />
            <Route path="billing" element={<Navigate to="/admin/invoices" replace />} />
            <Route path="orders" element={<Navigate to="/admin/payments" replace />} />
            <Route path="analytics" element={<Navigate to="/admin" replace />} />
            <Route path="activity-logs" element={<Navigate to="/admin" replace />} />
            <Route path="security" element={<Navigate to="/admin/health" replace />} />
            <Route path="backup" element={<Navigate to="/admin/health" replace />} />
            <Route path="feature-flags" element={<Navigate to="/admin/settings" replace />} />
            <Route path="export" element={<Navigate to="/admin/restaurants" replace />} />
            <Route path="profile" element={<Navigate to="/admin/admins" replace />} />
          </Route>

          <Route path="*" element={<NotFoundPage homePath="/" homeLabel="Go Home" />} />
        </Routes>
      </Suspense>
    </AdminAuthProvider>
  );
};

export default AdminPanelApp;
