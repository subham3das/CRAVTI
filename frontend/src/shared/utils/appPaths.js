const isDesktopApp = () => Boolean(typeof window !== 'undefined' && window.cravitiDesktop?.isElectron === true);

export const RESTAURANT_BASE = isDesktopApp() ? '' : '/restaurant';
export const ADMIN_BASE = '/admin';

export const restaurantPath = (subPath = '/') => {
  const clean = !subPath ? '/' : subPath.startsWith('/') ? subPath : `/${subPath}`;
  if (isDesktopApp()) return clean;
  if (clean === '/restaurant' || clean.startsWith('/restaurant/')) return clean;
  return clean === '/' ? '/restaurant' : `/restaurant${clean}`;
};

export const adminPath = (subPath = '/') => {
  const clean = !subPath ? '/' : subPath.startsWith('/') ? subPath : `/${subPath}`;
  if (clean === '/admin' || clean.startsWith('/admin/')) return clean;
  return clean === '/' ? '/admin' : `/admin${clean}`;
};

export const isPublicCustomerPath = (pathname = '') => {
  const lower = String(pathname || '').toLowerCase();
  return lower.startsWith('/order/') || lower.startsWith('/menu/') || lower === '/order' || lower === '/menu';
};

export const isAdminPath = (pathname = '') => {
  const lower = String(pathname || '').toLowerCase();
  return lower === '/admin' || lower.startsWith('/admin/');
};

export const isRestaurantPath = (pathname = '') => {
  if (isDesktopApp()) {
    return !isPublicCustomerPath(pathname);
  }
  const lower = String(pathname || '').toLowerCase();
  return lower === '/restaurant' || lower.startsWith('/restaurant/');
};
