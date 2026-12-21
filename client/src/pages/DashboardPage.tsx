import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  LineChart, Line, Legend,
} from 'recharts';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatMoney, formatMoneyCompact, formatMonth, formatDate, DEFAULT_CURRENCY } from '../lib/format';
import { CategoryIcon, categoryColor } from '../lib/categories';
import type { MonthlySummary, TrendPoint, Transaction, DailyPoint } from '../types';

function fmt(n: number) {
  return formatMoney(n, DEFAULT_CURRENCY, { decimals: 0 });
}

function fmtDate(dateStr: string) {
  return formatDate(dateStr, { day: 'numeric', month: 'short' });
}

// Dark-theme tooltip for Recharts
function DarkTooltip({ active, payload, label }: {
  active?: boolean;
  payload?: { name: string; value: number; color: string }[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: 'var(--surface-2)',
      border: '1px solid var(--border)',
      borderRadius: 8,
      padding: '8px 12px',
      fontSize: 12,
    }}>
      {label && <div style={{ color: 'var(--text-2)', marginBottom: 4 }}>{label}</div>}
      {payload.map((p) => (
        <div key={p.name} style={{ color: p.color, fontWeight: 600 }}>
          {p.name}: {formatMoney(p.value)}
        </div>
      ))}
    </div>
  );
}

type ViewMode = 'day' | 'week' | 'month';

