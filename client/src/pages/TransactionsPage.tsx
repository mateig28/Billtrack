import { useState, useEffect, useCallback } from 'react';
import api from '../lib/api';
import { useToast } from '../context/ToastContext';
import { TransactionDetail } from '../components/TransactionDetail';
import { TransactionForm } from '../components/TransactionForm';
import type { Transaction, PaginatedTransactions, BalanceSummary } from '../types';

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

// Opțiuni luni pentru tab-ul viitoare (luna curentă + 12 luni înainte)
function getFutureMonthOptions() {
  const options: { label: string; month: number; year: number }[] = [];
  const now = new Date();
  for (let i = 0; i < 13; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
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

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' });
}

type TypeFilter = 'all' | 'expense' | 'income';
type ActiveTab = 'past' | 'future';

const LIMIT = 20;

export function TransactionsPage() {
  const { showToast } = useToast();

  const pastMonthOptions = getMonthOptions();
  const futureMonthOptions = getFutureMonthOptions();

  const [activeTab, setActiveTab] = useState<ActiveTab>('past');
  const [pastMonthIdx, setPastMonthIdx] = useState(0);
  const [futureMonthIdx, setFutureMonthIdx] = useState(0);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [page, setPage] = useState(1);
  const [showForm, setShowForm] = useState(false);

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [balance, setBalance] = useState<BalanceSummary | null>(null);
  const [balanceLoading, setBalanceLoading] = useState(true);

  const [detailTxn, setDetailTxn] = useState<Transaction | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editTxn, setEditTxn] = useState<Transaction | null>(null);
  const [completingId, setCompletingId] = useState<string | null>(null);

  const currentMonthOptions = activeTab === 'past' ? pastMonthOptions : futureMonthOptions;
  const currentMonthIdx = activeTab === 'past' ? pastMonthIdx : futureMonthIdx;
  const { month, year } = currentMonthOptions[currentMonthIdx];

  const fetchBalance = useCallback(async () => {
    setBalanceLoading(true);
    try {
      const res = await api.get<BalanceSummary>('/finance/balance');
      setBalance(res.data);
    } catch {
      // ignorăm silențios
    } finally {
      setBalanceLoading(false);
    }
  }, []);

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
        const params: Record<string, string | number | boolean> = {
          month,
          year,
          page: currentPage,
          limit: LIMIT,
          pending: activeTab === 'future',
        };
        if (typeFilter !== 'all') params.type = typeFilter;

        const txnRes = await api.get<PaginatedTransactions>('/finance/transactions', { params });

        if (resetList) {
          setTransactions(txnRes.data.data);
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
    [month, year, typeFilter, page, activeTab, showToast]
  );

  useEffect(() => {
    fetchBalance();
  }, []);

  useEffect(() => {
    fetchTransactions(true);
  }, [month, year, typeFilter, activeTab]);

  const handleDelete = async (id: string) => {
    try {
      await api.delete(`/finance/transactions/${id}`);
      showToast('Tranzacție ștearsă');
      setConfirmDeleteId(null);
      setDetailTxn(null);
      fetchTransactions(true);
      fetchBalance();
    } catch {
      showToast('Eroare la ștergere', 'error');
    }
  };

  const handleComplete = async (id: string) => {
    setCompletingId(id);
    try {
      await api.post(`/finance/transactions/${id}/complete`);
      showToast('Tranzacție marcată ca efectuată ✓');
      fetchTransactions(true);
      fetchBalance();
    } catch {
      showToast('Eroare la marcare', 'error');
    } finally {
      setCompletingId(null);
    }
  };

  const handleSuccess = () => {
    setShowForm(false);
    setEditTxn(null);
    fetchTransactions(true);
    fetchBalance();
  };

  const handleTabChange = (tab: ActiveTab) => {
    setActiveTab(tab);
    setTypeFilter('all');
    setShowForm(false);
    setEditTxn(null);
  };

  return (
    <div className="container">
      <div className="page-header">
        <h1 className="page-title">Tranzacții</h1>
        <button
          className="btn-ghost"
          onClick={() => { setShowForm((v) => !v); setEditTxn(null); }}
          style={{ fontSize: 13 }}
        >
          {showForm ? '✕ Închide' : '+ Nou'}
        </button>
      </div>

      {/* Card sold total */}
      {!balanceLoading && balance && (
        <div className="balance-card">
          <div className="balance-card-row">
            <div className="balance-col">
              <span className="balance-col-label">Disponibil</span>
              <span className={`balance-col-amount ${balance.available >= 0 ? 'income' : 'expense'}`}>
                {fmt(balance.available)} RON
              </span>
            </div>
            <div className="balance-col">
              <span className="balance-col-label">Economii</span>
              <span className="balance-col-amount savings">{fmt(balance.totalSavings)} RON</span>
            </div>
            <div className="balance-col">
              <span className="balance-col-label">Venituri totale</span>
              <span className="balance-col-amount neutral">{fmt(balance.totalIncome)} RON</span>
            </div>
          </div>
          {/* Breakdown cash/card */}
          <div className="balance-breakdown">
            <span className="breakdown-item">
              💵 Cash: <strong>{fmt(balance.cashBalance)} RON</strong>
            </span>
            <span className="breakdown-item">
              💳 Card: <strong>{fmt(balance.cardBalance)} RON</strong>
            </span>
          </div>
          {/* Sumar tranzacții planificate */}
          {(balance.pendingExpenses > 0 || balance.pendingIncomes > 0) && (
            <div className="balance-pending-row">
              <span className="balance-pending-label">📅 Planificate:</span>
              {balance.pendingExpenses > 0 && (
                <span className="balance-pending-item expense">
                  ↓ {fmt(balance.pendingExpenses)} RON cheltuieli
                </span>
              )}
              {balance.pendingIncomes > 0 && (
                <span className="balance-pending-item income">
                  ↑ {fmt(balance.pendingIncomes)} RON venituri
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Form adăugare */}
      {(showForm || editTxn) && (
        <div style={{ marginBottom: 16 }}>
          <TransactionForm
            onSuccess={handleSuccess}
            editTransaction={editTxn}
            onCancelEdit={() => { setEditTxn(null); setShowForm(false); }}
          />
        </div>
      )}

      {/* Tab-uri Trecute / Viitoare */}
      <div className="txn-tabs">
        <button
          className={`txn-tab ${activeTab === 'past' ? 'active' : ''}`}
          onClick={() => handleTabChange('past')}
        >
          Trecute
        </button>
        <button
          className={`txn-tab ${activeTab === 'future' ? 'active' : ''}`}
          onClick={() => handleTabChange('future')}
        >
          📅 Planificate
          {balance && (balance.pendingExpenses > 0 || balance.pendingIncomes > 0) && (
            <span className="txn-tab-badge" />
          )}
        </button>
      </div>

      {/* Bara de filtre */}
      <div className="filter-bar">
        <select
          value={currentMonthIdx}
          onChange={(e) => {
            const idx = Number(e.target.value);
            if (activeTab === 'past') setPastMonthIdx(idx);
            else setFutureMonthIdx(idx);
          }}
        >
          {currentMonthOptions.map((opt, idx) => (
            <option key={idx} value={idx}>{opt.label}</option>
          ))}
        </select>

        <div className="type-filter">
          {(['all', 'income', 'expense'] as TypeFilter[]).map((f) => (
            <button
              key={f}
              className={`type-filter-btn ${typeFilter === f ? 'active' : ''}`}
              onClick={() => setTypeFilter(f)}
            >
              {f === 'all' ? 'Toate' : f === 'income' ? '↑ Venituri' : '↓ Cheltuieli'}
            </button>
          ))}
        </div>
      </div>

      {/* Lista */}
      {isLoading ? (
        <div className="loading-state"><div className="spinner" /></div>
      ) : transactions.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">{activeTab === 'future' ? '📅' : '🗒️'}</div>
          <p>
            {activeTab === 'future'
              ? 'Nicio tranzacție planificată în această perioadă.'
              : 'Nicio tranzacție în această perioadă.'}
          </p>
        </div>
      ) : (
        <div className="txn-list">
          {transactions.map((txn) => {
            const isConfirming = confirmDeleteId === txn.id;
            const isCompleting = completingId === txn.id;

            return (
              <div key={txn.id} className={`txn-item ${txn.isPending ? 'txn-pending' : ''}`}>
                <div className="txn-main" onClick={() => setDetailTxn(txn)}>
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
                    {txn.paymentMethod && (
                      <div className="txn-payment-badge">
                        {txn.paymentMethod === 'cash' ? '💵 Cash' : '💳 Card'}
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

                {/* Buton Done pentru tranzacții planificate */}
                {activeTab === 'future' && !isConfirming && (
                  <div className="txn-actions">
                    <button
                      className="btn-done"
                      onClick={() => handleComplete(txn.id)}
                      disabled={isCompleting}
                    >
                      {isCompleting ? '...' : '✓ Done'}
                    </button>
                    <button
                      className="btn-ghost-sm"
                      onClick={() => {
                        setEditTxn(txn);
                        setShowForm(true);
                        setDetailTxn(null);
                      }}
                    >
                      ✎ Editează
                    </button>
                    <button
                      className="btn-danger-sm"
                      onClick={() => setConfirmDeleteId(txn.id)}
                    >
                      🗑
                    </button>
                  </div>
                )}

                {isConfirming && (
                  <div className="txn-actions">
                    <div className="confirm-row">
                      <span>Ești sigur?</span>
                      <button className="btn-danger" onClick={() => handleDelete(txn.id)}>Șterge</button>
                      <button className="btn-ghost" onClick={() => setConfirmDeleteId(null)}>Nu</button>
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

      {/* Modal detalii */}
      {detailTxn && (
        <TransactionDetail
          transaction={detailTxn}
          onClose={() => { setDetailTxn(null); setConfirmDeleteId(null); }}
          isAdmin={true}
          onDelete={() => {
            setConfirmDeleteId(detailTxn.id);
            setDetailTxn(null);
          }}
          onEdit={() => {
            setEditTxn(detailTxn);
            setDetailTxn(null);
            setShowForm(true);
          }}
        />
      )}
    </div>
  );
}
