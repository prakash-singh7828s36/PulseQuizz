import { Navigate, useLocation } from 'react-router-dom';
import { getDashboardPathByRole, useAuth } from '../../context/AuthContext';
import { GlassCard } from '../common/GlassCard';
import { PulseLogo } from '../common/PulseLogo';

export function ProtectedRoute({ allowedRoles, children }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="pulse-ambient-canvas min-h-screen flex items-center justify-center p-4">
        <GlassCard padding="lg" className="w-full max-w-sm text-center space-y-4">
          <div className="flex justify-center">
            <PulseLogo size="sm" />
          </div>
          <p className="text-sm font-medium text-slate-700">
            Verifying your session...
          </p>
        </GlassCard>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getDashboardPathByRole(user.role)} replace />;
  }

  return children;
}
