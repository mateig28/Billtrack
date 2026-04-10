import { NavLink, Outlet } from 'react-router-dom';
import { LayoutDashboard, ArrowLeftRight, PieChart, Target, Settings, BarChart2 } from 'lucide-react';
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
          Dashboard
        </NavLink>

        <NavLink to="/transactions" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
          <ArrowLeftRight />
          Tranzacții
        </NavLink>

        <NavLink to="/budgets" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
          <PieChart />
          Bugete
        </NavLink>

        <NavLink to="/goals" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
          <Target />
          Goals
        </NavLink>

        <NavLink to="/reports" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
          <BarChart2 />
          Rapoarte
        </NavLink>

        {isAdmin && (
          <NavLink to="/admin" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <Settings />
            Admin
          </NavLink>
        )}
      </nav>
    </div>
  );
}
