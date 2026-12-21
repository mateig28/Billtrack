import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Camera, FileUp, Heart, Sparkles } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ProtectedRoute, PublicOnlyRoute } from './components/ProtectedRoute';
import { Layout } from './components/Layout';

// Route-level code splitting: each page is its own chunk.
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const TransactionsPage = lazy(() => import('./pages/TransactionsPage').then((m) => ({ default: m.TransactionsPage })));
const SavingsPage = lazy(() => import('./pages/SavingsPage').then((m) => ({ default: m.SavingsPage })));
const BudgetsPage = lazy(() => import('./pages/BudgetsPage').then((m) => ({ default: m.BudgetsPage })));
const ReportsPage = lazy(() => import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const ComingSoonPage = lazy(() => import('./pages/ComingSoonPage'));
const DevUiPage = lazy(() => import('./pages/DevUiPage'));
const WelcomePage = lazy(() => import('./pages/WelcomePage'));
const SignupPage = lazy(() => import('./pages/SignupPage'));
const OnboardingPage = lazy(() => import('./pages/OnboardingPage'));

function AdminRoute({ children }: { children: ReactNode }) {
  const { isAdmin } = useAuth();
  if (!isAdmin) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function FullPageFallback() {
  return <div className="min-h-dvh bg-bg" aria-busy="true" />;
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Suspense fallback={<FullPageFallback />}>
            <Routes>
              <Route path="/welcome" element={<PublicOnlyRoute><WelcomePage /></PublicOnlyRoute>} />
              <Route path="/login" element={<PublicOnlyRoute><LoginPage /></PublicOnlyRoute>} />
              <Route path="/signup" element={<PublicOnlyRoute><SignupPage /></PublicOnlyRoute>} />
              <Route
                path="/onboarding"
                element={
                  <ProtectedRoute allowIncompleteOnboarding>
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
                <Route
                  path="/future"
                  element={
                    <ComingSoonPage
                      eyebrow="Future you"
                      title="Meet you at 25"
                      icon={Sparkles}
                      pitch="See where today's habits take you, play with what-ifs, and chat with the future version of you."
                    />
                  }
                />
                <Route
                  path="/wishlist"
                  element={
                    <ComingSoonPage
                      eyebrow="Impulse Guard"
                      title="Wishlist"
                      icon={Heart}
                      pitch="Park the things you want for 48 hours. If you still want them after, go for it. If not, that's money that stays with you."
                    />
                  }
                />
                <Route
                  path="/import"
                  element={
                    <ComingSoonPage
                      eyebrow="Smart input"
                      title="Import a statement"
                      icon={FileUp}
                      pitch="Drop in a CSV from your bank app. We sort every line into the right category, skip duplicates and leave out transfers."
                    />
                  }
                />
                <Route
                  path="/snap"
                  element={
                    <ComingSoonPage
                      eyebrow="Smart input"
                      title="Snap & Track"
                      icon={Camera}
                      pitch="Take a photo of a receipt or a banking screenshot and we turn it into transactions in seconds."
                    />
                  }
                />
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

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
