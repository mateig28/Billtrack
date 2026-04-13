import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  LineChart, Line, Legend,
} from 'recharts';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { MonthlySummary, TrendPoint, Transaction, DailyPoint } from '../types';

function fmt(n: number) {
  return n.toLocaleString('ro-RO', { minimumFractionDigits: 0, maximumFractionDigits: 0 }) + ' RON';
}

function fmtDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' });
}

// Tooltip dark theme pentru Recharts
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
          {p.name}: {p.value.toLocaleString('ro-RO', { minimumFractionDigits: 0 })} RON
        </div>
      ))}
    </div>
  );
}

type ViewMode = 'zi' | 'saptamana' | 'luna';

export function DashboardPage() {
  const { logout } = useAuth();
  const now = new Date();

  const [viewMode, setViewMode] = useState<ViewMode>('luna');
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [summary, setSummary] = useState<MonthlySummary | null>(null);
  const [trends, setTrends] = useState<TrendPoint[]>([]);
  const [daily, setDaily] = useState<DailyPoint[]>([]);
  const [recent, setRecent] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);

  const monthLabel = new Date(year, month - 1, 1)
    .toLocaleDateString('ro-RO', { month: 'long', year: 'numeric' });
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
      // datele rămân null — UI afișează stări goale
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // Date pentru graficul zilnic
  const dailyChartData = daily.map((d) => ({
    label: `${d.day}`,
    Venituri: d.income,
    Cheltuieli: d.expenses,
    Economii: d.savings,
  }));

  // Date pentru graficul lunar (6 luni)
  const monthlyChartData = trends.map((t) => ({
    label: new Date(t.year, t.month - 1, 1).toLocaleDateString('ro-RO', { month: 'short' }),
    Venituri: t.totalIncome,
    Cheltuieli: t.totalExpenses,
    Economii: t.totalSavings,
  }));

  // Date pentru graficul săptămânal (grupăm zilele lunii curente pe săptămâni)
  const weeklyChartData = (() => {
    const weeks: { label: string; Venituri: number; Cheltuieli: number; Economii: number }[] = [];
    for (let w = 0; w < 5; w++) {
      const dayStart = w * 7 + 1;
      const dayEnd = Math.min(dayStart + 6, 31);
      const weekDays = daily.filter((d) => d.day >= dayStart && d.day <= dayEnd);
      if (weekDays.length > 0 || w < 4) {
        weeks.push({
          label: `S${w + 1}`,
          Venituri: weekDays.reduce((s, d) => s + d.income, 0),
          Cheltuieli: weekDays.reduce((s, d) => s + d.expenses, 0),
          Economii: weekDays.reduce((s, d) => s + d.savings, 0),
        });
      }
    }
    return weeks;
  })();

  const chartData = viewMode === 'zi' ? dailyChartData
    : viewMode === 'saptamana' ? weeklyChartData
    : monthlyChartData;

  const usesBarChart = viewMode !== 'luna';

  return (
    <div className="container" style={{ paddingBottom: 24 }}>
      {/* ── Header ── */}
      <div className="page-header">
        <h1 className="page-title">Dashboard</h1>
        <button className="btn-ghost" onClick={logout} style={{ fontSize: 13 }}>
          Ieșire
        </button>
      </div>

      {/* ── Selector lună ── */}
      <div className="month-nav">
        <button className="month-nav-btn" onClick={prevMonth}>‹</button>
        <span className="month-nav-label">{monthLabel}</span>
        <button
          className="month-nav-btn"
          onClick={nextMonth}
          disabled={isCurrentMonth}
          style={{ opacity: isCurrentMonth ? 0.3 : 1 }}
        >›</button>
      </div>

      {/* ── Carduri sumar lunar ── */}
      {!loading && summary && (
        <div className="summary-grid">
          <div className="summary-card">
            <span className="summary-card-label">↑ Venituri</span>
            <span className="summary-card-amount income">{fmt(summary.totalIncome)}</span>
          </div>
          <div className="summary-card">
            <span className="summary-card-label">↓ Cheltuieli</span>
            <span className="summary-card-amount expense">{fmt(summary.totalExpenses)}</span>
          </div>
          <div className="summary-card">
            <span className="summary-card-label">→ Economii</span>
            <span className="summary-card-amount savings">{fmt(summary.totalSavings)}</span>
          </div>
          <div className="summary-card full-width">
            <span className="summary-card-label">Balanță lunară</span>
            <span className={`summary-card-amount balance ${(summary.balance) < 0 ? 'negative' : ''}`}>
              {fmt(summary.balance)}
            </span>
          </div>
        </div>
      )}

      {/* ── Grafic cu selector zi/săpt/lună ── */}
      <div className="dash-section">
        <div className="dash-section-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>Evoluție</span>
          <div className="type-filter">
            {(['zi', 'saptamana', 'luna'] as ViewMode[]).map((v) => (
              <button
                key={v}
                className={`type-filter-btn ${viewMode === v ? 'active' : ''}`}
                onClick={() => setViewMode(v)}
                style={{ fontSize: 11 }}
              >
                {v === 'zi' ? 'Zile' : v === 'saptamana' ? 'Săptămâni' : 'Luni'}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="skeleton" style={{ height: 200, borderRadius: 14 }} />
        ) : chartData.length === 0 ? (
          <div className="empty-state" style={{ padding: '24px 0' }}>
            <div className="empty-state-icon" style={{ fontSize: 32 }}>📊</div>
            <p>Nu sunt date pentru această perioadă</p>
          </div>
        ) : usesBarChart ? (
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={chartData} margin={{ top: 4, right: 4, bottom: 0, left: -16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--text-3)' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--text-3)' }} axisLine={false} tickLine={false}
                tickFormatter={(v) => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)} />
              <Tooltip content={<DarkTooltip />} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
              <Bar dataKey="Venituri" fill="var(--income)" radius={[3, 3, 0, 0]} />
              <Bar dataKey="Cheltuieli" fill="var(--expense)" radius={[3, 3, 0, 0]} />
              <Bar dataKey="Economii" fill="var(--savings)" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={chartData} margin={{ top: 4, right: 4, bottom: 0, left: -16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--text-3)' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--text-3)' }} axisLine={false} tickLine={false}
                tickFormatter={(v) => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)} />
              <Tooltip content={<DarkTooltip />} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
              <Line type="monotone" dataKey="Venituri" stroke="var(--income)" strokeWidth={2.5}
                dot={{ fill: 'var(--income)', r: 3 }} activeDot={{ r: 5 }} animationDuration={400} />
              <Line type="monotone" dataKey="Cheltuieli" stroke="var(--expense)" strokeWidth={2.5}
                dot={{ fill: 'var(--expense)', r: 3 }} activeDot={{ r: 5 }} animationDuration={400} />
              <Line type="monotone" dataKey="Economii" stroke="var(--savings)" strokeWidth={2.5}
                dot={{ fill: 'var(--savings)', r: 3 }} activeDot={{ r: 5 }} animationDuration={400} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* ── Cheltuieli pe categorii ── */}
      {!loading && (summary?.byCategory ?? []).length > 0 && (
        <div className="dash-section">
          <div className="dash-section-title">Cheltuieli pe categorii</div>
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
                        <span className="budget-item-icon">{c.categoryIcon ?? '📦'}</span>
                        <span className="budget-item-name">{c.categoryName}</span>
                      </div>
                      <span className="budget-item-amounts">{fmt(c.total)}</span>
                    </div>
                    <div className="budget-bar-track">
                      <div
                        className="budget-bar-fill ok"
                        style={{ width: `${pct}%`, background: c.categoryColor ?? 'var(--expense)' }}
                      />
                    </div>
                    <div className="budget-item-pct ok">{pct.toFixed(0)}%</div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* ── Tranzacții recente ── */}
      <div className="dash-section">
        <div className="dash-section-title">Tranzacții recente</div>
        {loading ? (
          <div className="skeleton" style={{ height: 140, borderRadius: 14 }} />
        ) : recent.length === 0 ? (
          <div className="empty-state" style={{ padding: '16px 0' }}>
            <div className="empty-state-icon" style={{ fontSize: 32 }}>🗒️</div>
            <p>Nicio tranzacție luna asta</p>
          </div>
        ) : (
          <>
            <div className="recent-list">
              {recent.map((txn) => (
                <div key={txn.id} className="recent-item">
                  <div className="recent-icon">
                    {txn.category.icon ?? (txn.type === 'income' ? '💰' : '💸')}
                  </div>
                  <div className="recent-info">
                    <div className="recent-cat">{txn.category.name}</div>
                    <div className="recent-date">{fmtDate(txn.date)}</div>
                  </div>
                  <span className={`recent-amount ${txn.type}`}>
                    {txn.type === 'income' ? '+' : '-'}
                    {txn.amount.toLocaleString('ro-RO', { minimumFractionDigits: 0 })} RON
                  </span>
                </div>
              ))}
            </div>
            <Link to="/transactions" className="dash-link">
              Vezi toate →
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
