import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { TransactionForm } from './TransactionForm';

export function FAB() {
  const { isAdmin } = useAuth();
  const [open, setOpen] = useState(false);
  const [formType, setFormType] = useState<'income' | 'expense' | 'savings' | null>(null);

  if (!isAdmin) return null;

  const openForm = (t: 'income' | 'expense' | 'savings') => {
    setFormType(t);
    setOpen(false);
  };

  const closeModal = () => setFormType(null);

  return (
    <>
      {/* Transaction form modal */}
      {formType && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && closeModal()}>
          <div className="modal">
            <div className="modal-header">
              <span className="modal-title">
                {formType === 'income' ? '↑ New income' : formType === 'expense' ? '↓ New expense' : '→ New savings'}
              </span>
              <button className="modal-close" onClick={closeModal}>
                <X size={14} />
              </button>
            </div>
            <TransactionForm
              onSuccess={closeModal}
              presetType={formType}
              compact
            />
          </div>
        </div>
      )}

      <div className="fab-container">
        {open && (
          <>
            <div className="fab-backdrop" onClick={() => setOpen(false)} />
            <div className="fab-actions">
              <button className="fab-btn income" onClick={() => openForm('income')}>
                ↑ Income
              </button>
              <button className="fab-btn expense" onClick={() => openForm('expense')}>
                ↓ Expense
              </button>
              <button className="fab-btn savings" onClick={() => openForm('savings')}>
                → Savings
              </button>
            </div>
          </>
        )}

        <button className={`fab-main ${open ? 'open' : ''}`} onClick={() => setOpen((v) => !v)}>
          {open ? <X size={22} /> : <Plus size={22} />}
        </button>
      </div>
    </>
  );
}
