import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ProtectedRoute, PublicOnlyRoute } from './components/ProtectedRoute';
import { RouteError } from './components/RouteError';
import { Logo } from './components/ui/logo';
import { TOKEN_KEY } from './lib/api';
import { PAGES, preloadPage } from './pages/routes';

// Route-level code splitting: each page is its own chunk. The signed-in shell too, so the landing page stays light.
const loadLayout = () => import('./components/Layout');
const loadWelcome = () => import('./pages/WelcomePage');
const Layout = lazy(() => loadLayout().then((m) => ({ default: m.Layout })));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const DashboardPage = lazy(PAGES['/']);
const ActivityPage = lazy(PAGES['/activity']);
const GoalsPage = lazy(PAGES['/goals']);
const BudgetsPage = lazy(PAGES['/budgets']);
const ReportsPage = lazy(PAGES['/reports']);
const SettingsPage = lazy(PAGES['/settings']);
const AdminPage = lazy(PAGES['/admin']);
const DevUiPage = lazy(() => import('./pages/DevUiPage'));
const WelcomePage = lazy(loadWelcome);
const SignupPage = lazy(() => import('./pages/SignupPage'));
const ConfirmAgePage = lazy(() => import('./pages/ConfirmAgePage'));
const OnboardingPage = lazy(() => import('./pages/OnboardingPage'));
const ImportPage = lazy(PAGES['/import']);
const SnapPage = lazy(PAGES['/snap']);
const FuturePage = lazy(PAGES['/future']);
const FriendsPage = lazy(PAGES['/friends']);
const AddFriendPage = lazy(() => import('./components/friends/AddFriendPage').then((m) => ({ default: m.AddFriendPage })));
const InboxPage = lazy(PAGES['/notifications']);

// Fetch the likely first page while the session is still being checked, instead of after it.
// If this fails, the route asks for it again and shows its own error.
if (localStorage.getItem(TOKEN_KEY)) {
  void loadLayout().catch(() => undefined);
  preloadPage(window.location.pathname);
} else if (window.location.pathname === '/' || window.location.pathname === '/welcome') {
  void loadWelcome().catch(() => undefined);
}

function AdminRoute({ children }: { children: ReactNode }) {
  const { isAdmin } = useAuth();
  if (!isAdmin) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function FullPageFallback() {
  return (
    <div className="grid min-h-dvh place-items-center bg-bg" aria-busy="true" aria-label="Loading">
      <Logo variant="mark" className="h-12 animate-pulse opacity-60" title="Loading Vireo" />
    </div>
  );
}

/** Catches crashes outside the signed-in shell (which has its own, so the navigation survives). */
function AppErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <RouteError resetKey={pathname}>
      {children}
    </RouteError>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <AppErrorBoundary>
            <Suspense fallback={<FullPageFallback />}>
              <Routes>
                <Route path="/welcome" element={<PublicOnlyRoute><WelcomePage /></PublicOnlyRoute>} />
                <Route path="/login" element={<PublicOnlyRoute><LoginPage /></PublicOnlyRoute>} />
                <Route path="/signup" element={<PublicOnlyRoute><SignupPage /></PublicOnlyRoute>} />
                <Route
                  path="/confirm-age"
                  element={
                    <ProtectedRoute allowIncompleteOnboarding allowUnconfirmed>
                      <ConfirmAgePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/onboarding"
                  element={
                    <ProtectedRoute allowIncompleteOnboarding>
                      <OnboardingPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/personalize"
                  element={
                    <ProtectedRoute>
                      <OnboardingPage />
                    </ProtectedRoute>
                  }
                />
                {/* Invite links: works signed out and signed in. */}
                <Route path="/add/:code" element={<AddFriendPage />} />
                {/* Hidden component gallery for QA and screenshots (not in the nav). */}
                <Route path="/dev/ui" element={<DevUiPage />} />

                <Route
                  element={
                    <ProtectedRoute>
                      <Layout />
                    </ProtectedRoute>
                  }
                >
                  <Route path="/" element={<DashboardPage />} />
                  <Route path="/activity" element={<ActivityPage />} />
                  <Route path="/future" element={<FuturePage />} />
                  <Route path="/wishlist" element={<Navigate to="/future?tab=wishlist" replace />} />
                  <Route path="/friends" element={<FriendsPage />} />
                  <Route path="/notifications" element={<InboxPage />} />
                  <Route path="/import" element={<ImportPage />} />
                  <Route path="/snap" element={<SnapPage />} />
                  <Route path="/budgets" element={<BudgetsPage />} />
                  <Route path="/goals" element={<GoalsPage />} />
                  <Route path="/reports" element={<ReportsPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route
                    path="/admin"
                    element={
                      <AdminRoute>
                        <AdminPage />
                      </AdminRoute>
                    }
                  />
                  {/* Old URLs */}
                  <Route path="/transactions" element={<Navigate to="/activity" replace />} />
                  <Route path="/savings" element={<Navigate to="/goals" replace />} />
                </Route>

                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
          </AppErrorBoundary>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
