import { useAuth } from '../context/AuthContext';

export function DashboardPage() {
  const { user, logout } = useAuth();

  return (
    <div className="container">
      <div className="page-header">
        <h1 className="page-title">Dashboard</h1>
        <button className="btn-ghost" onClick={logout} style={{ fontSize: 13 }}>
          Ieșire
        </button>
      </div>

      <div className="placeholder-page">
        <div className="placeholder-page-icon">📊</div>
        <h2>Bună, {user?.username}!</h2>
        <p>Dashboard-ul vine în Faza 3.</p>
        <p style={{ marginTop: 4, fontSize: 12, color: 'var(--text-3)' }}>
          Grafice, sumar lunar, comparații.
        </p>
      </div>
    </div>
  );
}
