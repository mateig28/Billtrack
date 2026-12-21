import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function FullPageLoading() {
  return <div className="min-h-dvh bg-bg" aria-busy="true" aria-label="Loading" />;
}

// Signed-out visitors go to the landing page; new accounts finish onboarding first.
export function ProtectedRoute({ children, allowIncompleteOnboarding = false }: { children: React.ReactNode; allowIncompleteOnboarding?: boolean }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <FullPageLoading />;
  if (!user) return <Navigate to="/welcome" replace state={{ from: location.pathname }} />;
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
