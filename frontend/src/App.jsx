import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './apps/restaurant/context/AuthContext';
import { SettingsProvider } from './apps/restaurant/context/SettingsContext';
import { AppRoutes } from './router/AppRoutes';
import { ErrorBoundary } from './shared/components/ErrorBoundary';
import { GlobalSyncWatcher } from './apps/restaurant/components/GlobalSyncWatcher';
import { BackendHealthWatcher } from './apps/restaurant/components/BackendHealthWatcher';
import { OfflineSetupOverlay } from './apps/restaurant/components/offline/OfflineSetupOverlay';

export function App() {
  return (
    <BrowserRouter>
      <ErrorBoundary>
        <BackendHealthWatcher />
        <AuthProvider>
          <SettingsProvider>
            <GlobalSyncWatcher />
            <OfflineSetupOverlay />
            <AppRoutes />
          </SettingsProvider>
          <Toaster
            position="top-right"
            toastOptions={{
              duration: 3000,
              style: {
                background: '#FFFFFF',
                color: '#0F172A',
                border: '1px solid #E2E8F0',
                borderRadius: '0.75rem',
                fontSize: '0.875rem',
                boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.05), 0 2px 4px -2px rgb(0 0 0 / 0.05)',
              },
              success: {
                iconTheme: {
                  primary: '#16A34A',
                  secondary: '#FFFFFF',
                },
              },
              error: {
                iconTheme: {
                  primary: '#EF4444',
                  secondary: '#FFFFFF',
                },
              },
            }}
          />
        </AuthProvider>
      </ErrorBoundary>
    </BrowserRouter>
  );
}

export default App;

