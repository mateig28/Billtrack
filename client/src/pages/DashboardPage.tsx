import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer,
  LineChart, Line, XAxis, YAxis, CartesianGrid, Legend,
} from 'recharts';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { MonthlySummary, BudgetEntry, TrendPoint, Transaction } from '../types';

// ─── Constante culori fallback pentru categorii fără culoare definită
const FALLBACK_COLORS = ['#818CF8', '#22C55E', '#F59E0B', '#EF4444', '#06B6D4', '#EC4899'];

// ─── Formatare sumă scurtă: 1250.5 → "1.250,50 RON"
function fmt(n: number) {
  return n.toLocaleString('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' RON';
}

// ─── Formatare dată scurtă: "10 Apr"
function fmtDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' });
}

// ─── Tooltip custom pentru Recharts (dark theme)
function CustomTooltip({ active, payload, label }: {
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
      fontSize: 13,
    }}>
      {label && <div style={{ color: 'var(--text-2)', marginBottom: 4 }}>{label}</div>}
      {payload.map((p) => (
        <div key={p.name} style={{ color: p.color, fontWeight: 600 }}>
          {p.name}: {p.value.toLocaleString('ro-RO', { minimumFractionDigits: 2 })} RON
        </div>
      ))}
    </div>
  );
}

// ─── Skeleton pentru carduri
function SkeletonCards() {
  return (
    <div className="summary-grid">
      {[0, 1, 2].map((i) => (
        <div key={i} className={`summary-card ${i === 2 ? 'full-width' : ''}`}>
          <div className="skeleton skeleton-text" />
          <div className="skeleton skeleton-amount" />
        </div>
      ))}
    </div>
  );
}

// ─── Skeleton pentru secțiuni chart
function SkeletonSection({ height = 200 }: { height?: number }) {
  return <div className="skeleton" style={{ height, borderRadius: 14, marginBottom: 14 }} />;
}

