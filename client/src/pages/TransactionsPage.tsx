import { useState, useEffect, useCallback } from 'react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { TransactionDetail } from '../components/TransactionDetail';
import type { Transaction, PaginatedTransactions, MonthlySummary } from '../types';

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

function formatAmount(amount: number, type: 'income' | 'expense' | 'savings') {
  const sign = type === 'income' ? '+' : type === 'expense' ? '-' : '→';
  return `${sign}${amount.toLocaleString('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} RON`;
}

function fmt(n: number) {
  return n.toLocaleString('ro-RO', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

// Formatează data în format scurt: "10 Apr"
function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' });
}

type TypeFilter = 'all' | 'expense' | 'income' | 'savings';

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
  const [summary, setSummary] = useState<MonthlySummary | null>(null);

  // Tranzacția deschisă în modalul de detalii
  const [detailTxn, setDetailTxn] = useState<Transaction | null>(null);
  // Tranzacția în curs de confirmare ștergere
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const { month, year } = monthOptions[selectedMonthIdx];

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

        const [txnRes, summaryRes] = await Promise.all([
          api.get<PaginatedTransactions>('/finance/transactions', { params }),
          resetList ? api.get<MonthlySummary>(`/finance/summary?month=${month}&year=${year}`) : null,
        ]);

        if (resetList) {
          setTransactions(txnRes.data.data);
          if (summaryRes) setSummary(summaryRes.data);
        } else {
          setTransactions((prev) => [...prev, ...txnRes.data.data]);
          setPage(currentPage);
        }
        setTotalPages(txnRes.data.pagination.totalPages);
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

  // Șterge tranzacția după confirmare
  const handleDelete = async (id: string) => {
    try {
      await api.delete(`/finance/transactions/${id}`);
      showToast('Tranzacție ștearsă');
      setConfirmDeleteId(null);
      setDetailTxn(null);
      fetchTransactions(true);
    } catch {
      showToast('Eroare la ștergere', 'error');
    }
  };

  const handleMonthChange = (e: { target: { value: string } }) => {
    setSelectedMonthIdx(Number(e.target.value));
    setDetailTxn(null);
    setConfirmDeleteId(null);
  };

  const handleTypeFilter = (f: TypeFilter) => {
    setTypeFilter(f);
    setDetailTxn(null);
    setConfirmDeleteId(null);
  };

  // Calcule pentru bara de balanță
  const totalIncome = summary?.totalIncome ?? 0;
  const totalExpenses = summary?.totalExpenses ?? 0;
  const totalSavings = summary?.totalSavings ?? 0;
  const total = totalIncome;
  const expPct = total > 0 ? Math.min(100, (totalExpenses / total) * 100) : 0;
  const savPct = total > 0 ? Math.min(100 - expPct, (totalSavings / total) * 100) : 0;
  const balance = totalIncome - totalExpenses;

  return (
    <div className="container">
      <div className="page-header">
        <h1 className="page-title">Tranzacții</h1>
      </div>

      {/* Card balanță */}
      {!isLoading && summary && (
        <div className="balance-card">
          <div className="balance-card-row">
            <div className="balance-col">
              <span className="balance-col-label">Disponibil</span>
              <span className={`balance-col-amount ${balance >= 0 ? 'income' : 'expense'}`}>
                {fmt(balance)} RON
              </span>
            </div>
            <div className="balance-col">
              <span className="balance-col-label">Economii</span>
              <span className="balance-col-amount savings">{fmt(totalSavings)} RON</span>
            </div>
            <div className="balance-col">
              <span className="balance-col-label">Venit total</span>
              <span className="balance-col-amount neutral">{fmt(totalIncome)} RON</span>
            </div>
          </div>
          <div className="balance-bar-wrap">
            <div
              className="balance-bar-seg"
              style={{ width: `${expPct}%`, background: 'var(--expense)' }}
            />
            <div
              className="balance-bar-seg"
              style={{ width: `${savPct}%`, background: 'var(--savings)' }}
            />
          </div>
        </div>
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
          {(['all', 'income', 'expense', 'savings'] as TypeFilter[]).map((f) => (
            <button
              key={f}
              className={`type-filter-btn ${typeFilter === f ? 'active' : ''}`}
              onClick={() => handleTypeFilter(f)}
            >
              {f === 'all' ? 'Toate' : f === 'income' ? '↑' : f === 'expense' ? '↓' : '→'}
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
            const isConfirming = confirmDeleteId === txn.id;

            return (
              <div key={txn.id} className="txn-item">
                <div className="txn-main" onClick={() => setDetailTxn(txn)}>
                  <div className="txn-icon">
                    {txn.category.icon || (txn.type === 'income' ? '💰' : txn.type === 'savings' ? '🏦' : '💸')}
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

                {isAdmin && isConfirming && (
                  <div className="txn-actions">
                    <div className="confirm-row">
                      <span>Ești sigur?</span>
                      <button className="btn-danger" onClick={() => handleDelete(txn.id)}>
                        Șterge
                      </button>
                      <button className="btn-ghost" onClick={() => setConfirmDeleteId(null)}>
                        Nu
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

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

      {/* Modal detalii tranzacție */}
      {detailTxn && (
        <TransactionDetail
          transaction={detailTxn}
          onClose={() => { setDetailTxn(null); setConfirmDeleteId(null); }}
          isAdmin={isAdmin}
          onDelete={() => {
            setConfirmDeleteId(detailTxn.id);
            setDetailTxn(null);
          }}
        />
      )}
    </div>
  );
}
