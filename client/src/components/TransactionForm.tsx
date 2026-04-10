import { useState, useEffect } from 'react';
import api from '../lib/api';
import { useToast } from '../context/ToastContext';
import type { Category, Transaction, TransactionPayload } from '../types';

interface Props {
  onSuccess: () => void;
  editTransaction?: Transaction | null;
  onCancelEdit?: () => void;
}

// Returnează data de azi în format YYYY-MM-DD pentru input[type=date]
function todayString() {
  return new Date().toISOString().split('T')[0];
}

export function TransactionForm({ onSuccess, editTransaction, onCancelEdit }: Props) {
  const { showToast } = useToast();

  // Starea formularului
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [subcategoryId, setSubcategoryId] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(todayString());
  const [showDetails, setShowDetails] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Categoriile disponibile
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingCats, setLoadingCats] = useState(true);

  const isEditing = !!editTransaction;

  // Încarcă categoriile o singură dată
  useEffect(() => {
    api
      .get<Category[]>('/finance/categories')
      .then((res) => setCategories(res.data))
      .catch(() => showToast('Nu s-au putut încărca categoriile', 'error'))
      .finally(() => setLoadingCats(false));
  }, []);

  // Pre-populează formularul când edităm o tranzacție existentă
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

  // Resetare formular la starea inițială
  const resetForm = () => {
    setType('expense');
    setAmount('');
    setCategoryId('');
    setSubcategoryId('');
    setNote('');
    setDate(todayString());
    setShowDetails(false);
  };

  // Categoriile filtrate după tipul selectat (cheltuieli/venituri)
  const filteredCategories = categories.filter((c) => c.type === type);

  // Subcategoriile categoriei selectate
  const selectedCategory = categories.find((c) => c.id === categoryId);
  const subcategories = selectedCategory?.subcategories ?? [];

  // Când schimbăm tipul, resetăm categoria și subcategoria
  const handleTypeChange = (newType: 'expense' | 'income') => {
    setType(newType);
    setCategoryId('');
    setSubcategoryId('');
  };

  // Când schimbăm categoria, resetăm subcategoria
  const handleCategorySelect = (id: string) => {
    setCategoryId(id === categoryId ? '' : id);
    setSubcategoryId('');
  };

  const handleSubmit = async () => {
    // Validare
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
      <div className="txn-form-title">
        {isEditing ? '✏️  Editează tranzacție' : '+ Tranzacție nouă'}
      </div>

      {/* Toggle Cheltuială / Venit */}
      <div className="type-toggle">
        <button
          className={`type-btn ${type === 'expense' ? 'active-expense' : ''}`}
          onClick={() => handleTypeChange('expense')}
          type="button"
        >
          ↓ Cheltuială
        </button>
        <button
          className={`type-btn ${type === 'income' ? 'active-income' : ''}`}
          onClick={() => handleTypeChange('income')}
          type="button"
        >
          ↑ Venit
        </button>
      </div>

      {/* Suma — input mare, centrat vizual */}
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

      {/* Grilă de categorii */}
      {loadingCats ? (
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
      )}

      {/* Buton pentru detalii suplimentare */}
      <button
        className="details-toggle"
        onClick={() => setShowDetails((v) => !v)}
        type="button"
      >
        {showDetails ? '▲ Ascunde detalii' : '▼ Detalii (subcategorie, notă, dată)'}
      </button>

      {/* Panoul de detalii — animat */}
      {showDetails && (
        <div className="details-panel">
          {/* Subcategorie — afișat doar dacă există subcategorii */}
          {subcategories.length > 0 && (
            <div className="form-group">
              <label>Subcategorie</label>
              <select
                value={subcategoryId}
                onChange={(e) => setSubcategoryId(e.target.value)}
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

          {/* Notă și dată pe același rând pe ecrane mai mari */}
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

      {/* Buton submit */}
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
          : '↑ Adaugă venit'}
      </button>

      {/* Buton anulare editare */}
      {isEditing && onCancelEdit && (
        <button className="btn-cancel-edit" onClick={onCancelEdit} type="button">
          Anulează editarea
        </button>
      )}
    </div>
  );
}
