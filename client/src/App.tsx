import { useEffect } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth, registerTokenGetter } from './context/AuthContext';
import { ToastProvider } from './components/ui/Toast';
import { SiteHeader } from './components/common/SiteHeader';
import { SiteFooter } from './components/common/SiteFooter';
import { LoadingState } from './components/common/LoadingState';
import { useNotificationsRealtime } from './hooks/useNotificationsRealtime';
import { AppRouter } from './router';

/**
 * Inner component: has access to AuthContext.
 * Registers the token getter for the axios interceptor and handles
 * the auth:logout event emitted when a token refresh fails.
 */
function AppInner() {
  const { accessToken, clearSession, loading } = useAuth();
  useNotificationsRealtime();

  // Keep the axios interceptor's token getter in sync
  useEffect(() => {
    registerTokenGetter(() => accessToken);
  }, [accessToken]);

  // Global logout event (emitted by axios interceptor on failed refresh)
  useEffect(() => {
    function handleLogout() { clearSession(); }
    window.addEventListener('auth:logout', handleLogout);
    return () => window.removeEventListener('auth:logout', handleLogout);
  }, [clearSession]);

  // Show a full-screen spinner only during the initial session restore
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingState label="Restoring session…" />
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen">
      <SiteHeader />
      <main id="main-content" className="flex-1">
        <AppRouter />
      </main>
      <SiteFooter />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ToastProvider>
          <AppInner />
        </ToastProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
