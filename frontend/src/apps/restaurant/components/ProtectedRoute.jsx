import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Loader } from '../../../shared/components/Loader';
import { restaurantPath } from '../../../shared/utils/appPaths';

export const ProtectedRoute = ({ children, requireRestaurant = true }) => {
  const { isAuthenticated, hasRestaurant, loading, restaurant } = useAuth();
  const location = useLocation();

  if (loading) {
    return <Loader fullScreen message="Verifying session..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to={restaurantPath('/login')} state={{ from: location }} replace />;
  }

  // If user is logged in but hasn't onboarded their restaurant yet
  if (requireRestaurant && !hasRestaurant) {
    return <Navigate to={restaurantPath('/onboarding')} replace />;
  }

  // Subscription verification
  // If subscription/trial has expired or access revoked, lock operations and redirect to /subscription
  const sub = restaurant?.subscription;
  if (sub) {
    const isLocked = sub.canAccessFeatures === false || sub.status === 'expired';
    const subBasePath = restaurantPath('/subscription');

    if (isLocked && !location.pathname.startsWith(subBasePath)) {
      return <Navigate to={subBasePath} replace />;
    }
  }

  return children;
};
