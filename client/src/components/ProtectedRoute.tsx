import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { needsAgeCheck } from '../lib/age';
import { Button } from './ui/button';

function FullPageLoading() {
  return <div className="min-h-dvh bg-bg" aria-busy="true" aria-label="Loading" />;
}

function Unreachable({ onRetry }: { onRetry: () => void }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-bg p-6">
      <div className="flex max-w-sm flex-col items-center gap-3 text-center">
        <h1 className="font-display-tight text-2xl text-text">Can’t reach Vireo</h1>
        <p className="text-sm text-text-2">You’re still signed in and nothing is lost. Check your connection and try again.</p>
        <Button onClick={onRetry}>Try again</Button>
      </div>
    </main>
  );
}

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowIncompleteOnboarding?: boolean;
  /** Only the age check itself. */
  allowUnconfirmed?: boolean;
}

// Signed-out visitors go to the landing page; then age check (once), then onboarding.
export function ProtectedRoute({ children, allowIncompleteOnboarding = false, allowUnconfirmed = false }: ProtectedRouteProps) {
  const { user, isLoading, isUnreachable, retrySession } = useAuth();
  const location = useLocation();

  if (isLoading) return <FullPageLoading />;
  if (!user && isUnreachable) return <Unreachable onRetry={retrySession} />;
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
