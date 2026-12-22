import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { needsAgeCheck } from '../lib/age';

function FullPageLoading() {
  return <div className="min-h-dvh bg-bg" aria-busy="true" aria-label="Loading" />;
}

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowIncompleteOnboarding?: boolean;
  /** Only the age check itself. */
  allowUnconfirmed?: boolean;
}

// Signed-out visitors go to the landing page; then age check (once), then onboarding.
export function ProtectedRoute({ children, allowIncompleteOnboarding = false, allowUnconfirmed = false }: ProtectedRouteProps) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <FullPageLoading />;
  if (!user) return <Navigate to="/welcome" replace state={{ from: location.pathname }} />;
  if (!allowUnconfirmed && needsAgeCheck(user)) return <Navigate to="/confirm-age" replace />;
  if (!user.onboardingCompleted && !allowIncompleteOnboarding) return <Navigate to="/onboarding" replace />;
  return <>{children}</>;
}

// Login, sign-up and the landing page: signed-in users go straight to Home.
export function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return <FullPageLoading />;
  if (user) return <Navigate to={user.onboardingCompleted ? '/' : '/onboarding'} replace />;
  return <>{children}</>;
}
