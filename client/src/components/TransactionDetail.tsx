import { X } from 'lucide-react';
import type { Transaction } from '../types';
import { formatMoney, formatDate } from '../lib/format';
import { CategoryIcon } from '../lib/categories';

interface Props {
  transaction: Transaction;
  onClose: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  isAdmin?: boolean;
}

function fmtDate(d: string) {
  return formatDate(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

function typeLabel(t: string) {
  if (t === 'income') return '↑ Income';
  if (t === 'expense') return '↓ Expense';
  return '→ Savings';
}

export function TransactionDetail({ transaction: t, onClose, onEdit, onDelete }: Props) {
  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <span className="modal-title">Transaction details</span>
          <button className="modal-close" onClick={onClose} aria-label="Close"><X size={14} /></button>
        </div>

        <div className="modal-body">
          <div>
            <div className={`txn-detail-type ${t.type}`}>{typeLabel(t.type)}</div>
            <div className={`txn-detail-amount ${t.type}`}>
              {t.type === 'income' ? '+' : t.type === 'expense' ? '-' : '→'}{formatMoney(t.amount)}
            </div>
          </div>

          <div className="txn-detail-rows">
            <div className="txn-detail-row">
              <span className="txn-detail-key">Category</span>
              <span className="txn-detail-val" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {t.category.icon && <CategoryIcon icon={t.category.icon} size={16} />}
                {t.category.name}
              </span>
            </div>

            {t.subcategory && (
              <div className="txn-detail-row">
                <span className="txn-detail-key">Subcategory</span>
                <span className="txn-detail-val">{t.subcategory.name}</span>
              </div>
            )}

            <div className="txn-detail-row">
              <span className="txn-detail-key">Date</span>
              <span className="txn-detail-val">{fmtDate(t.date)}</span>
            </div>

            {t.note && (
              <div className="txn-detail-row">
                <span className="txn-detail-key">Note</span>
                <span className="txn-detail-val">{t.note}</span>
              </div>
            )}

            {t.paymentMethod && (
              <div className="txn-detail-row">
                <span className="txn-detail-key">Paid with</span>
                <span className="txn-detail-val">
                  {t.paymentMethod === 'cash' ? '💵 Cash' : '💳 Card'}
                </span>
              </div>
            )}

            <div className="txn-detail-row">
              <span className="txn-detail-key">Currency</span>
              <span className="txn-detail-val">{t.currency}</span>
            </div>
          </div>

          {(onEdit || onDelete) && (
            <div className="modal-footer" style={{ marginTop: 8 }}>
              {onEdit && (
                <button className="btn-ghost" onClick={onEdit} style={{ flex: 1 }}>
                  ✏️ Edit
                </button>
              )}
              {onDelete && (
                <button className="btn-danger" onClick={onDelete} style={{ flex: 1 }}>
                  🗑️ Delete
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
