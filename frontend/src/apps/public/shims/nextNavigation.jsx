import { useLocation, useNavigate, useParams } from 'react-router-dom';

export const usePathname = () => {
  return useLocation().pathname;
};

export const useRouter = () => {
  const navigate = useNavigate();
  return {
    push: (to) => navigate(to),
    replace: (to) => navigate(to, { replace: true }),
    back: () => navigate(-1),
    prefetch: () => {},
  };
};

export const notFound = () => {
  throw new Error('NOT_FOUND');
};

export { useParams };
