import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ProtectedRoute, PublicOnlyRoute } from './components/ProtectedRoute';
import { RouteError } from './components/RouteError';
import { Logo } from './components/ui/logo';

// Route-level code splitting: each page is its own chunk. The signed-in shell too, so the landing page stays light.
const Layout = lazy(() => import('./components/Layout').then((m) => ({ default: m.Layout })));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const TransactionsPage = lazy(() => import('./pages/TransactionsPage').then((m) => ({ default: m.TransactionsPage })));
const SavingsPage = lazy(() => import('./pages/SavingsPage').then((m) => ({ default: m.SavingsPage })));
const BudgetsPage = lazy(() => import('./pages/BudgetsPage').then((m) => ({ default: m.BudgetsPage })));
const ReportsPage = lazy(() => import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const DevUiPage = lazy(() => import('./pages/DevUiPage'));
const WelcomePage = lazy(() => import('./pages/WelcomePage'));
const SignupPage = lazy(() => import('./pages/SignupPage'));
const ConfirmAgePage = lazy(() => import('./pages/ConfirmAgePage'));
const OnboardingPage = lazy(() => import('./pages/OnboardingPage'));
const ImportPage = lazy(() => import('./pages/ImportPage'));
const SnapPage = lazy(() => import('./pages/SnapPage'));
const FuturePage = lazy(() => import('./pages/FuturePage'));
const WishlistPage = lazy(() => import('./pages/WishlistPage'));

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
                  <Route path="/activity" element={<TransactionsPage />} />
                  <Route path="/future" element={<FuturePage />} />
                  <Route path="/wishlist" element={<WishlistPage />} />
                  <Route path="/import" element={<ImportPage />} />
                  <Route path="/snap" element={<SnapPage />} />
                  <Route path="/budgets" element={<BudgetsPage />} />
                  <Route path="/goals" element={<SavingsPage />} />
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
