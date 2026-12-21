import { useState, useEffect, useCallback } from 'react';
import api from '../lib/api';
import { useToast } from '../context/ToastContext';
import { TransactionDetail } from '../components/TransactionDetail';
import { TransactionForm } from '../components/TransactionForm';
import type { Transaction, PaginatedTransactions, BalanceSummary } from '../types';
import { formatMoney, formatMonth, formatDate } from '../lib/format';
import { CategoryIcon } from '../lib/categories';

function getMonthOptions() {
  const options: { label: string; month: number; year: number }[] = [];
  const now = new Date();
  for (let i = 0; i < 24; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const month = d.getMonth() + 1;
    const year = d.getFullYear();
    options.push({ label: formatMonth(month, year), month, year });
  }
  return options;
}

// Month options for the planned tab (current month + 12 months ahead)
function getFutureMonthOptions() {
  const options: { label: string; month: number; year: number }[] = [];
  const now = new Date();
  for (let i = 0; i < 13; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    const month = d.getMonth() + 1;
    const year = d.getFullYear();
    options.push({ label: formatMonth(month, year), month, year });
  }
  return options;
}

function formatAmount(amount: number, type: 'income' | 'expense' | 'savings') {
  const sign = type === 'income' ? '+' : type === 'expense' ? '-' : '→';
  return `${sign}${formatMoney(amount)}`;
}

function fmt(n: number) {
  return formatMoney(n, undefined, { decimals: 0 });
}

function formatShortDate(dateStr: string) {
  return formatDate(dateStr, { day: 'numeric', month: 'short' });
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
      // fail silently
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
        showToast("Couldn't load transactions", 'error');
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
      showToast('Transaction deleted');
      setConfirmDeleteId(null);
      setDetailTxn(null);
      fetchTransactions(true);
      fetchBalance();
    } catch {
      showToast("Couldn't delete it", 'error');
    }
  };

  const handleComplete = async (id: string) => {
    setCompletingId(id);
    try {
      await api.post(`/finance/transactions/${id}/complete`);
      showToast('Marked as done ✓');
      fetchTransactions(true);
      fetchBalance();
    } catch {
      showToast("Couldn't mark it as done", 'error');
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
        <h1 className="page-title">Activity</h1>
        <button
          className="btn-ghost"
          onClick={() => { setShowForm((v) => !v); setEditTxn(null); }}
          style={{ fontSize: 13 }}
        >
          {showForm ? '✕ Close' : '+ New'}
        </button>
      </div>

      {/* Total balance card */}
      {!balanceLoading && balance && (
        <div className="balance-card">
          <div className="balance-card-row">
            <div className="balance-col">
              <span className="balance-col-label">Available</span>
              <span className={`balance-col-amount ${balance.available >= 0 ? 'income' : 'expense'}`}>
                {fmt(balance.available)}
              </span>
            </div>
            <div className="balance-col">
              <span className="balance-col-label">Savings</span>
              <span className="balance-col-amount savings">{fmt(balance.totalSavings)}</span>
            </div>
            <div className="balance-col">
              <span className="balance-col-label">Total income</span>
              <span className="balance-col-amount neutral">{fmt(balance.totalIncome)}</span>
            </div>
          </div>
          {/* Cash/card breakdown */}
          <div className="balance-breakdown">
            <span className="breakdown-item">
              💵 Cash: <strong>{fmt(balance.cashBalance)}</strong>
            </span>
            <span className="breakdown-item">
              💳 Card: <strong>{fmt(balance.cardBalance)}</strong>
            </span>
          </div>
          {/* Planned transactions summary */}
          {(balance.pendingExpenses > 0 || balance.pendingIncomes > 0) && (
            <div className="balance-pending-row">
              <span className="balance-pending-label">📅 Planned:</span>
              {balance.pendingExpenses > 0 && (
                <span className="balance-pending-item expense">
                  ↓ {fmt(balance.pendingExpenses)} expenses
                </span>
              )}
              {balance.pendingIncomes > 0 && (
                <span className="balance-pending-item income">
                  ↑ {fmt(balance.pendingIncomes)} income
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Add form */}
      {(showForm || editTxn) && (
        <div style={{ marginBottom: 16 }}>
          <TransactionForm
            onSuccess={handleSuccess}
            editTransaction={editTxn}
            onCancelEdit={() => { setEditTxn(null); setShowForm(false); }}
          />
        </div>
      )}

      {/* Past / Planned tabs */}
      <div className="txn-tabs">
        <button
          className={`txn-tab ${activeTab === 'past' ? 'active' : ''}`}
          onClick={() => handleTabChange('past')}
        >
          Past
        </button>
        <button
          className={`txn-tab ${activeTab === 'future' ? 'active' : ''}`}
          onClick={() => handleTabChange('future')}
        >
          📅 Planned
          {balance && (balance.pendingExpenses > 0 || balance.pendingIncomes > 0) && (
            <span className="txn-tab-badge" />
          )}
        </button>
      </div>

      {/* Filter bar */}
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
              {f === 'all' ? 'All' : f === 'income' ? '↑ Income' : '↓ Expenses'}
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      {isLoading ? (
        <div className="loading-state"><div className="spinner" /></div>
      ) : transactions.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">{activeTab === 'future' ? '📅' : '🗒️'}</div>
          <p>
            {activeTab === 'future'
              ? 'Nothing planned for this month yet.'
              : 'Nothing here yet.'}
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
                    <CategoryIcon icon={txn.category.icon} size={20} />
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
                    <span className="txn-date">{formatShortDate(txn.date)}</span>
                  </div>
                </div>

                {/* Done button for planned transactions */}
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
                      ✎ Edit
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
                      <span>Sure?</span>
                      <button className="btn-danger" onClick={() => handleDelete(txn.id)}>Delete</button>
                      <button className="btn-ghost" onClick={() => setConfirmDeleteId(null)}>No</button>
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
              {isLoadingMore ? 'Loading...' : 'Load more'}
            </button>
          )}
        </div>
      )}

      {/* Details modal */}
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
