import { NavLink, Outlet } from 'react-router-dom';
import { LayoutDashboard, ArrowLeftRight, PiggyBank, Settings, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { FAB } from './FAB';

export function Layout() {
  const { isAdmin } = useAuth();

  return (
    <div className="app-layout">
      <div className="page-content">
        <Outlet />
      </div>

      <FAB />

      <nav className="bottom-nav">
        <NavLink to="/" end className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
          <LayoutDashboard />
          Home
        </NavLink>

        <NavLink to="/transactions" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
          <ArrowLeftRight />
          Activity
        </NavLink>

        <NavLink to="/savings" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
          <PiggyBank />
          Savings
        </NavLink>

        {isAdmin ? (
          <NavLink to="/admin" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <ShieldCheck />
            Admin
          </NavLink>
        ) : (
          <NavLink to="/settings" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <Settings />
            Settings
          </NavLink>
        )}
      </nav>
    </div>
  );
}
