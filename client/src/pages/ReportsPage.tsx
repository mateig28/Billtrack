import { useState, useEffect, useCallback } from 'react';
import api from '../lib/api';
import { useToast } from '../context/ToastContext';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import { formatMoney, formatMonth, DEFAULT_CURRENCY } from '../lib/format';
import type { MonthlySummary, TrendPoint } from '../types';

function Skeleton({ h = 80 }: { h?: number }) {
  return <div className="skeleton" style={{ height: h, borderRadius: 8, marginBottom: 10 }} />;
}

function fmt(n: number) {
  return formatMoney(n, DEFAULT_CURRENCY, { decimals: 0 });
}

function monthLabel(m: number, y: number) {
  return formatMonth(m, y);
}

function getMonthOptions() {
  const options: { label: string; month: number; year: number }[] = [];
  const now = new Date();
  for (let i = 0; i < 24; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const m = d.getMonth() + 1;
    const y = d.getFullYear();
    options.push({ label: formatMonth(m, y), month: m, year: y });
  }
  return options;
}

interface DailyData {
  day: number;
  expense: number;
  income: number;
}

interface SubcategoryTotal {
  subcategoryId: string;
  subcategoryName: string;
  categoryName: string;
  total: number;
}

interface ReportsData {
  daily: DailyData[];
  topSubcategories: SubcategoryTotal[];
  summary: MonthlySummary;
}

