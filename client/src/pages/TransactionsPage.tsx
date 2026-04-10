import { useState, useEffect, useCallback } from 'react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { TransactionForm } from '../components/TransactionForm';
import type { Transaction, PaginatedTransactions } from '../types';

// Generează lista de luni/ani pentru selector (ultimele 24 luni + luna curentă)
function getMonthOptions() {
  const options: { label: string; month: number; year: number }[] = [];
  const now = new Date();
  for (let i = 0; i < 24; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const month = d.getMonth() + 1;
    const year = d.getFullYear();
    const label = d.toLocaleDateString('ro-RO', { month: 'long', year: 'numeric' });
    options.push({ label: label.charAt(0).toUpperCase() + label.slice(1), month, year });
  }
  return options;
}

// Formatează suma cu separatoare și 2 zecimale
function formatAmount(amount: number, type: 'income' | 'expense') {
  const sign = type === 'income' ? '+' : '-';
  return `${sign}${amount.toLocaleString('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} RON`;
}

// Formatează data în format scurt: "10 Apr"
function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' });
}

type TypeFilter = 'all' | 'expense' | 'income';

const LIMIT = 20;

export function TransactionsPage() {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();

  const monthOptions = getMonthOptions();
  const [selectedMonthIdx, setSelectedMonthIdx] = useState(0); // prima opțiune = luna curentă
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [page, setPage] = useState(1);

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  // Tranzacția deschisă (pentru expand + acțiuni admin)
  const [expandedId, setExpandedId] = useState<string | null>(null);
  // Tranzacția în curs de confirmare ștergere
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  // Tranzacția în curs de editare
  const [editTransaction, setEditTransaction] = useState<Transaction | null>(null);

  const { month, year } = monthOptions[selectedMonthIdx];

  // Preia tranzacțiile cu filtrele curente (prima pagină)
  const fetchTransactions = useCallback(
    async (resetList = true) => {
      if (resetList) {
        setIsLoading(true);
        setPage(1);
      } else {
        setIsLoadingMore(true);
      }

      try {
        const currentPage = resetList ? 1 : page + 1;
        const params: Record<string, string | number> = {
          month,
          year,
          page: currentPage,
          limit: LIMIT,
        };
        if (typeFilter !== 'all') params.type = typeFilter;

        const res = await api.get<PaginatedTransactions>('/finance/transactions', { params });

        if (resetList) {
          setTransactions(res.data.data);
        } else {
          setTransactions((prev) => [...prev, ...res.data.data]);
          setPage(currentPage);
        }
        setTotalPages(res.data.pagination.totalPages);
      } catch {
        showToast('Nu s-au putut încărca tranzacțiile', 'error');
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
      }
    },
    [month, year, typeFilter, page, showToast]
  );

  // Re-fetch când se schimbă filtrele
  useEffect(() => {
    fetchTransactions(true);
  }, [month, year, typeFilter]);

  // Handler pentru submit reușit al formularului (add / edit)
  const handleFormSuccess = () => {
    setEditTransaction(null);
    fetchTransactions(true);
  };

  // Șterge tranzacția după confirmare
  const handleDelete = async (id: string) => {
    try {
      await api.delete(`/finance/transactions/${id}`);
      showToast('Tranzacție ștearsă');
      setConfirmDeleteId(null);
      setExpandedId(null);
      fetchTransactions(true);
    } catch {
      showToast('Eroare la ștergere', 'error');
    }
  };

  const handleMonthChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setSelectedMonthIdx(Number(e.target.value));
    setExpandedId(null);
    setConfirmDeleteId(null);
  };

  const handleTypeFilter = (f: TypeFilter) => {
    setTypeFilter(f);
    setExpandedId(null);
    setConfirmDeleteId(null);
  };

  const toggleExpand = (id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
    setConfirmDeleteId(null);
  };

  return (
    <div className="container">
      {/* Header cu titlu și logout */}
      <div className="page-header">
        <h1 className="page-title">Tranzacții</h1>
      </div>

      {/* Formularul de adăugare / editare — vizibil doar pentru admin */}
      {isAdmin && (
        <TransactionForm
          onSuccess={handleFormSuccess}
          editTransaction={editTransaction}
          onCancelEdit={() => setEditTransaction(null)}
        />
      )}

      {/* Bara de filtre */}
      <div className="filter-bar">
        <select value={selectedMonthIdx} onChange={handleMonthChange}>
          {monthOptions.map((opt, idx) => (
            <option key={idx} value={idx}>
              {opt.label}
            </option>
          ))}
        </select>

        <div className="type-filter">
          {(['all', 'expense', 'income'] as TypeFilter[]).map((f) => (
            <button
              key={f}
              className={`type-filter-btn ${typeFilter === f ? 'active' : ''}`}
              onClick={() => handleTypeFilter(f)}
            >
              {f === 'all' ? 'Toate' : f === 'expense' ? '↓ Chelt.' : '↑ Venit'}
            </button>
          ))}
        </div>
      </div>

      {/* Lista de tranzacții */}
      {isLoading ? (
        <div className="loading-state">
          <div className="spinner" />
        </div>
      ) : transactions.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">🗒️</div>
          <p>Nicio tranzacție în această perioadă.</p>
        </div>
      ) : (
        <div className="txn-list">
          {transactions.map((txn) => {
            const isExpanded = expandedId === txn.id;
            const isConfirming = confirmDeleteId === txn.id;

            return (
              <div
                key={txn.id}
                className={`txn-item ${isExpanded ? 'expanded' : ''}`}
              >
                {/* Rândul principal — click pentru expand */}
                <div className="txn-main" onClick={() => toggleExpand(txn.id)}>
                  <div className="txn-icon">
                    {txn.category.icon || (txn.type === 'income' ? '💰' : '💸')}
                  </div>

                  <div className="txn-info">
                    <div className="txn-category">{txn.category.name}</div>
                    {(txn.subcategory || txn.note) && (
                      <div className="txn-sub-note">
                        {txn.subcategory?.name}
                        {txn.subcategory && txn.note ? ' · ' : ''}
                        {txn.note}
                      </div>
                    )}
                  </div>

                  <div className="txn-right">
                    <span className={`txn-amount ${txn.type}`}>
                      {formatAmount(txn.amount, txn.type)}
                    </span>
                    <span className="txn-date">{formatDate(txn.date)}</span>
                  </div>
                </div>

                {/* Acțiuni admin — vizibile când item-ul e expandat */}
                {isExpanded && isAdmin && (
                  <div className="txn-actions">
                    {isConfirming ? (
                      <div className="confirm-row">
                        <span>Ești sigur că vrei să ștergi?</span>
                        <button
                          className="btn-danger"
                          onClick={() => handleDelete(txn.id)}
                        >
                          Șterge
                        </button>
                        <button
                          className="btn-ghost"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Anulează
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          className="btn-ghost"
                          onClick={() => {
                            setEditTransaction(txn);
                            setExpandedId(null);
                            // Scroll la form
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                        >
                          ✏️ Editează
                        </button>
                        <button
                          className="btn-danger"
                          onClick={() => setConfirmDeleteId(txn.id)}
                        >
                          🗑️ Șterge
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {/* Buton Load More */}
          {page < totalPages && (
            <button
              className="load-more-btn"
              onClick={() => fetchTransactions(false)}
              disabled={isLoadingMore}
            >
              {isLoadingMore ? 'Se încarcă...' : 'Încarcă mai multe'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
