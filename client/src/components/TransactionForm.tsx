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
  const [showDetails, setShowDetails] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingCats, setLoadingCats] = useState(true);

  const isEditing = !!editTransaction;
  // Când există preset de categorie, blocăm schimbarea tipului
  const lockedType = !!presetCategoryId;

  useEffect(() => {
    api
      .get<Category[]>('/finance/categories')
      .then((res) => setCategories(res.data))
      .catch(() => showToast('Nu s-au putut încărca categoriile', 'error'))
      .finally(() => setLoadingCats(false));
  }, []);

  // Pre-populare la editare tranzacție existentă
  useEffect(() => {
    if (editTransaction) {
      setType(editTransaction.type);
      setAmount(String(editTransaction.amount));
      setCategoryId(editTransaction.categoryId);
      setSubcategoryId(editTransaction.subcategoryId || '');
      setNote(editTransaction.note || '');
      setDate(editTransaction.date.split('T')[0]);
      setShowDetails(true);
    }
  }, [editTransaction]);

  // Când categoriile sunt încărcate și avem preset, ne asigurăm că subcategoria e validă
  useEffect(() => {
    if (presetSubcategoryId && categories.length > 0) {
      setSubcategoryId(presetSubcategoryId);
      setShowDetails(true);
    }
  }, [presetSubcategoryId, categories.length]);

  // Când tipul devine "savings" și nu avem preset, auto-selectăm categoria "Economii"
  useEffect(() => {
    if (type === 'savings' && !lockedType && categories.length > 0) {
      const econCat = categories.find((c) => c.name === 'Economii' && c.type === 'expense');
      if (econCat) setCategoryId(econCat.id);
    }
  }, [type, categories, lockedType]);

  const resetForm = () => {
    setType(presetType ?? 'expense');
    setAmount('');
    setCategoryId(presetCategoryId ?? '');
    setSubcategoryId(presetSubcategoryId ?? '');
    setNote('');
    setDate(todayString());
    setShowDetails(false);
  };

  // Pentru savings folosim categoriile de tip expense (Economii)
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

      {/* Toggle tip — 3 opțiuni */}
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
          <button
            className={`type-btn ${type === 'savings' ? 'active-savings' : ''}`}
            onClick={() => handleTypeChange('savings')}
            type="button"
          >
            → Economii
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

      {/* Grilă categorii — ascunsă pentru savings (auto-selectat) și când e locked */}
      {!lockedType && type !== 'savings' && (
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
        className={`btn-submit ${type}`}
        onClick={handleSubmit}
        disabled={isSubmitting}
        type="button"
      >
        {isSubmitting
          ? 'Se salvează...'
          : isEditing
          ? 'Actualizează'
          : type === 'expense'
          ? '↓ Adaugă cheltuială'
          : type === 'income'
          ? '↑ Adaugă venit'
          : '→ Adaugă economie'}
      </button>

      {isEditing && onCancelEdit && (
        <button className="btn-cancel-edit" onClick={onCancelEdit} type="button">
          Anulează editarea
        </button>
      )}
    </div>
  );
}