export function DashboardPage() {
  const { logout } = useAuth();
  const now = new Date();

  const [viewMode, setViewMode] = useState<ViewMode>('month');
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [summary, setSummary] = useState<MonthlySummary | null>(null);
  const [trends, setTrends] = useState<TrendPoint[]>([]);
  const [daily, setDaily] = useState<DailyPoint[]>([]);
  const [recent, setRecent] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);

  const monthLabel = formatMonth(month, year);
  const isCurrentMonth = month === now.getMonth() + 1 && year === now.getFullYear();

  const prevMonth = () => {
    if (month === 1) { setMonth(12); setYear((y) => y - 1); }
    else setMonth((m) => m - 1);
  };

  const nextMonth = () => {
    if (isCurrentMonth) return;
    if (month === 12) { setMonth(1); setYear((y) => y + 1); }
    else setMonth((m) => m + 1);
  };

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [summaryRes, trendsRes, dailyRes, recentRes] = await Promise.all([
        api.get<MonthlySummary>(`/finance/summary?month=${month}&year=${year}`),
        api.get<TrendPoint[]>(`/finance/trends?months=6`),
        api.get<DailyPoint[]>(`/finance/daily?month=${month}&year=${year}`),
        api.get(`/finance/transactions?month=${month}&year=${year}&limit=5&page=1`),
      ]);
      setSummary(summaryRes.data);
      setTrends(trendsRes.data);
      setDaily(dailyRes.data);
      setRecent(recentRes.data.data ?? []);
    } catch {
      // data stays null — the UI shows empty states
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // Data for the daily chart
  const dailyChartData = daily.map((d) => ({
    label: `${d.day}`,
    Income: d.income,
    Expenses: d.expenses,
    Savings: d.savings,
  }));

  // Data for the monthly chart (6 months)
  const monthlyChartData = trends.map((t) => ({
    label: formatDate(new Date(t.year, t.month - 1, 1), { month: 'short' }),
    Income: t.totalIncome,
    Expenses: t.totalExpenses,
    Savings: t.totalSavings,
  }));

  // Data for the weekly chart (group the selected month's days into weeks)
  const weeklyChartData = (() => {
    const weeks: { label: string; Income: number; Expenses: number; Savings: number }[] = [];
    for (let w = 0; w < 5; w++) {
      const dayStart = w * 7 + 1;
      const dayEnd = Math.min(dayStart + 6, 31);
      const weekDays = daily.filter((d) => d.day >= dayStart && d.day <= dayEnd);
      if (weekDays.length > 0 || w < 4) {
        weeks.push({
          label: `W${w + 1}`,
          Income: weekDays.reduce((s, d) => s + d.income, 0),
          Expenses: weekDays.reduce((s, d) => s + d.expenses, 0),
          Savings: weekDays.reduce((s, d) => s + d.savings, 0),
        });
      }
    }
    return weeks;
  })();

  const chartData = viewMode === 'day' ? dailyChartData
    : viewMode === 'week' ? weeklyChartData
    : monthlyChartData;

  const usesBarChart = viewMode !== 'month';

  return (
    <div className="container" style={{ paddingBottom: 24 }}>
      {/* ── Header ── */}
      <div className="page-header">
        <h1 className="page-title">Dashboard</h1>
        <button className="btn-ghost" onClick={() => logout()} style={{ fontSize: 13 }}>
          Log out
        </button>
      </div>

      {/* ── Month picker ── */}
      <div className="month-nav">
        <button className="month-nav-btn" onClick={prevMonth} aria-label="Previous month">‹</button>
        <span className="month-nav-label">{monthLabel}</span>
        <button
          className="month-nav-btn"
          onClick={nextMonth}
          aria-label="Next month"
          disabled={isCurrentMonth}
          style={{ opacity: isCurrentMonth ? 0.3 : 1 }}
        >›</button>
      </div>

      {/* ── Monthly summary cards ── */}
      {!loading && summary && (
        <div className="summary-grid">
          <div className="summary-card">
            <span className="summary-card-label">↑ Income</span>
            <span className="summary-card-amount income">{fmt(summary.totalIncome)}</span>
          </div>
          <div className="summary-card">
            <span className="summary-card-label">↓ Expenses</span>
            <span className="summary-card-amount expense">{fmt(summary.totalExpenses)}</span>
          </div>
          <div className="summary-card">
            <span className="summary-card-label">→ Savings</span>
            <span className="summary-card-amount savings">{fmt(summary.totalSavings)}</span>
          </div>
          <div className="summary-card full-width">
            <span className="summary-card-label">Monthly balance</span>
            <span className={`summary-card-amount balance ${(summary.balance) < 0 ? 'negative' : ''}`}>
              {fmt(summary.balance)}
            </span>
          </div>
        </div>
      )}

      {/* ── Chart with day/week/month toggle ── */}
      <div className="dash-section">
        <div className="dash-section-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>Trend</span>
          <div className="type-filter">
            {(['day', 'week', 'month'] as ViewMode[]).map((v) => (
              <button
                key={v}
                className={`type-filter-btn ${viewMode === v ? 'active' : ''}`}
                onClick={() => setViewMode(v)}
                style={{ fontSize: 11 }}
              >
                {v === 'day' ? 'Days' : v === 'week' ? 'Weeks' : 'Months'}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="skeleton" style={{ height: 200, borderRadius: 14 }} />
        ) : chartData.length === 0 ? (
          <div className="empty-state" style={{ padding: '24px 0' }}>
            <div className="empty-state-icon" style={{ fontSize: 32 }}>📊</div>
            <p>Nothing to chart for this period yet.</p>
          </div>
        ) : usesBarChart ? (
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={chartData} margin={{ top: 4, right: 4, bottom: 0, left: -16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--text-3)' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--text-3)' }} axisLine={false} tickLine={false}
                tickFormatter={(v: number) => formatMoneyCompact(v)} />
              <Tooltip content={<DarkTooltip />} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
              <Bar dataKey="Income" fill="var(--income)" radius={[3, 3, 0, 0]} />
              <Bar dataKey="Expenses" fill="var(--expense)" radius={[3, 3, 0, 0]} />
              <Bar dataKey="Savings" fill="var(--savings)" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={chartData} margin={{ top: 4, right: 4, bottom: 0, left: -16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--text-3)' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--text-3)' }} axisLine={false} tickLine={false}
                tickFormatter={(v: number) => formatMoneyCompact(v)} />
              <Tooltip content={<DarkTooltip />} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
              <Line type="monotone" dataKey="Income" stroke="var(--income)" strokeWidth={2.5}
                dot={{ fill: 'var(--income)', r: 3 }} activeDot={{ r: 5 }} animationDuration={400} />
              <Line type="monotone" dataKey="Expenses" stroke="var(--expense)" strokeWidth={2.5}
                dot={{ fill: 'var(--expense)', r: 3 }} activeDot={{ r: 5 }} animationDuration={400} />
              <Line type="monotone" dataKey="Savings" stroke="var(--savings)" strokeWidth={2.5}
                dot={{ fill: 'var(--savings)', r: 3 }} activeDot={{ r: 5 }} animationDuration={400} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* ── Spending by category ── */}
      {!loading && (summary?.byCategory ?? []).length > 0 && (
        <div className="dash-section">
          <div className="dash-section-title">Spending by category</div>
          <div className="budget-list">
            {(summary?.byCategory ?? [])
              .sort((a, b) => b.total - a.total)
              .map((c) => {
                const totalExp = summary?.totalExpenses ?? 1;
                const pct = totalExp > 0 ? Math.min(100, (c.total / totalExp) * 100) : 0;
                return (
                  <div key={c.categoryId} className="budget-item">
                    <div className="budget-item-header">
                      <div className="budget-item-left">
                        <span className="budget-item-icon"><CategoryIcon icon={c.categoryIcon} size={18} /></span>
                        <span className="budget-item-name">{c.categoryName}</span>
                      </div>
                      <span className="budget-item-amounts">{fmt(c.total)}</span>
                    </div>
                    <div className="budget-bar-track">
                      <div
                        className="budget-bar-fill ok"
                        style={{ width: `${pct}%`, background: c.categoryColor ? categoryColor(c.categoryColor) : 'var(--expense)' }}
                      />
                    </div>
                    <div className="budget-item-pct ok">{pct.toFixed(0)}%</div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* ── Recent transactions ── */}
      <div className="dash-section">
        <div className="dash-section-title">Recent transactions</div>
        {loading ? (
          <div className="skeleton" style={{ height: 140, borderRadius: 14 }} />
        ) : recent.length === 0 ? (
          <div className="empty-state" style={{ padding: '16px 0' }}>
            <div className="empty-state-icon" style={{ fontSize: 32 }}>🗒️</div>
            <p>No transactions this month. Suspiciously quiet.</p>
          </div>
        ) : (
          <>
            <div className="recent-list">
              {recent.map((txn) => (
                <div key={txn.id} className="recent-item">
                  <div className="recent-icon">
                    <CategoryIcon icon={txn.category.icon} size={18} />
                  </div>
                  <div className="recent-info">
                    <div className="recent-cat">{txn.category.name}</div>
                    <div className="recent-date">{fmtDate(txn.date)}</div>
                  </div>
                  <span className={`recent-amount ${txn.type}`}>
                    {txn.type === 'income' ? '+' : '-'}
                    {formatMoney(txn.amount)}
                  </span>
                </div>
              ))}
            </div>
            <Link to="/transactions" className="dash-link">
              See all →
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
