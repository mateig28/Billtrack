import { useState, useEffect, useCallback } from 'react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { TransactionForm } from '../components/TransactionForm';
import type { SavingGoal, Category } from '../types';

// ─── Skeleton
function Skeleton({ h = 140 }: { h?: number }) {
  return <div className="skeleton" style={{ height: h, borderRadius: 14, marginBottom: 12 }} />;
}

// ─── Formatare sumă
function fmt(n: number) {
  return n.toLocaleString('ro-RO', { minimumFractionDigits: 0, maximumFractionDigits: 0 }) + ' RON';
}

// ─── Formatare dată deadline
function fmtDeadline(d: string | null) {
  if (!d) return null;
  return new Date(d).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long', year: 'numeric' });
}

// ─── Modal creare/editare goal
interface GoalModalProps {
  categories: Category[];
  onClose: () => void;
  onSaved: () => void;
  editGoal?: SavingGoal | null;
}

function GoalModal({ categories, onClose, onSaved, editGoal }: GoalModalProps) {
  const { showToast } = useToast();

  // Subcategoriile din categoria "Economii"
  const economiiCat = categories.find((c) => c.name === 'Economii' && c.type === 'expense');
  const economiiSubs = economiiCat?.subcategories ?? [];

  const [name, setName] = useState(editGoal?.name ?? '');
  const [targetAmount, setTargetAmount] = useState(editGoal ? String(editGoal.targetAmount) : '');
  const [deadline, setDeadline] = useState(
    editGoal?.deadline ? editGoal.deadline.split('T')[0] : ''
  );
  const [linkedSubcategoryId, setLinkedSubcategoryId] = useState(
    editGoal?.linkedSubcategoryId ?? ''
  );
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
      const payload = {
        name: name.trim(),
        targetAmount: amount,
        deadline: deadline || null,
        linkedSubcategoryId: linkedSubcategoryId || null,
      };

      if (editGoal) {
        await api.put(`/finance/goals/${editGoal.id}`, payload);
        showToast('Goal actualizat ✓');
      } else {
        await api.post('/finance/goals', payload);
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
              placeholder='ex: "Laptop IdeaPad 14AKP10"'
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
              placeholder="4100"
              min="1"
              step="1"
              value={targetAmount}
              onChange={(e) => setTargetAmount(e.target.value)}
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Deadline (opțional)</label>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                style={{ colorScheme: 'dark' }}
              />
            </div>

            <div className="form-group">
              <label>Subcategorie Economii</label>
              <select
                value={linkedSubcategoryId}
                onChange={(e) => setLinkedSubcategoryId(e.target.value)}
              >
                <option value="">— fără legătură —</option>
                {economiiSubs.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          </div>

          {linkedSubcategoryId && (
            <p style={{ fontSize: 12, color: 'var(--text-3)', lineHeight: 1.5 }}>
              Progresul va fi calculat automat din cheltuielile din subcategoria selectată.
            </p>
          )}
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

// ─── Card individual goal
interface GoalCardProps {
  goal: SavingGoal;
  categories: Category[];
  isAdmin: boolean;
  onRefresh: () => void;
  onEdit: (goal: SavingGoal) => void;
}

function GoalCard({ goal, categories, isAdmin, onRefresh, onEdit }: GoalCardProps) {
  const { showToast } = useToast();
  const [showAddFunds, setShowAddFunds] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const pct = Math.min(100, goal.progressPercent);
  const isCompleted = goal.isCompleted || goal.currentAmount >= goal.targetAmount;
  const deadline = fmtDeadline(goal.deadline);

  // Găsim categoria Economii și subcategoria linked pentru "Adaugă fonduri"
  const economiiCat = categories.find((c) => c.name === 'Economii' && c.type === 'expense');

  const handleDelete = async () => {
    try {
      await api.delete(`/finance/goals/${goal.id}`);
      showToast('Goal șters');
      onRefresh();
    } catch {
      showToast('Eroare la ștergere', 'error');
    }
  };

  const handleMarkComplete = async () => {
    try {
      await api.put(`/finance/goals/${goal.id}`, { isCompleted: true });
      showToast('Goal marcat ca finalizat 🎉');
      onRefresh();
    } catch {
      showToast('Eroare', 'error');
    }
  };

  return (
    <div className={`goal-card ${isCompleted ? 'completed' : ''}`}>
      {/* Confetti banner pe goal completat */}
      {isCompleted && (
        <div className="confetti-wrap">🎉 🏆 🎉</div>
      )}

      <div className="goal-card-header">
        <span className="goal-card-name">{goal.name}</span>
        <span className={`goal-card-badge ${isCompleted ? 'done' : 'active'}`}>
          {isCompleted ? '✓ Completat' : 'Activ'}
        </span>
      </div>

      {/* Progress */}
      <div className="goal-progress-row">
        <span className="goal-current">{fmt(goal.currentAmount)}</span>
        <span className="goal-pct">{pct}%</span>
        <span className="goal-target">din {fmt(goal.targetAmount)}</span>
      </div>
      <div className="goal-bar-track">
        <div className="goal-bar-fill" style={{ width: `${pct}%` }} />
      </div>

      {/* Meta: deadline + subcategorie */}
      <div className="goal-meta">
        {deadline && <span>📅 {deadline}</span>}
        {goal.linkedSubcategory && <span>🔗 {goal.linkedSubcategory.name}</span>}
        {!deadline && !goal.linkedSubcategory && (
          <span style={{ color: 'var(--text-3)', fontStyle: 'italic' }}>Fără deadline sau legătură</span>
        )}
      </div>

      {/* Acțiuni admin */}
      {isAdmin && !isCompleted && (
        <div className="goal-card-actions">
          <button
            className="btn-add-funds"
            onClick={() => setShowAddFunds((v) => !v)}
          >
            + Adaugă fonduri
          </button>
          <button
            className="btn-ghost"
            style={{ padding: '9px 12px', fontSize: 13 }}
            onClick={() => onEdit(goal)}
          >
            ✏️
          </button>
          {confirmDelete ? (
            <>
              <button className="btn-danger" onClick={handleDelete} style={{ fontSize: 12 }}>
                Confirmă
              </button>
              <button className="btn-ghost" onClick={() => setConfirmDelete(false)} style={{ fontSize: 12 }}>
                Nu
              </button>
            </>
          ) : (
            <button className="btn-delete-goal" onClick={() => setConfirmDelete(true)}>
              🗑️
            </button>
          )}
        </div>
      )}

      {/* Buton "Marchează completat" pentru admin când e aproape de țintă */}
      {isAdmin && !isCompleted && pct >= 95 && (
        <button
          className="btn-primary"
          onClick={handleMarkComplete}
          style={{ marginTop: 8, padding: '9px', fontSize: 13 }}
        >
          🏆 Marchează ca finalizat
        </button>
      )}

      {/* Form inline "Adaugă fonduri" — pre-completat cu categoria Economii */}
      {showAddFunds && economiiCat && (
        <div className="add-funds-form">
          <TransactionForm
            onSuccess={() => { setShowAddFunds(false); onRefresh(); }}
            presetCategoryId={economiiCat.id}
            presetSubcategoryId={goal.linkedSubcategoryId ?? undefined}
            presetType="expense"
            compact
          />
        </div>
      )}
    </div>
  );
}

// ─── Pagina principală
export function GoalsPage() {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();

  const [goals, setGoals] = useState<SavingGoal[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editGoal, setEditGoal] = useState<SavingGoal | null>(null);

  // Sugestie primul goal — se arată dacă nu există niciun goal și e admin
  const [dismissedSuggest, setDismissedSuggest] = useState(
    () => localStorage.getItem('bt_suggest_dismissed') === '1'
  );

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [goalsRes, catsRes] = await Promise.all([
        api.get<SavingGoal[]>('/finance/goals'),
        api.get<Category[]>('/finance/categories'),
      ]);
      setGoals(goalsRes.data);
      setCategories(catsRes.data);
    } catch {
      showToast('Eroare la încărcarea goals-urilor', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const activeGoals = goals.filter((g) => !g.isCompleted && g.currentAmount < g.targetAmount);
  const completedGoals = goals.filter((g) => g.isCompleted || g.currentAmount >= g.targetAmount);

  const handleSuggestLaptop = () => {
    setShowModal(true);
    setEditGoal(null);
  };

  const dismissSuggest = () => {
    localStorage.setItem('bt_suggest_dismissed', '1');
    setDismissedSuggest(true);
  };

  return (
    <div className="container" style={{ paddingBottom: 24 }}>
      {/* ── Header ── */}
      <div className="page-header">
        <h1 className="page-title">Goals</h1>
        {isAdmin && (
          <button
            className="btn-ghost"
            onClick={() => { setEditGoal(null); setShowModal(true); }}
            style={{ fontSize: 13 }}
          >
            + Nou
          </button>
        )}
      </div>

      {/* ── Sugestie primul goal ── */}
      {!loading && goals.length === 0 && isAdmin && !dismissedSuggest && (
        <div className="first-goal-suggest">
          <p>
            🎯 Prima dată? Sugerăm să creezi goal-ul<br />
            <strong>„Laptop IdeaPad Slim 5 14AKP10"</strong> cu target <strong>4.100 RON</strong>
          </p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
            <button className="btn-primary" onClick={handleSuggestLaptop} style={{ padding: '9px 16px', fontSize: 13 }}>
              Creează acest goal
            </button>
            <button className="btn-ghost" onClick={dismissSuggest} style={{ padding: '9px 16px', fontSize: 13 }}>
              Ignoră
            </button>
          </div>
        </div>
      )}

      {/* ── Loading ── */}
      {loading ? (
        <>
          <Skeleton h={160} />
          <Skeleton h={160} />
        </>
      ) : goals.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">🎯</div>
          <p>Niciun goal creat încă.</p>
          {isAdmin && (
            <button
              className="btn-primary"
              onClick={() => setShowModal(true)}
              style={{ marginTop: 16, maxWidth: 200 }}
            >
              + Creează primul goal
            </button>
          )}
        </div>
      ) : (
        <>
          {/* ── Goals active ── */}
          {activeGoals.length > 0 && (
            <>
              <div className="goals-section-title">🎯 Obiective active</div>
              <div className="goals-grid">
                {activeGoals.map((goal) => (
                  <GoalCard
                    key={goal.id}
                    goal={goal}
                    categories={categories}
                    isAdmin={isAdmin}
                    onRefresh={fetchData}
                    onEdit={(g) => { setEditGoal(g); setShowModal(true); }}
                  />
                ))}
              </div>
            </>
          )}

          {/* ── Goals completate ── */}
          {completedGoals.length > 0 && (
            <>
              <div className="goals-section-title">🏆 Obiective completate</div>
              <div className="goals-grid">
                {completedGoals.map((goal) => (
                  <GoalCard
                    key={goal.id}
                    goal={goal}
                    categories={categories}
                    isAdmin={isAdmin}
                    onRefresh={fetchData}
                    onEdit={(g) => { setEditGoal(g); setShowModal(true); }}
                  />
                ))}
              </div>
            </>
          )}
        </>
      )}

      {/* ── Modal creare/editare ── */}
      {showModal && (
        <GoalModal
          categories={categories}
          onClose={() => { setShowModal(false); setEditGoal(null); }}
          onSaved={fetchData}
          editGoal={editGoal}
        />
      )}
    </div>
  );
}
