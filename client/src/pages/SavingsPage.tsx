import { useState, useEffect, useCallback } from 'react';
import api from '../lib/api';
import { useToast } from '../context/ToastContext';
import type { SavingGoal, SavingsDeposit, PaginatedDeposits, BalanceSummary } from '../types';

function fmt(n: number) {
  return n.toLocaleString('ro-RO', { minimumFractionDigits: 0, maximumFractionDigits: 0 }) + ' RON';
}

function todayString() {
  return new Date().toISOString().split('T')[0];
}

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short', year: 'numeric' });
}

// ─── Modal adăugare depozit ───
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
      showToast('Suma trebuie să fie pozitivă', 'error');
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
      showToast('Economii adăugate ✓');
      onSaved();
      onClose();
    } catch (err: unknown) {
      const axiosError = err as { response?: { data?: { error?: string } } };
      showToast(axiosError?.response?.data?.error ?? 'Eroare la salvare', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <span className="modal-title">Adaugă economii</span>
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
            <span className="amount-currency">RON</span>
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
              <label>Notă (opțional)</label>
              <input
                type="text"
                placeholder="ex: economii lunar..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={200}
              />
            </div>
            <div className="form-group">
              <label>Dată</label>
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
          <button className="btn-ghost" onClick={onClose}>Anulează</button>
          <button className="btn-primary" onClick={handleSave} disabled={saving} style={{ padding: '12px' }}>
            {saving ? 'Se salvează...' : '→ Adaugă la economii'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Modal creare/editare goal ───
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
    if (!name.trim()) { showToast('Numele goal-ului e obligatoriu', 'error'); return; }
    const amount = parseFloat(targetAmount);
    if (!targetAmount || isNaN(amount) || amount <= 0) {
      showToast('Suma țintă trebuie să fie pozitivă', 'error');
      return;
    }

    setSaving(true);
    try {
      if (editGoal) {
        await api.put(`/finance/goals/${editGoal.id}`, { name: name.trim(), targetAmount: amount });
        showToast('Goal actualizat ✓');
      } else {
        await api.post('/finance/goals', {
          name: name.trim(),
          targetAmount: amount,
          priority: nextPriority,
        });
        showToast('Goal creat ✓');
      }
      onSaved();
      onClose();
    } catch (err: unknown) {
      const axiosError = err as { response?: { data?: { error?: string } } };
      showToast(axiosError?.response?.data?.error ?? 'Eroare la salvare', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <span className="modal-title">{editGoal ? '✏️ Editează goal' : '🎯 Goal nou'}</span>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        <div className="modal-body">
          <div className="form-group">
            <label>Nume goal</label>
            <input
              type="text"
              placeholder='ex: "Laptop", "Vacanță", "Fond urgență"'
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              autoFocus
            />
          </div>

          <div className="form-group">
            <label>Sumă țintă (RON)</label>
            <input
              type="number"
              inputMode="decimal"
              placeholder="ex: 3000"
              min="1"
              step="1"
              value={targetAmount}
              onChange={(e) => setTargetAmount(e.target.value)}
            />
          </div>

          <p style={{ fontSize: 12, color: 'var(--text-3)', lineHeight: 1.5, marginTop: 4 }}>
            Bara de progres se completează automat din economii, în ordinea priorității.
          </p>
        </div>

        <div className="modal-footer">
          <button className="btn-ghost" onClick={onClose}>Anulează</button>
          <button className="btn-primary" onClick={handleSave} disabled={saving} style={{ padding: '12px' }}>
            {saving ? 'Se salvează...' : editGoal ? 'Actualizează' : 'Creează goal'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Modal confirmare cumpărare goal ───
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
      showToast(`"${goal.name}" marcat ca cumpărat 🎉`);
      onCompleted();
      onClose();
    } catch (err: unknown) {
      const axiosError = err as { response?: { data?: { error?: string } } };
      showToast(axiosError?.response?.data?.error ?? 'Eroare', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <span className="modal-title">🏆 Cumpărat!</span>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        <div className="modal-body">
          <p style={{ marginBottom: 16, lineHeight: 1.6 }}>
            Marchezi <strong>"{goal.name}"</strong> ca și cumpărat?<br />
            {fmt(goal.targetAmount)} vor apărea ca cheltuială în Tranzacții.
          </p>

          <div className="payment-toggle">
            <button
              className={`payment-btn ${paymentMethod === 'cash' ? 'active' : ''}`}
              onClick={() => setPaymentMethod('cash')}
              type="button"
            >
              💵 Am plătit cash
            </button>
            <button
              className={`payment-btn ${paymentMethod === 'card' ? 'active' : ''}`}
              onClick={() => setPaymentMethod('card')}
              type="button"
            >
              💳 Am plătit cu card
            </button>
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn-ghost" onClick={onClose}>Anulează</button>
          <button className="btn-primary" onClick={handleComplete} disabled={loading} style={{ padding: '12px' }}>
            {loading ? 'Se procesează...' : '✓ Confirmă cumpărarea'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Pagina principală ───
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
      showToast('Eroare la încărcarea datelor', 'error');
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
      showToast('Eroare la încărcare', 'error');
    } finally {
      setLoadingMoreDeposits(false);
    }
  };

  const handleDeleteDeposit = async (id: string) => {
    try {
      await api.delete(`/finance/savings-deposits/${id}`);
      showToast('Depozit șters');
      setConfirmDeleteDepositId(null);
      fetchAll();
    } catch {
      showToast('Eroare la ștergere', 'error');
    }
  };

  const handleDeleteGoal = async (id: string) => {
    try {
      await api.delete(`/finance/goals/${id}`);
      showToast('Goal șters');
      setConfirmDeleteId(null);
      fetchAll();
    } catch {
      showToast('Eroare la ștergere', 'error');
    }
  };

  const activeGoals = goals.filter((g) => !g.isCompleted);
  const completedGoals = goals.filter((g) => g.isCompleted);
  const nextPriority = activeGoals.length > 0
    ? Math.max(...activeGoals.map((g) => g.priority)) + 1
    : 1;

  return (
    <div className="container" style={{ paddingBottom: 24 }}>
      {/* ── Header cu sold economii ── */}
      <div className="page-header">
        <h1 className="page-title">Economii</h1>
        <button
          className="btn-primary"
          onClick={() => setShowDepositModal(true)}
          style={{ fontSize: 13, padding: '8px 14px' }}
        >
          + Adaugă
        </button>
      </div>

      {/* Card sold economii */}
      {!loading && balance && (
        <div className="balance-card">
          <div className="balance-card-row">
            <div className="balance-col">
              <span className="balance-col-label">Total economii</span>
              <span className="balance-col-amount savings">{fmt(balance.totalSavings)}</span>
            </div>
            <div className="balance-col">
              <span className="balance-col-label">Depozite totale</span>
              <span className="balance-col-amount neutral">{fmt(balance.totalDeposits)}</span>
            </div>
            <div className="balance-col">
              <span className="balance-col-label">Cheltuit din economii</span>
              <span className="balance-col-amount expense">{fmt(balance.completedGoalsAmount)}</span>
            </div>
          </div>
        </div>
      )}

      {/* ── Goals ── */}
      <div className="dash-section">
        <div className="dash-section-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>🎯 Obiective de economisire</span>
          <button
            className="btn-ghost"
            onClick={() => { setEditGoal(null); setShowGoalModal(true); }}
            style={{ fontSize: 12, padding: '6px 10px' }}
          >
            + Goal nou
          </button>
        </div>

        {loading ? (
          <div className="loading-state"><div className="spinner" /></div>
        ) : activeGoals.length === 0 && completedGoals.length === 0 ? (
          <div className="empty-state" style={{ padding: '16px 0' }}>
            <div className="empty-state-icon">🎯</div>
            <p>Niciun goal creat. Adaugă primul tău obiectiv!</p>
          </div>
        ) : (
          <>
            {/* Goals active */}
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
                            Confirmă
                          </button>
                          <button className="btn-ghost" style={{ fontSize: 11 }} onClick={() => setConfirmDeleteId(null)}>
                            Nu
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
                    <span className="goal-target">din {fmt(goal.targetAmount)}</span>
                  </div>
                  <div className="goal-bar-track">
                    <div
                      className={`goal-bar-fill ${isReady ? 'ready' : ''}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  {/* Buton cumpărat */}
                  {isReady && (
                    <button
                      className="btn-primary"
                      onClick={() => setCompleteGoal(goal)}
                      style={{ marginTop: 10, padding: '10px', fontSize: 13 }}
                    >
                      🏆 Am cumpărat / Done
                    </button>
                  )}
                </div>
              );
            })}

            {/* Goals completate */}
            {completedGoals.length > 0 && (
              <>
                <div style={{ fontSize: 12, color: 'var(--text-3)', margin: '16px 0 8px', fontWeight: 600 }}>
                  ✓ Completate
                </div>
                {completedGoals.map((goal) => (
                  <div key={goal.id} className="goal-card completed">
                    <div className="goal-card-header">
                      <span className="goal-card-name">{goal.name}</span>
                      <span className="goal-card-badge done">✓ Cumpărat</span>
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

      {/* ── Istoric depozite ── */}
      <div className="dash-section">
        <div className="dash-section-title">📥 Istoric depozite</div>

        {loading ? (
          <div className="loading-state"><div className="spinner" /></div>
        ) : deposits.length === 0 ? (
          <div className="empty-state" style={{ padding: '16px 0' }}>
            <div className="empty-state-icon">💰</div>
            <p>Niciun depozit încă. Apasă "Adaugă" ca să pui bani la economii.</p>
          </div>
        ) : (
          <>
            <div className="txn-list">
              {deposits.map((dep) => (
                <div key={dep.id} className="txn-item">
                  <div className="txn-main">
                    <div className="txn-icon">🏦</div>
                    <div className="txn-info">
                      <div className="txn-category">Depozit economii</div>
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
                        <span>Ești sigur?</span>
                        <button className="btn-danger" onClick={() => handleDeleteDeposit(dep.id)}>
                          Șterge
                        </button>
                        <button className="btn-ghost" onClick={() => setConfirmDeleteDepositId(null)}>
                          Nu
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
                {loadingMoreDeposits ? 'Se încarcă...' : 'Încarcă mai multe'}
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