export function ReportsPage() {
  const { showToast } = useToast();
  const monthOptions = getMonthOptions();
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [data, setData] = useState<ReportsData | null>(null);
  const [prevSummary, setPrevSummary] = useState<MonthlySummary | null>(null);
  const [trends, setTrends] = useState<TrendPoint[]>([]);
  const [loading, setLoading] = useState(true);

  const { month, year } = monthOptions[selectedIdx];

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      // Previous month, for comparison
      const prevDate = new Date(year, month - 2, 1);
      const prevM = prevDate.getMonth() + 1;
      const prevY = prevDate.getFullYear();

      const [summaryRes, prevRes, trendsRes, txnRes] = await Promise.all([
        api.get<MonthlySummary>(`/finance/summary?month=${month}&year=${year}`),
        api.get<MonthlySummary>(`/finance/summary?month=${prevM}&year=${prevY}`),
        api.get<TrendPoint[]>('/finance/trends?months=6'),
        api.get(`/finance/transactions?month=${month}&year=${year}&limit=200`),
      ]);

      // Build the daily breakdown from transactions
      const txns = (txnRes.data as { data: Array<{ date: string; type: string; amount: number }> }).data;
      const dailyMap: Record<number, DailyData> = {};
      txns.forEach((t) => {
        const day = new Date(t.date).getDate();
        if (!dailyMap[day]) dailyMap[day] = { day, expense: 0, income: 0 };
        if (t.type === 'expense') dailyMap[day].expense += t.amount;
        if (t.type === 'income')  dailyMap[day].income  += t.amount;
      });
      const daily = Object.values(dailyMap).sort((a, b) => a.day - b.day);

      // Top expense subcategories
      const subMap: Record<string, SubcategoryTotal> = {};
      (txnRes.data as { data: Array<{ type: string; amount: number; subcategoryId: string | null; subcategory: { name: string } | null; category: { name: string } }> }).data
        .filter((t) => t.type === 'expense' && t.subcategoryId)
        .forEach((t) => {
          const key = t.subcategoryId!;
          if (!subMap[key]) subMap[key] = { subcategoryId: key, subcategoryName: t.subcategory?.name ?? key, categoryName: t.category.name, total: 0 };
          subMap[key].total += t.amount;
        });
      const topSubcategories = Object.values(subMap)
        .sort((a, b) => b.total - a.total)
        .slice(0, 5);

      setData({ daily, topSubcategories, summary: summaryRes.data });
      setPrevSummary(prevRes.data);
      setTrends(trendsRes.data);
    } catch {
      showToast("Couldn't load your reports", 'error');
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const pctChange = (curr: number, prev: number) => {
    if (prev === 0) return null;
    return ((curr - prev) / prev) * 100;
  };

  const fmtPct = (p: number | null) => {
    if (p === null) return '—';
    return `${p > 0 ? '+' : ''}${p.toFixed(1)}%`;
  };

  const pctClass = (p: number | null, inverted = false) => {
    if (p === null) return 'same';
    if (inverted) return p > 0 ? 'down' : 'up';
    return p > 0 ? 'up' : 'down';
  };

  return (
    <div className="container" style={{ paddingBottom: 24 }}>
      <div className="page-header">
        <h1 className="page-title">Reports</h1>
      </div>

      {/* Month picker */}
      <div style={{ marginBottom: 16 }}>
        <select
          value={selectedIdx}
          onChange={(e) => setSelectedIdx(Number(e.target.value))}
          aria-label="Month"
          style={{ fontSize: 13 }}
        >
          {monthOptions.map((opt, idx) => (
            <option key={idx} value={idx}>{opt.label}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <>
          <Skeleton h={200} />
          <Skeleton h={140} />
          <Skeleton h={180} />
        </>
      ) : data ? (
        <>
          {/* ── Monthly summary ── */}
          <div className="reports-section">
            <div className="reports-section-title">Summary — {monthLabel(month, year)}</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
              {[
                { label: 'Income', val: data.summary.totalIncome, cls: 'income' },
                { label: 'Expenses', val: data.summary.totalExpenses, cls: 'expense' },
                { label: 'Savings', val: data.summary.totalSavings, cls: 'savings' },
              ].map((item) => (
                <div
                  key={item.label}
                  style={{
                    background: 'var(--surface-2)',
                    border: '1px solid var(--border)',
                    borderRadius: 6,
                    padding: '10px 12px',
                  }}
                >
                  <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: 'var(--text-3)', marginBottom: 4 }}>
                    {item.label}
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: `var(--${item.cls})` }}>
                    {fmt(item.val)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ── Daily spending chart ── */}
          {data.daily.length > 0 && (
            <div className="reports-section">
              <div className="reports-section-title">Spending by day</div>
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={data.daily} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      background: 'var(--surface-2)',
                      border: '1px solid var(--border)',
                      borderRadius: 6,
                      fontSize: 12,
                    }}
                    formatter={(v: number) => [fmt(v)]}
                    labelFormatter={(l) => `Day ${l}`}
                  />
                  <Bar dataKey="expense" fill="var(--expense)" radius={[3,3,0,0]} name="Expenses" />
                  <Bar dataKey="income"  fill="var(--income)"  radius={[3,3,0,0]} name="Income" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* ── Top 5 subcategories ── */}
          {data.topSubcategories.length > 0 && (
            <div className="reports-section">
              <div className="reports-section-title">Top spending subcategories</div>
              {data.topSubcategories.map((s, i) => (
                <div key={s.subcategoryId} className="top-sub-row">
                  <span className="top-sub-rank">#{i + 1}</span>
                  <span className="top-sub-name">
                    {s.subcategoryName}
                    <span style={{ color: 'var(--text-3)', fontSize: 11 }}> · {s.categoryName}</span>
                  </span>
                  <span className="top-sub-amount">{fmt(s.total)}</span>
                </div>
              ))}
            </div>
          )}

          {/* ── Compared with the previous month ── */}
          {prevSummary && (
            <div className="reports-section">
              <div className="reports-section-title">
                vs. {monthLabel(month === 1 ? 12 : month - 1, month === 1 ? year - 1 : year)}
              </div>
              {[
                { label: 'Income', curr: data.summary.totalIncome, prev: prevSummary.totalIncome, inv: false },
                { label: 'Expenses', curr: data.summary.totalExpenses, prev: prevSummary.totalExpenses, inv: true },
                { label: 'Savings', curr: data.summary.totalSavings, prev: prevSummary.totalSavings, inv: false },
              ].map((row) => {
                const p = pctChange(row.curr, row.prev);
                return (
                  <div key={row.label} className="compare-row">
                    <span className="compare-label">{row.label}</span>
                    <span style={{ fontSize: 13, color: 'var(--text-2)' }}>
                      {fmt(row.curr)}
                    </span>
                    <span className={`compare-val ${pctClass(p, row.inv)}`}>
                      {fmtPct(p)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* ── 6-month trend ── */}
          {trends.length > 0 && (
            <div className="reports-section">
              <div className="reports-section-title">6-month trend</div>
              <ResponsiveContainer width="100%" height={160}>
                <BarChart data={trends} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{
                      background: 'var(--surface-2)',
                      border: '1px solid var(--border)',
                      borderRadius: 6,
                      fontSize: 12,
                    }}
                    formatter={(v: number) => [fmt(v)]}
                  />
                  <Bar dataKey="totalIncome"   fill="var(--income)"  radius={[2,2,0,0]} name="Income" />
                  <Bar dataKey="totalExpenses" fill="var(--expense)" radius={[2,2,0,0]} name="Expenses" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </>
      ) : (
        <div className="empty-state">
          <div className="empty-state-icon">📊</div>
          <p>Nothing here yet for this period.</p>
        </div>
      )}
    </div>
  );
}
