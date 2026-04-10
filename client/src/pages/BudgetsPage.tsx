import { useState, useEffect, useCallback } from 'react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { BudgetEntry, Category, MonthlySummary } from '../types';

// ─── Skeleton simplu
function Skeleton({ h = 80 }: { h?: number }) {
  return <div className="skeleton" style={{ height: h, borderRadius: 12, marginBottom: 10 }} />;
}

// ─── Clasificare bară
function barClass(pct: number) {
  if (pct >= 90) return 'over';
  if (pct >= 75) return 'warn';
  return 'ok';
}

function barColor(pct: number) {
  if (pct >= 90) return 'var(--expense)';
  if (pct >= 75) return '#F59E0B';
  return 'var(--income)';
}

// ─── Modal setare bugete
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

  // Categorii de cheltuieli — pe acestea setăm bugete
  const expenseCats = categories.filter((c) => c.type === 'expense');

  // Inițializăm câmpurile cu valorile existente
  const [values, setValues] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    expenseCats.forEach((c) => {
      const found = existing.find((b) => b.categoryId === c.id);
      init[c.id] = found ? String(found.amount) : '';
    });
    return init;
  });

  const [saving, setSaving] = useState(false);

  // Aplică regula 60/30/10 pe baza venitului total
  const apply601030 = () => {
    if (totalIncome <= 0) {
      showToast('Nu există venituri înregistrate luna asta pentru a aplica regula', 'error');
      return;
    }
    const newVals = { ...values };
    expenseCats.forEach((c) => {
      if (c.name === 'Economii') newVals[c.id] = (totalIncome * 0.6).toFixed(0);
      else if (c.name === 'Liber') newVals[c.id] = (totalIncome * 0.3).toFixed(0);
      else if (c.name === 'Investiție în mine') newVals[c.id] = (totalIncome * 0.1).toFixed(0);
    });
    setValues(newVals);
    showToast('Regula 60/30/10 aplicată ✓');
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      // Salvăm fiecare categorie care are o valoare introdusă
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
      showToast('Bugete salvate ✓');
      onSaved();
      onClose();
    } catch {
      showToast('Eroare la salvarea bugetelor', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <span className="modal-title">Setează bugete lunare</span>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        <div className="modal-body">
          {/* Buton regulă 60/30/10 */}
          <div>
            <button className="rule-btn" onClick={apply601030} type="button">
              ✨ Aplică regula 60/30/10
            </button>
            <p className="rule-hint">
              60% Economii · 30% Liber · 10% Investiție în mine
              {totalIncome > 0 && ` — din ${totalIncome.toLocaleString('ro-RO')} RON venit`}
            </p>
          </div>

          {/* Input per categorie */}
          {expenseCats.map((cat) => (
            <div key={cat.id} className="budget-set-row">
              <label className="budget-set-label">
                <span style={{ fontSize: 18 }}>{cat.icon ?? '📦'}</span>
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
              <span style={{ fontSize: 12, color: 'var(--text-3)', flexShrink: 0 }}>RON</span>
            </div>
          ))}
        </div>

        <div className="modal-footer">
          <button className="btn-ghost" onClick={onClose}>Anulează</button>
          <button className="btn-primary" onClick={handleSave} disabled={saving} style={{ padding: '12px' }}>
            {saving ? 'Se salvează...' : 'Salvează bugete'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Pagina principală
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
      // stare goală
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // ─── Calcule sumar
  const totalBudgeted = budgets.reduce((s, b) => s + b.amount, 0);
  const totalSpent = budgets.reduce((s, b) => s + b.spent, 0);
  const totalRemaining = totalBudgeted - totalSpent;

  // ─── Categorii de cheltuieli fără buget — le afișăm separate
  const expenseCats = categories.filter((c) => c.type === 'expense');
  const catsWithoutBudget = expenseCats.filter(
    (c) => !budgets.find((b) => b.categoryId === c.id)
  );

  const fmt = (n: number) => n.toLocaleString('ro-RO', { maximumFractionDigits: 0 }) + ' RON';

  return (
    <div className="container" style={{ paddingBottom: 24 }}>
      {/* ── Header ── */}
      <div className="page-header">
        <h1 className="page-title">Bugete</h1>
        {isAdmin && (
          <button
            className="btn-ghost"
            onClick={() => setShowModal(true)}
            style={{ fontSize: 13 }}
          >
            ✏️ Setează
          </button>
        )}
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

      {/* ── Carduri sumar ── */}
      {loading ? (
        <div className="budget-page-summary">
          <Skeleton h={64} />
          <Skeleton h={64} />
          <Skeleton h={64} />
        </div>
      ) : (
        <div className="budget-page-summary">
          <div className="bps-card">
            <span className="bps-label">Bugetat</span>
            <span className="bps-value neutral">{fmt(totalBudgeted)}</span>
          </div>
          <div className="bps-card">
            <span className="bps-label">Cheltuit</span>
            <span className="bps-value expense">{fmt(totalSpent)}</span>
          </div>
          <div className="bps-card">
            <span className="bps-label">Rămas</span>
            <span className={`bps-value ${totalRemaining >= 0 ? 'income' : 'expense'}`}>
              {fmt(totalRemaining)}
            </span>
          </div>
        </div>
      )}

      {/* ── Lista bugetelor ── */}
      {loading ? (
        <>
          <Skeleton h={72} />
          <Skeleton h={72} />
          <Skeleton h={72} />
        </>
      ) : budgets.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">💰</div>
          <p>Niciun buget setat pentru această lună.</p>
          {isAdmin && (
            <button
              className="btn-primary"
              onClick={() => setShowModal(true)}
              style={{ marginTop: 16, maxWidth: 200 }}
            >
              + Setează bugete
            </button>
          )}
        </div>
      ) : (
        <div className="dash-section" style={{ marginBottom: 14 }}>
          <div className="dash-section-title">Categorii cu buget</div>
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
                      style={{ width: `${pct}%`, background: barColor(pct), transition: 'width 0.6s ease' }}
                    />
                  </div>
                  <div className={`budget-item-pct ${cls}`}>
                    {pct.toFixed(0)}%
                    {pct >= 100 && ' — Depășit!'}
                    {pct >= 90 && pct < 100 && ' — Aproape depășit'}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Categorii fără buget setat ── */}
      {!loading && catsWithoutBudget.length > 0 && budgets.length > 0 && (
        <div className="dash-section">
          <div className="dash-section-title">Fără buget setat</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {catsWithoutBudget.map((c) => {
              // Suma cheltuită din summary
              const spent = summary?.byCategory.find((s) => s.categoryId === c.id)?.total ?? 0;
              return (
                <div key={c.id} className="budget-item">
                  <div className="budget-item-header">
                    <div className="budget-item-left">
                      <span className="budget-item-icon">{c.icon ?? '📦'}</span>
                      <span className="budget-item-name">{c.name}</span>
                    </div>
                    <span className="budget-item-amounts" style={{ color: 'var(--text-3)' }}>
                      {spent.toLocaleString('ro-RO', { maximumFractionDigits: 0 })} RON cheltuit
                    </span>
                  </div>
                  <div className="budget-bar-track">
                    <div style={{ width: '0%' }} />
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 4 }}>
                    Niciun buget setat
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Modal setare bugete ── */}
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
