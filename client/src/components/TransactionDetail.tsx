import { X } from 'lucide-react';
import type { Transaction } from '../types';

interface Props {
  transaction: Transaction;
  onClose: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  isAdmin?: boolean;
}

function fmt(n: number) {
  return n.toLocaleString('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

function typeLabel(t: string) {
  if (t === 'income') return '↑ Venit';
  if (t === 'expense') return '↓ Cheltuială';
  return '→ Economie';
}

export function TransactionDetail({ transaction: t, onClose, onEdit, onDelete }: Props) {
  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <span className="modal-title">Detalii tranzacție</span>
          <button className="modal-close" onClick={onClose}><X size={14} /></button>
        </div>

        <div className="modal-body">
          <div>
            <div className={`txn-detail-type ${t.type}`}>{typeLabel(t.type)}</div>
            <div className={`txn-detail-amount ${t.type}`}>
              {t.type === 'income' ? '+' : t.type === 'expense' ? '-' : '→'}{fmt(t.amount)} RON
            </div>
          </div>

          <div className="txn-detail-rows">
            <div className="txn-detail-row">
              <span className="txn-detail-key">Categorie</span>
              <span className="txn-detail-val">
                {t.category.icon && `${t.category.icon} `}{t.category.name}
              </span>
            </div>

            {t.subcategory && (
              <div className="txn-detail-row">
                <span className="txn-detail-key">Subcategorie</span>
                <span className="txn-detail-val">{t.subcategory.name}</span>
              </div>
            )}

            <div className="txn-detail-row">
              <span className="txn-detail-key">Dată</span>
              <span className="txn-detail-val">{fmtDate(t.date)}</span>
            </div>

            {t.note && (
              <div className="txn-detail-row">
                <span className="txn-detail-key">Notă</span>
                <span className="txn-detail-val">{t.note}</span>
              </div>
            )}

            {t.paymentMethod && (
              <div className="txn-detail-row">
                <span className="txn-detail-key">Plată</span>
                <span className="txn-detail-val">
                  {t.paymentMethod === 'cash' ? '💵 Cash' : '💳 Card'}
                </span>
              </div>
            )}

            <div className="txn-detail-row">
              <span className="txn-detail-key">Monedă</span>
              <span className="txn-detail-val">{t.currency}</span>
            </div>
          </div>

          {(onEdit || onDelete) && (
            <div className="modal-footer" style={{ marginTop: 8 }}>
              {onEdit && (
                <button className="btn-ghost" onClick={onEdit} style={{ flex: 1 }}>
                  ✏️ Editează
                </button>
              )}
              {onDelete && (
                <button className="btn-danger" onClick={onDelete} style={{ flex: 1 }}>
                  🗑️ Șterge
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
