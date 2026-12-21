import { useState, useEffect, useCallback } from 'react';
import api from '../lib/api';
import { useToast } from '../context/ToastContext';
import type { SavingGoal, SavingsDeposit, PaginatedDeposits, BalanceSummary } from '../types';
import { formatMoney, formatDate, DEFAULT_CURRENCY } from '../lib/format';

function fmt(n: number) {
  return formatMoney(n, undefined, { decimals: 0 });
}

function todayString() {
  return new Date().toISOString().split('T')[0];
}

// ─── Add deposit modal ───
interface DepositModalProps {
  onClose: () => void;
  onSaved: () => void;
}

function DepositModal({ onClose, onSaved }: DepositModalProps) {
  const { showToast } = useToast();
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card'>('card');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(todayString());
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    const parsed = parseFloat(amount);
    if (!amount || isNaN(parsed) || parsed <= 0) {
      showToast('Amount must be positive', 'error');
      return;
    }

    setSaving(true);
    try {
      await api.post('/finance/savings-deposits', {
        amount: parsed,
        paymentMethod,
        note: note.trim() || null,
        date,
      });
      showToast('Added to savings ✓');
      onSaved();
      onClose();
    } catch (err: unknown) {
      const axiosError = err as { response?: { data?: { error?: string } } };
      showToast(axiosError?.response?.data?.error ?? "Couldn't save it", 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <span className="modal-title">Add to savings</span>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        <div className="modal-body">
          <div className="amount-wrapper" style={{ marginBottom: 12 }}>
            <input
              className="amount-input"
              type="number"
              inputMode="decimal"
              placeholder="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              min="0.01"
              step="0.01"
              autoFocus
            />
            <span className="amount-currency">{DEFAULT_CURRENCY}</span>
          </div>

          {/* Cash/Card toggle */}
          <div className="payment-toggle" style={{ marginBottom: 12 }}>
            <button
              className={`payment-btn ${paymentMethod === 'cash' ? 'active' : ''}`}
              onClick={() => setPaymentMethod('cash')}
              type="button"
            >
              💵 Cash
            </button>
            <button
              className={`payment-btn ${paymentMethod === 'card' ? 'active' : ''}`}
              onClick={() => setPaymentMethod('card')}
              type="button"
            >
              💳 Card
            </button>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Note (optional)</label>
              <input
                type="text"
                placeholder="e.g. monthly savings..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={200}
              />
            </div>
            <div className="form-group">
              <label>Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                style={{ colorScheme: 'dark' }}
              />
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={handleSave} disabled={saving} style={{ padding: '12px' }}>
            {saving ? 'Saving...' : '→ Add to savings'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Create/edit goal modal ───
interface GoalModalProps {
  onClose: () => void;
  onSaved: () => void;
  editGoal?: SavingGoal | null;
  nextPriority: number;
}

function GoalModal({ onClose, onSaved, editGoal, nextPriority }: GoalModalProps) {
  const { showToast } = useToast();
  const [name, setName] = useState(editGoal?.name ?? '');
  const [targetAmount, setTargetAmount] = useState(editGoal ? String(editGoal.targetAmount) : '');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!name.trim()) { showToast('Your goal needs a name', 'error'); return; }
    const amount = parseFloat(targetAmount);
    if (!targetAmount || isNaN(amount) || amount <= 0) {
      showToast('Target amount must be positive', 'error');
      return;
    }

    setSaving(true);
    try {
      if (editGoal) {
        await api.put(`/finance/goals/${editGoal.id}`, { name: name.trim(), targetAmount: amount });
        showToast('Goal updated ✓');
      } else {
        await api.post('/finance/goals', {
          name: name.trim(),
          targetAmount: amount,
          priority: nextPriority,
        });
        showToast('Goal created ✓');
      }
      onSaved();
      onClose();
    } catch (err: unknown) {
      const axiosError = err as { response?: { data?: { error?: string } } };
      showToast(axiosError?.response?.data?.error ?? "Couldn't save it", 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <span className="modal-title">{editGoal ? '✏️ Edit goal' : '🎯 New goal'}</span>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        <div className="modal-body">
          <div className="form-group">
            <label>Goal name</label>
            <input
              type="text"
              placeholder='e.g. "Laptop", "Summer trip", "Emergency fund"'
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              autoFocus
            />
          </div>

          <div className="form-group">
            <label>Target amount ({DEFAULT_CURRENCY})</label>
            <input
              type="number"
              inputMode="decimal"
              placeholder="e.g. 3000"
              min="1"
              step="1"
              value={targetAmount}
              onChange={(e) => setTargetAmount(e.target.value)}
            />
          </div>

          <p style={{ fontSize: 12, color: 'var(--text-3)', lineHeight: 1.5, marginTop: 4 }}>
            Progress fills up automatically from your savings, in priority order.
          </p>
        </div>

        <div className="modal-footer">
          <button className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={handleSave} disabled={saving} style={{ padding: '12px' }}>
            {saving ? 'Saving...' : editGoal ? 'Update' : 'Create goal'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Confirm goal purchase modal ───
interface CompleteModalProps {
  goal: SavingGoal;
  onClose: () => void;
  onCompleted: () => void;
}

function CompleteModal({ goal, onClose, onCompleted }: CompleteModalProps) {
  const { showToast } = useToast();
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card'>('card');
  const [loading, setLoading] = useState(false);

  const handleComplete = async () => {
    setLoading(true);
    try {
      await api.post(`/finance/goals/${goal.id}/complete`, { paymentMethod });
      showToast(`"${goal.name}" marked as bought 🎉`);
      onCompleted();
      onClose();
    } catch (err: unknown) {
      const axiosError = err as { response?: { data?: { error?: string } } };
      showToast(axiosError?.response?.data?.error ?? 'Something went wrong', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <span className="modal-title">🏆 Bought it!</span>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        <div className="modal-body">
          <p style={{ marginBottom: 16, lineHeight: 1.6 }}>
            Mark <strong>"{goal.name}"</strong> as bought?<br />
            {fmt(goal.targetAmount)} will show up as an expense in Activity.
          </p>

          <div className="payment-toggle">
            <button
              className={`payment-btn ${paymentMethod === 'cash' ? 'active' : ''}`}
              onClick={() => setPaymentMethod('cash')}
              type="button"
            >
              💵 Paid cash
            </button>
            <button
              className={`payment-btn ${paymentMethod === 'card' ? 'active' : ''}`}
              onClick={() => setPaymentMethod('card')}
              type="button"
            >
              💳 Paid by card
            </button>
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={handleComplete} disabled={loading} style={{ padding: '12px' }}>
            {loading ? 'Processing...' : '✓ Confirm purchase'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main page ───
export function SavingsPage() {
  const { showToast } = useToast();

  const [goals, setGoals] = useState<SavingGoal[]>([]);
  const [deposits, setDeposits] = useState<SavingsDeposit[]>([]);
  const [balance, setBalance] = useState<BalanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [depositsPage, setDepositsPage] = useState(1);
  const [depositsTotalPages, setDepositsTotalPages] = useState(1);
  const [loadingMoreDeposits, setLoadingMoreDeposits] = useState(false);

  const [showDepositModal, setShowDepositModal] = useState(false);
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [editGoal, setEditGoal] = useState<SavingGoal | null>(null);
  const [completeGoal, setCompleteGoal] = useState<SavingGoal | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmDeleteDepositId, setConfirmDeleteDepositId] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [goalsRes, depositsRes, balanceRes] = await Promise.all([
        api.get<SavingGoal[]>('/finance/goals'),
        api.get<PaginatedDeposits>('/finance/savings-deposits?page=1&limit=10'),
        api.get<BalanceSummary>('/finance/balance'),
      ]);
      setGoals(goalsRes.data);
      setDeposits(depositsRes.data.data);
      setDepositsPage(1);
      setDepositsTotalPages(depositsRes.data.pagination.totalPages);
      setBalance(balanceRes.data);
    } catch {
      showToast("Couldn't load your savings", 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const loadMoreDeposits = async () => {
    setLoadingMoreDeposits(true);
    try {
      const nextPage = depositsPage + 1;
      const res = await api.get<PaginatedDeposits>(`/finance/savings-deposits?page=${nextPage}&limit=10`);
      setDeposits((prev) => [...prev, ...res.data.data]);
      setDepositsPage(nextPage);
    } catch {
      showToast("Couldn't load more", 'error');
    } finally {
      setLoadingMoreDeposits(false);
    }
  };

  const handleDeleteDeposit = async (id: string) => {
    try {
      await api.delete(`/finance/savings-deposits/${id}`);
      showToast('Deposit deleted');
      setConfirmDeleteDepositId(null);
      fetchAll();
    } catch {
      showToast("Couldn't delete it", 'error');
    }
  };

  const handleDeleteGoal = async (id: string) => {
    try {
      await api.delete(`/finance/goals/${id}`);
      showToast('Goal deleted');
      setConfirmDeleteId(null);
      fetchAll();
    } catch {
      showToast("Couldn't delete it", 'error');
    }
  };

  const activeGoals = goals.filter((g) => !g.isCompleted);
  const completedGoals = goals.filter((g) => g.isCompleted);
  const nextPriority = activeGoals.length > 0
    ? Math.max(...activeGoals.map((g) => g.priority)) + 1
    : 1;

  return (
    <div className="container" style={{ paddingBottom: 24 }}>
      {/* ── Header with savings balance ── */}
      <div className="page-header">
        <h1 className="page-title">Savings</h1>
        <button
          className="btn-primary"
          onClick={() => setShowDepositModal(true)}
          style={{ fontSize: 13, padding: '8px 14px' }}
        >
          + Add
        </button>
      </div>

      {/* Savings balance card */}
      {!loading && balance && (
        <div className="balance-card">
          <div className="balance-card-row">
            <div className="balance-col">
              <span className="balance-col-label">Total savings</span>
              <span className="balance-col-amount savings">{fmt(balance.totalSavings)}</span>
            </div>
            <div className="balance-col">
              <span className="balance-col-label">Total deposits</span>
              <span className="balance-col-amount neutral">{fmt(balance.totalDeposits)}</span>
            </div>
            <div className="balance-col">
              <span className="balance-col-label">Spent from savings</span>
              <span className="balance-col-amount expense">{fmt(balance.completedGoalsAmount)}</span>
            </div>
          </div>
        </div>
      )}

      {/* ── Goals ── */}
      <div className="dash-section">
        <div className="dash-section-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>🎯 Savings goals</span>
          <button
            className="btn-ghost"
            onClick={() => { setEditGoal(null); setShowGoalModal(true); }}
            style={{ fontSize: 12, padding: '6px 10px' }}
          >
            + New goal
          </button>
        </div>

        {loading ? (
          <div className="loading-state"><div className="spinner" /></div>
        ) : activeGoals.length === 0 && completedGoals.length === 0 ? (
          <div className="empty-state" style={{ padding: '16px 0' }}>
            <div className="empty-state-icon">🎯</div>
            <p>No goals yet. Set your first one!</p>
          </div>
        ) : (
          <>
            {/* Active goals */}
            {activeGoals.map((goal, index) => {
              const pct = goal.progressPercent;
              const isReady = pct >= 100;

              return (
                <div key={goal.id} className={`goal-card ${isReady ? 'ready' : ''}`}>
                  <div className="goal-card-header">
                    <div className="goal-card-name-row">
                      <span className="goal-priority-badge">#{index + 1}</span>
                      <span className="goal-card-name">{goal.name}</span>
                    </div>
                    <div className="goal-card-actions-row">
                      <button
                        className="btn-ghost"
                        style={{ padding: '5px 8px', fontSize: 12 }}
                        onClick={() => { setEditGoal(goal); setShowGoalModal(true); }}
                      >
                        ✏️
                      </button>
                      {confirmDeleteId === goal.id ? (
                        <>
                          <button className="btn-danger" style={{ fontSize: 11 }} onClick={() => handleDeleteGoal(goal.id)}>
                            Confirm
                          </button>
                          <button className="btn-ghost" style={{ fontSize: 11 }} onClick={() => setConfirmDeleteId(null)}>
                            No
                          </button>
                        </>
                      ) : (
                        <button
                          className="btn-ghost"
                          style={{ padding: '5px 8px', fontSize: 12 }}
                          onClick={() => setConfirmDeleteId(goal.id)}
                        >
                          🗑️
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Progress */}
                  <div className="goal-progress-row">
                    <span className="goal-current">{fmt(goal.currentAmount)}</span>
                    <span className="goal-pct">{pct}%</span>
                    <span className="goal-target">of {fmt(goal.targetAmount)}</span>
                  </div>
                  <div className="goal-bar-track">
                    <div
                      className={`goal-bar-fill ${isReady ? 'ready' : ''}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  {/* Bought button */}
                  {isReady && (
                    <button
                      className="btn-primary"
                      onClick={() => setCompleteGoal(goal)}
                      style={{ marginTop: 10, padding: '10px', fontSize: 13 }}
                    >
                      🏆 Bought it / Done
                    </button>
                  )}
                </div>
              );
            })}

            {/* Completed goals */}
            {completedGoals.length > 0 && (
              <>
                <div style={{ fontSize: 12, color: 'var(--text-3)', margin: '16px 0 8px', fontWeight: 600 }}>
                  ✓ Completed
                </div>
                {completedGoals.map((goal) => (
                  <div key={goal.id} className="goal-card completed">
                    <div className="goal-card-header">
                      <span className="goal-card-name">{goal.name}</span>
                      <span className="goal-card-badge done">✓ Bought</span>
                    </div>
                    <div className="goal-progress-row">
                      <span className="goal-target">{fmt(goal.targetAmount)}</span>
                    </div>
                  </div>
                ))}
              </>
            )}
          </>
        )}
      </div>

      {/* ── Deposit history ── */}
      <div className="dash-section">
        <div className="dash-section-title">📥 Deposit history</div>

        {loading ? (
          <div className="loading-state"><div className="spinner" /></div>
        ) : deposits.length === 0 ? (
          <div className="empty-state" style={{ padding: '16px 0' }}>
            <div className="empty-state-icon">💰</div>
            <p>No deposits yet. Tap "Add" to stash some cash.</p>
          </div>
        ) : (
          <>
            <div className="txn-list">
              {deposits.map((dep) => (
                <div key={dep.id} className="txn-item">
                  <div className="txn-main">
                    <div className="txn-icon">🏦</div>
                    <div className="txn-info">
                      <div className="txn-category">Savings deposit</div>
                      {dep.note && <div className="txn-sub-note">{dep.note}</div>}
                      <div className="txn-payment-badge">
                        {dep.paymentMethod === 'cash' ? '💵 Cash' : '💳 Card'}
                      </div>
                    </div>
                    <div className="txn-right">
                      <span className="txn-amount savings">+{fmt(dep.amount)}</span>
                      <span className="txn-date">{formatDate(dep.date)}</span>
                    </div>
                  </div>

                  {confirmDeleteDepositId === dep.id ? (
                    <div className="txn-actions">
                      <div className="confirm-row">
                        <span>Sure?</span>
                        <button className="btn-danger" onClick={() => handleDeleteDeposit(dep.id)}>
                          Delete
                        </button>
                        <button className="btn-ghost" onClick={() => setConfirmDeleteDepositId(null)}>
                          No
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      className="btn-ghost"
                      style={{ fontSize: 11, padding: '4px 8px', marginLeft: 'auto', display: 'block' }}
                      onClick={() => setConfirmDeleteDepositId(dep.id)}
                    >
                      🗑️
                    </button>
                  )}
                </div>
              ))}
            </div>

            {depositsPage < depositsTotalPages && (
              <button
                className="load-more-btn"
                onClick={loadMoreDeposits}
                disabled={loadingMoreDeposits}
              >
                {loadingMoreDeposits ? 'Loading...' : 'Load more'}
              </button>
            )}
          </>
        )}
      </div>

      {/* Modals */}
      {showDepositModal && (
        <DepositModal
          onClose={() => setShowDepositModal(false)}
          onSaved={fetchAll}
        />
      )}

      {showGoalModal && (
        <GoalModal
          onClose={() => { setShowGoalModal(false); setEditGoal(null); }}
          onSaved={fetchAll}
          editGoal={editGoal}
          nextPriority={nextPriority}
        />
      )}

      {completeGoal && (
        <CompleteModal
          goal={completeGoal}
          onClose={() => setCompleteGoal(null)}
          onCompleted={fetchAll}
        />
      )}
    </div>
  );
}
