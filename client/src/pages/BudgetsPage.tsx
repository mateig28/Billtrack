import { useState, useEffect, useCallback } from 'react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatMoney, formatMonth, DEFAULT_CURRENCY } from '../lib/format';
import { CategoryIcon } from '../lib/categories';
import type { BudgetEntry, Category, MonthlySummary } from '../types';

// ─── Simple skeleton
function Skeleton({ h = 80 }: { h?: number }) {
  return <div className="skeleton" style={{ height: h, borderRadius: 12, marginBottom: 10 }} />;
}

// ─── Bar classification
function barClass(pct: number) {
  if (pct >= 90) return 'over';
  if (pct >= 75) return 'warn';
  return 'ok';
}

function barColor(pct: number) {
  if (pct >= 90) return 'var(--expense)';
  if (pct >= 75) return 'var(--caution)';
  return 'var(--income)';
}

// ─── Set budgets modal
interface BudgetModalProps {
  month: number;
  year: number;
  categories: Category[];
  existing: BudgetEntry[];
  totalIncome: number;
  onClose: () => void;
  onSaved: () => void;
}

function BudgetModal({ month, year, categories, existing, totalIncome, onClose, onSaved }: BudgetModalProps) {
  const { showToast } = useToast();

  // Expense categories — these are the ones we budget
  const expenseCats = categories.filter((c) => c.type === 'expense');

  // Pre-fill the inputs with existing values
  const [values, setValues] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    expenseCats.forEach((c) => {
      const found = existing.find((b) => b.categoryId === c.id);
      init[c.id] = found ? String(found.amount) : '';
    });
    return init;
  });

  const [saving, setSaving] = useState(false);

  // Suggest budgets as shares of this month's income (~70% spent, the rest left to save)
  const SUGGESTED_SHARES: Record<string, number> = {
    Groceries: 0.15,
    'Eating Out': 0.08,
    'Food Delivery': 0.05,
    Transport: 0.08,
    Shopping: 0.07,
    'Clothes & Sneakers': 0.06,
    'Tech & Gaming': 0.05,
    Subscriptions: 0.04,
    Entertainment: 0.06,
    'Health & Fitness': 0.03,
    'Personal Care': 0.03,
  };
  const applySuggestedBudgets = () => {
    if (totalIncome <= 0) {
      showToast('No income logged this month, so there is nothing to split yet', 'error');
      return;
    }
    const newVals = { ...values };
    expenseCats.forEach((c) => {
      const share = SUGGESTED_SHARES[c.name];
      if (share) newVals[c.id] = (totalIncome * share).toFixed(0);
    });
    setValues(newVals);
    showToast('Suggested budgets filled in. Tweak anything you like.');
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      // Save every category that has a value filled in
      const promises = expenseCats
        .filter((c) => values[c.id] && parseFloat(values[c.id]) > 0)
        .map((c) =>
          api.post('/finance/budgets', {
            categoryId: c.id,
            amount: parseFloat(values[c.id]),
            month,
            year,
          })
        );
      await Promise.all(promises);
      showToast('Budgets saved ✓');
      onSaved();
      onClose();
    } catch {
      showToast("Couldn't save your budgets", 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <span className="modal-title">Set monthly budgets</span>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        <div className="modal-body">
          {/* Suggested budgets button */}
          <div>
            <button className="rule-btn" onClick={applySuggestedBudgets} type="button">
              ✨ Suggest budgets from my income
            </button>
            <p className="rule-hint">
              Uses about 70% of this month's income and leaves the rest for saving
              {totalIncome > 0 && ` — of ${formatMoney(totalIncome)} income`}
            </p>
          </div>

          {/* One input per category */}
          {expenseCats.map((cat) => (
            <div key={cat.id} className="budget-set-row">
              <label className="budget-set-label">
                <span style={{ fontSize: 18 }}><CategoryIcon icon={cat.icon} size={18} /></span>
                <span>{cat.name}</span>
              </label>
              <input
                className="budget-set-input"
                type="number"
                inputMode="decimal"
                placeholder="0"
                min="0"
                step="1"
                value={values[cat.id] ?? ''}
                onChange={(e) => setValues((v) => ({ ...v, [cat.id]: e.target.value }))}
              />
              <span style={{ fontSize: 12, color: 'var(--text-3)', flexShrink: 0 }}>{DEFAULT_CURRENCY}</span>
            </div>
          ))}
        </div>

        <div className="modal-footer">
          <button className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={handleSave} disabled={saving} style={{ padding: '12px' }}>
            {saving ? 'Saving...' : 'Save budgets'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main page
export function BudgetsPage() {
  const { isAdmin } = useAuth();
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());

  const [budgets, setBudgets] = useState<BudgetEntry[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [summary, setSummary] = useState<MonthlySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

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

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [budgetsRes, catsRes, summaryRes] = await Promise.all([
        api.get<BudgetEntry[]>(`/finance/budgets?month=${month}&year=${year}`),
        api.get<Category[]>('/finance/categories'),
        api.get<MonthlySummary>(`/finance/summary?month=${month}&year=${year}`),
      ]);
      setBudgets(budgetsRes.data);
      setCategories(catsRes.data);
      setSummary(summaryRes.data);
    } catch {
      // empty state
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // ─── Summary totals
  const totalBudgeted = budgets.reduce((s, b) => s + b.amount, 0);
  const totalSpent = budgets.reduce((s, b) => s + b.spent, 0);
  const totalRemaining = totalBudgeted - totalSpent;

  // ─── Expense categories without a budget — shown separately
  const expenseCats = categories.filter((c) => c.type === 'expense');
  const catsWithoutBudget = expenseCats.filter(
    (c) => !budgets.find((b) => b.categoryId === c.id)
  );

  const fmt = (n: number) => formatMoney(n, DEFAULT_CURRENCY, { decimals: 0 });

  return (
    <div className="container" style={{ paddingBottom: 24 }}>
      {/* ── Header ── */}
      <div className="page-header">
        <h1 className="page-title">Budgets</h1>
        {isAdmin && (
          <button
            className="btn-ghost"
            onClick={() => setShowModal(true)}
            style={{ fontSize: 13 }}
          >
            ✏️ Set
          </button>
        )}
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

      {/* ── Summary cards ── */}
      {loading ? (
        <div className="budget-page-summary">
          <Skeleton h={64} />
          <Skeleton h={64} />
          <Skeleton h={64} />
        </div>
      ) : (
        <div className="budget-page-summary">
          <div className="bps-card">
            <span className="bps-label">Budgeted</span>
            <span className="bps-value neutral">{fmt(totalBudgeted)}</span>
          </div>
          <div className="bps-card">
            <span className="bps-label">Spent</span>
            <span className="bps-value expense">{fmt(totalSpent)}</span>
          </div>
          <div className="bps-card">
            <span className="bps-label">Left</span>
            <span className={`bps-value ${totalRemaining >= 0 ? 'income' : 'expense'}`}>
              {fmt(totalRemaining)}
            </span>
          </div>
        </div>
      )}

      {/* ── Budget list ── */}
      {loading ? (
        <>
          <Skeleton h={72} />
          <Skeleton h={72} />
          <Skeleton h={72} />
        </>
      ) : budgets.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">💰</div>
          <p>No budgets for this month yet.</p>
          {isAdmin && (
            <button
              className="btn-primary"
              onClick={() => setShowModal(true)}
              style={{ marginTop: 16, maxWidth: 200 }}
            >
              + Set budgets
            </button>
          )}
        </div>
      ) : (
        <div className="dash-section" style={{ marginBottom: 14 }}>
          <div className="dash-section-title">Budgeted categories</div>
          <div className="budget-list">
            {budgets.map((b) => {
              const pct = b.amount > 0 ? Math.min(100, (b.spent / b.amount) * 100) : 0;
              const cls = barClass(pct);
              return (
                <div key={b.id} className="budget-item">
                  <div className="budget-item-header">
                    <div className="budget-item-left">
                      <span className="budget-item-icon"><CategoryIcon icon={b.category.icon} size={18} /></span>
                      <span className="budget-item-name">{b.category.name}</span>
                    </div>
                    <span className="budget-item-amounts">
                      {fmt(b.spent)}
                      {' / '}
                      {fmt(b.amount)}
                    </span>
                  </div>
                  <div className="budget-bar-track">
                    <div
                      className={`budget-bar-fill ${cls}`}
                      style={{ width: `${pct}%`, background: barColor(pct), transition: 'width 0.6s ease' }}
                    />
                  </div>
                  <div className={`budget-item-pct ${cls}`}>
                    {pct.toFixed(0)}%
                    {pct >= 100 && ' — Over budget!'}
                    {pct >= 90 && pct < 100 && ' — Nearly maxed out'}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Categories without a budget ── */}
      {!loading && catsWithoutBudget.length > 0 && budgets.length > 0 && (
        <div className="dash-section">
          <div className="dash-section-title">No budget set</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {catsWithoutBudget.map((c) => {
              // Amount spent, from the summary
              const spent = summary?.byCategory.find((s) => s.categoryId === c.id)?.total ?? 0;
              return (
                <div key={c.id} className="budget-item">
                  <div className="budget-item-header">
                    <div className="budget-item-left">
                      <span className="budget-item-icon"><CategoryIcon icon={c.icon} size={18} /></span>
                      <span className="budget-item-name">{c.name}</span>
                    </div>
                    <span className="budget-item-amounts" style={{ color: 'var(--text-3)' }}>
                      {fmt(spent)} spent
                    </span>
                  </div>
                  <div className="budget-bar-track">
                    <div style={{ width: '0%' }} />
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 4 }}>
                    No budget yet
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Set budgets modal ── */}
      {showModal && (
        <BudgetModal
          month={month}
          year={year}
          categories={categories}
          existing={budgets}
          totalIncome={summary?.totalIncome ?? 0}
          onClose={() => setShowModal(false)}
          onSaved={fetchData}
        />
      )}
    </div>
  );
}
