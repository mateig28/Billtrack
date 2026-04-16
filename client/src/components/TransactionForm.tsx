import { useState, useEffect } from 'react';
import api from '../lib/api';
import { useToast } from '../context/ToastContext';
import type { Category, Transaction, TransactionPayload } from '../types';

interface Props {
  onSuccess: () => void;
  editTransaction?: Transaction | null;
  onCancelEdit?: () => void;
  presetCategoryId?: string;
  presetSubcategoryId?: string;
  presetType?: 'expense' | 'income' | 'savings';
  compact?: boolean;
}

function todayString() {
  return new Date().toISOString().split('T')[0];
}

export function TransactionForm({
  onSuccess,
  editTransaction,
  onCancelEdit,
  presetCategoryId,
  presetSubcategoryId,
  presetType,
  compact = false,
}: Props) {
  const { showToast } = useToast();

  const [type, setType] = useState<'expense' | 'income' | 'savings'>(presetType ?? 'expense');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState(presetCategoryId ?? '');
  const [subcategoryId, setSubcategoryId] = useState(presetSubcategoryId ?? '');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(todayString());
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card'>('card');
  const [isPending, setIsPending] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingCats, setLoadingCats] = useState(true);

  const isEditing = !!editTransaction;
  const lockedType = !!presetCategoryId;

  useEffect(() => {
    api
      .get<Category[]>('/finance/categories')
      .then((res) => setCategories(res.data))
      .catch(() => showToast('Nu s-au putut încărca categoriile', 'error'))
      .finally(() => setLoadingCats(false));
  }, []);

  // Pre-populare la editare
  useEffect(() => {
    if (editTransaction) {
      setType(editTransaction.type);
      setAmount(String(editTransaction.amount));
      setCategoryId(editTransaction.categoryId);
      setSubcategoryId(editTransaction.subcategoryId || '');
      setNote(editTransaction.note || '');
      setDate(editTransaction.date.split('T')[0]);
      setPaymentMethod(editTransaction.paymentMethod ?? 'card');
      setIsPending(editTransaction.isPending ?? false);
      setShowDetails(true);
    }
  }, [editTransaction]);

  useEffect(() => {
    if (presetSubcategoryId && categories.length > 0) {
      setSubcategoryId(presetSubcategoryId);
      setShowDetails(true);
    }
  }, [presetSubcategoryId, categories.length]);

  const resetForm = () => {
    setType(presetType ?? 'expense');
    setAmount('');
    setCategoryId(presetCategoryId ?? '');
    setSubcategoryId(presetSubcategoryId ?? '');
    setNote('');
    setDate(todayString());
    setPaymentMethod('card');
    setIsPending(false);
    setShowDetails(false);
  };

  const effectiveType = type === 'savings' ? 'expense' : type;
  const filteredCategories = categories.filter((c) => c.type === effectiveType);
  const selectedCategory = categories.find((c) => c.id === categoryId);
  const subcategories = selectedCategory?.subcategories ?? [];

  const handleTypeChange = (newType: 'expense' | 'income' | 'savings') => {
    if (lockedType) return;
    setType(newType);
    if (newType !== 'savings') setCategoryId('');
    setSubcategoryId('');
  };

  const handleCategorySelect = (id: string) => {
    if (lockedType) return;
    setCategoryId(id === categoryId ? '' : id);
    setSubcategoryId('');
  };

  const handleSubmit = async () => {
    const parsedAmount = parseFloat(amount);
    if (!amount || isNaN(parsedAmount) || parsedAmount <= 0) {
      showToast('Suma trebuie să fie un număr pozitiv', 'error');
      return;
    }
    if (!categoryId) {
      showToast('Selectează o categorie', 'error');
      return;
    }

    const payload: TransactionPayload = {
      type,
      amount: parsedAmount,
      categoryId,
      ...(subcategoryId && { subcategoryId }),
      ...(note.trim() && { note: note.trim() }),
      date,
      paymentMethod,
      isPending,
    };

    setIsSubmitting(true);
    try {
      if (isEditing && editTransaction) {
        await api.put(`/finance/transactions/${editTransaction.id}`, payload);
        showToast('Tranzacție actualizată ✓');
      } else {
        await api.post('/finance/transactions', payload);
        showToast('Tranzacție adăugată ✓');
        resetForm();
      }
      onSuccess();
    } catch (err: unknown) {
      const axiosError = err as { response?: { data?: { error?: string } } };
      const msg = axiosError?.response?.data?.error;
      showToast(msg || 'Eroare la salvarea tranzacției', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="txn-form">
      {!compact && (
        <div className="txn-form-title">
          {isEditing ? 'Editează tranzacție' : 'Tranzacție nouă'}
        </div>
      )}

      {/* Toggle tip */}
      {!lockedType && (
        <div className="type-toggle">
          <button
            className={`type-btn ${type === 'income' ? 'active-income' : ''}`}
            onClick={() => handleTypeChange('income')}
            type="button"
          >
            ↑ Venit
          </button>
          <button
            className={`type-btn ${type === 'expense' ? 'active-expense' : ''}`}
            onClick={() => handleTypeChange('expense')}
            type="button"
          >
            ↓ Cheltuială
          </button>
        </div>
      )}

      {/* Suma */}
      <div className="amount-wrapper">
        <input
          className="amount-input"
          type="number"
          inputMode="decimal"
          placeholder="0"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          min="0.01"
          step="0.01"
        />
        <span className="amount-currency">RON</span>
      </div>

      {/* Toggle cash/card */}
      <div className="payment-toggle">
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

      {/* Toggle tranzacție planificată */}
      <button
        className={`pending-toggle ${isPending ? 'active' : ''}`}
        onClick={() => setIsPending((v) => !v)}
        type="button"
      >
        {isPending ? '📅 Planificată (viitoare)' : '📅 Marchează ca planificată'}
      </button>

      {/* Grilă categorii */}
      {!lockedType && (
        loadingCats ? (
          <div className="loading-state"><div className="spinner" /></div>
        ) : (
          <>
            <div className="categories-label">Categorie</div>
            <div className="categories-grid">
              {filteredCategories.map((cat) => (
                <button
                  key={cat.id}
                  className={`cat-btn ${categoryId === cat.id ? 'selected' : ''}`}
                  onClick={() => handleCategorySelect(cat.id)}
                  type="button"
                  style={
                    categoryId === cat.id && cat.color
                      ? { borderColor: cat.color, backgroundColor: `${cat.color}20` }
                      : undefined
                  }
                >
                  <span className="cat-btn-icon">{cat.icon || '📦'}</span>
                  {cat.name}
                </button>
              ))}
            </div>
          </>
        )
      )}

      {/* Detalii: subcategorie, notă, dată */}
      {!lockedType && (
        <button
          className="details-toggle"
          onClick={() => setShowDetails((v) => !v)}
          type="button"
        >
          {showDetails ? '▲ Ascunde detalii' : '▼ Detalii (subcategorie, notă, dată)'}
        </button>
      )}

      {(showDetails || lockedType) && (
        <div className="details-panel">
          {subcategories.length > 0 && (
            <div className="form-group">
              <label>Subcategorie</label>
              <select
                value={subcategoryId}
                onChange={(e) => setSubcategoryId(e.target.value)}
                disabled={!!presetSubcategoryId}
              >
                <option value="">— fără subcategorie —</option>
                {subcategories.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="form-row">
            <div className="form-group">
              <label>Notă</label>
              <input
                type="text"
                placeholder="Opțional..."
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
      )}

      <button
        className={`btn-submit ${isPending ? 'pending' : type}`}
        onClick={handleSubmit}
        disabled={isSubmitting}
        type="button"
      >
        {isSubmitting
          ? 'Se salvează...'
          : isEditing
          ? 'Actualizează'
          : isPending
          ? '📅 Adaugă planificată'
          : type === 'expense'
          ? '↓ Adaugă cheltuială'
          : '↑ Adaugă venit'}
      </button>

      {isEditing && onCancelEdit && (
        <button className="btn-cancel-edit" onClick={onCancelEdit} type="button">
          Anulează editarea
        </button>
      )}
    </div>
  );
}