export function DashboardPage() {
  const { logout } = useAuth();

  // Starea selectorului de lună/an
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());

  // Starea datelor
  const [summary, setSummary] = useState<MonthlySummary | null>(null);
  const [budgets, setBudgets] = useState<BudgetEntry[]>([]);
  const [trends, setTrends] = useState<TrendPoint[]>([]);
  const [recent, setRecent] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);

  // Navigare lună anterioară / următoare
  const prevMonth = () => {
    if (month === 1) { setMonth(12); setYear((y) => y - 1); }
    else setMonth((m) => m - 1);
  };

  const nextMonth = () => {
    // Nu permitem navigare în viitor față de luna curentă
    const isCurrentMonth = month === now.getMonth() + 1 && year === now.getFullYear();
    if (isCurrentMonth) return;
    if (month === 12) { setMonth(1); setYear((y) => y + 1); }
    else setMonth((m) => m + 1);
  };

  const isCurrentMonth = month === now.getMonth() + 1 && year === now.getFullYear();

  // Eticheta lunii selectate
  const monthLabel = new Date(year, month - 1, 1)
    .toLocaleDateString('ro-RO', { month: 'long', year: 'numeric' });

  // Fetch-uri paralele pentru toate datele necesare
  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [summaryRes, budgetsRes, trendsRes, recentRes] = await Promise.all([
        api.get<MonthlySummary>(`/finance/summary?month=${month}&year=${year}`),
        api.get<BudgetEntry[]>(`/finance/budgets?month=${month}&year=${year}`),
        api.get<TrendPoint[]>(`/finance/trends?months=6`),
        api.get(`/finance/transactions?month=${month}&year=${year}&limit=5&page=1`),
      ]);

      setSummary(summaryRes.data);
      setBudgets(budgetsRes.data);
      setTrends(trendsRes.data);
      setRecent(recentRes.data.data ?? []);
    } catch {
      // Datele rămân null/empty — UI afișează stări goale
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // ─── Date donut chart: categorii cu cheltuieli > 0
  const donutData = (summary?.byCategory ?? [])
    .filter((c) => c.total > 0)
    .map((c, i) => ({
      name: `${c.categoryIcon ?? '📦'} ${c.categoryName}`,
      shortName: c.categoryName,
      value: c.total,
      color: c.categoryColor ?? FALLBACK_COLORS[i % FALLBACK_COLORS.length],
      icon: c.categoryIcon ?? '📦',
    }));

  const totalExpenses = summary?.totalExpenses ?? 0;

  // ─── Date line chart: etichetă lună scurtă + date
  const trendData = trends.map((t) => ({
    label: new Date(t.year, t.month - 1, 1)
      .toLocaleDateString('ro-RO', { month: 'short' }),
    Venituri: t.totalIncome,
    Cheltuieli: t.totalExpenses,
  }));

  // ─── Clasificare bară buget
  function barClass(pct: number) {
    if (pct >= 90) return 'over';
    if (pct >= 75) return 'warn';
    return 'ok';
  }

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
        <button className="month-nav-btn" onClick={prevMonth} aria-label="Luna anterioară">‹</button>
        <span className="month-nav-label">{monthLabel}</span>
        <button
          className="month-nav-btn"
          onClick={nextMonth}
          disabled={isCurrentMonth}
          aria-label="Luna următoare"
          style={{ opacity: isCurrentMonth ? 0.3 : 1 }}
        >›</button>
      </div>

      {/* ── Carduri sumar ── */}
      {loading ? <SkeletonCards /> : (
        <div className="summary-grid">
          <div className="summary-card">
            <span className="summary-card-label">↑ Venituri</span>
            <span className="summary-card-amount income">{fmt(summary?.totalIncome ?? 0)}</span>
          </div>
          <div className="summary-card">
            <span className="summary-card-label">↓ Cheltuieli</span>
            <span className="summary-card-amount expense">{fmt(summary?.totalExpenses ?? 0)}</span>
          </div>
          <div className="summary-card full-width">
            <span className="summary-card-label">Balanță</span>
            <span className={`summary-card-amount balance ${(summary?.balance ?? 0) < 0 ? 'negative' : ''}`}>
              {fmt(summary?.balance ?? 0)}
            </span>
          </div>
        </div>
      )}

      {/* ── Donut chart: cheltuieli pe categorii ── */}
      <div className="dash-section">
        <div className="dash-section-title">Cheltuieli pe categorii</div>
        {loading ? (
          <SkeletonSection height={220} />
        ) : donutData.length === 0 ? (
          <div className="empty-state" style={{ padding: '24px 0' }}>
            <div className="empty-state-icon" style={{ fontSize: 36 }}>🧾</div>
            <p>Nicio cheltuială luna asta</p>
          </div>
        ) : (
          <div className="donut-wrap">
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie
                  data={donutData}
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={90}
                  paddingAngle={2}
                  dataKey="value"
                  animationBegin={0}
                  animationDuration={600}
                >
                  {donutData.map((entry, i) => (
                    <Cell key={i} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const d = payload[0].payload;
                    const pct = totalExpenses > 0 ? (d.value / totalExpenses * 100).toFixed(1) : '0';
                    return (
                      <div style={{
                        background: 'var(--surface-2)',
                        border: '1px solid var(--border)',
                        borderRadius: 8,
                        padding: '8px 12px',
                        fontSize: 13,
                      }}>
                        <div style={{ fontWeight: 600, marginBottom: 2 }}>{d.icon} {d.shortName}</div>
                        <div style={{ color: d.color }}>{fmt(d.value)}</div>
                        <div style={{ color: 'var(--text-3)' }}>{pct}%</div>
                      </div>
                    );
                  }}
                />
              </PieChart>
            </ResponsiveContainer>

            {/* Legendă manuală cu procente */}
            <div className="donut-legend">
              {donutData.map((entry, i) => {
                const pct = totalExpenses > 0
                  ? (entry.value / totalExpenses * 100).toFixed(1)
                  : '0';
                return (
                  <div key={i} className="legend-item">
                    <span className="legend-dot" style={{ background: entry.color }} />
                    <span className="legend-name">{entry.icon} {entry.shortName}</span>
                    <span className="legend-pct">{pct}%</span>
                    <span className="legend-amt">{fmt(entry.value)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ── Budget progress bars ── */}
      {(loading || budgets.length > 0) && (
        <div className="dash-section">
          <div className="dash-section-title">Progres bugete</div>
          {loading ? (
            <SkeletonSection height={120} />
          ) : (
            <div className="budget-list">
              {budgets.map((b) => {
                const pct = b.amount > 0 ? Math.min(100, (b.spent / b.amount) * 100) : 0;
                const cls = barClass(pct);
                return (
                  <div key={b.id} className="budget-item">
                    <div className="budget-item-header">
                      <div className="budget-item-left">
                        <span className="budget-item-icon">{b.category.icon ?? '📦'}</span>
                        <span className="budget-item-name">{b.category.name}</span>
                      </div>
                      <span className="budget-item-amounts">
                        {b.spent.toLocaleString('ro-RO', { maximumFractionDigits: 0 })}
                        {' / '}
                        {b.amount.toLocaleString('ro-RO', { maximumFractionDigits: 0 })} RON
                      </span>
                    </div>
                    <div className="budget-bar-track">
                      <div
                        className={`budget-bar-fill ${cls}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className={`budget-item-pct ${cls}`}>{pct.toFixed(0)}%</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── Line chart: trend 6 luni ── */}
      <div className="dash-section">
        <div className="dash-section-title">Evoluție 6 luni</div>
        {loading ? (
          <SkeletonSection height={200} />
        ) : trendData.length === 0 ? (
          <div className="empty-state" style={{ padding: '24px 0' }}>
            <div className="empty-state-icon" style={{ fontSize: 36 }}>📈</div>
            <p>Nu sunt date de trend încă</p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={trendData} margin={{ top: 4, right: 4, bottom: 0, left: -16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: 'var(--text-3)' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: 'var(--text-3)' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)}
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend
                iconType="circle"
                iconSize={8}
                wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
              />
              <Line
                type="monotone"
                dataKey="Venituri"
                stroke="var(--income)"
                strokeWidth={2.5}
                dot={{ fill: 'var(--income)', r: 3 }}
                activeDot={{ r: 5 }}
                animationDuration={600}
              />
              <Line
                type="monotone"
                dataKey="Cheltuieli"
                stroke="var(--expense)"
                strokeWidth={2.5}
                dot={{ fill: 'var(--expense)', r: 3 }}
                activeDot={{ r: 5 }}
                animationDuration={600}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* ── Tranzacții recente ── */}
      <div className="dash-section">
        <div className="dash-section-title">Tranzacții recente</div>
        {loading ? (
          <SkeletonSection height={140} />
        ) : recent.length === 0 ? (
          <div className="empty-state" style={{ padding: '24px 0' }}>
            <div className="empty-state-icon" style={{ fontSize: 36 }}>🗒️</div>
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
                    {txn.amount.toLocaleString('ro-RO', { minimumFractionDigits: 2 })}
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
