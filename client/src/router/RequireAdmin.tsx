import { useAuth } from '../context/AuthContext';
import { LoadingState } from '../components/common/LoadingState';
import NotFoundPage from '../pages/NotFoundPage';

export function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) return <LoadingState />;

  // Return NotFound (not Forbidden) for non-admins — prevents route discovery
  if (!user || user.role !== 'ADMIN') return <NotFoundPage />;

  return <>{children}</>;
}
