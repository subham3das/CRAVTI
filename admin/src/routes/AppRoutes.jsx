import { Routes, Route, Navigate } from 'react-router-dom';
import { AdminLayout } from '../layouts/AdminLayout';
import { AdminProtectedRoute } from '../components/AdminProtectedRoute';

import Dashboard from '../pages/Dashboard';
import Restaurants from '../pages/Restaurants';
import Subscriptions from '../pages/Subscriptions';
import Payments from '../pages/Payments';
import Support from '../pages/Support';
import Announcements from '../pages/Announcements';
import SystemHealth from '../pages/SystemHealth';
import Admins from '../pages/Admins';
import Settings from '../pages/Settings';
import Login from '../pages/Login';

export const AppRoutes = () => {
  return (
    <Routes>
      {/* Public Login Route */}
      <Route path="/login" element={<Login />} />

      {/* Protected Admin Console Routes */}
      <Route
        path="/"
        element={
          <AdminProtectedRoute>
            <AdminLayout />
          </AdminProtectedRoute>
        }
      >
        {/* Exactly 9 SaaS Platform Administration Views */}
        <Route index element={<Dashboard />} />
        <Route path="restaurants" element={<Restaurants />} />
        <Route path="restaurants/:restaurantId" element={<Restaurants />} />
        <Route path="subscriptions" element={<Subscriptions />} />
        <Route path="payments" element={<Payments />} />
        <Route path="support" element={<Support />} />
        <Route path="announcements" element={<Announcements />} />
        <Route path="health" element={<SystemHealth />} />
        <Route path="admins" element={<Admins />} />
        <Route path="settings" element={<Settings />} />

        {/* Legacy Safe Redirects to prevent broken links */}
        <Route path="verification" element={<Navigate to="/restaurants?status=pending" replace />} />
        <Route path="revenue" element={<Navigate to="/subscriptions" replace />} />
        <Route path="finance" element={<Navigate to="/payments" replace />} />
        <Route path="settlements" element={<Navigate to="/payments" replace />} />
        <Route path="billing" element={<Navigate to="/subscriptions" replace />} />
        <Route path="orders" element={<Navigate to="/payments" replace />} />
        <Route path="analytics" element={<Navigate to="/" replace />} />
        <Route path="activity-logs" element={<Navigate to="/" replace />} />
        <Route path="security" element={<Navigate to="/health" replace />} />
        <Route path="backup" element={<Navigate to="/health" replace />} />
        <Route path="feature-flags" element={<Navigate to="/settings" replace />} />
        <Route path="export" element={<Navigate to="/restaurants" replace />} />
        <Route path="profile" element={<Navigate to="/admins" replace />} />
      </Route>

      {/* Global Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};
export default AppRoutes;
