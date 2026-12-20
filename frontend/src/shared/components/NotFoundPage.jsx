import { Link } from 'react-router-dom';

export const NotFoundPage = ({ homePath = '/', homeLabel = 'Go Home' }) => {
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center px-4">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-xs space-y-4">
        <p className="text-xs font-extrabold tracking-widest uppercase text-slate-400">404</p>
        <h1 className="text-2xl font-extrabold text-slate-900">Page Not Found</h1>
        <p className="text-xs text-slate-500 leading-relaxed">
          The page you requested does not exist or is unavailable.
        </p>
        <div className="pt-2">
          <Link
            to={homePath}
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold transition-colors"
          >
            {homeLabel}
          </Link>
        </div>
      </div>
    </div>
  );
};

export default NotFoundPage;
