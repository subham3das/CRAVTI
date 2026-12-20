import { useAdminAuth } from '../contexts/AdminAuthContext';
import { PageLoader } from './PageLoader';
import { NotFoundPage } from '../../../shared/components/NotFoundPage';

const NON_ADMIN_ROLES = new Set([
  'restaurant_owner',
  'restaurant_manager',
  'restaurant_staff',
  'cashier',
  'waiter',
  'chef',
  'customer',
]);

export const AdminProtectedRoute = ({ children }) => {
  const { isAuthenticated, admin, loading } = useAdminAuth();

  if (loading) {
    return <PageLoader message="Verifying admin credentials..." />;
  }

  const role = String(admin?.role || '').toLowerCase();
  const isPlatformAdmin = isAuthenticated && admin && !NON_ADMIN_ROLES.has(role);

  if (!isPlatformAdmin) {
    return <NotFoundPage homePath="/" homeLabel="Go Home" />;
  }

  return <div data-app-scope="admin">{children}</div>;
};

