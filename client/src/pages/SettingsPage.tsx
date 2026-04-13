import { useState, useEffect, useCallback } from 'react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { Category, Subcategory } from '../types';

export function SettingsPage() {
  const { logout } = useAuth();
  const { showToast } = useToast();

  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedCat, setExpandedCat] = useState<string | null>(null);

  // Stare pentru adăugare subcategorie
  const [addingTo, setAddingTo] = useState<string | null>(null);
  const [newSubName, setNewSubName] = useState('');
  const [addingLoading, setAddingLoading] = useState(false);

  // Stare pentru editare subcategorie
  const [editingSub, setEditingSub] = useState<Subcategory | null>(null);
  const [editSubName, setEditSubName] = useState('');
  const [editLoading, setEditLoading] = useState(false);

  // Confirmare ștergere
  const [deleteSubId, setDeleteSubId] = useState<string | null>(null);

  const fetchCategories = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<Category[]>('/finance/categories');
      setCategories(res.data);
    } catch {
      showToast('Eroare la încărcarea categoriilor', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { fetchCategories(); }, [fetchCategories]);

  const handleAddSub = async (categoryId: string) => {
    if (!newSubName.trim()) {
      showToast('Introduceți un nume', 'error');
      return;
    }
    setAddingLoading(true);
    try {
      await api.post('/finance/subcategories', {
        name: newSubName.trim(),
        categoryId,
      });
      showToast('Subcategorie adăugată ✓');
      setNewSubName('');
      setAddingTo(null);
      fetchCategories();
    } catch (err: unknown) {
      const axiosError = err as { response?: { data?: { error?: string } } };
      showToast(axiosError?.response?.data?.error ?? 'Eroare', 'error');
    } finally {
      setAddingLoading(false);
    }
  };

  const handleEditSub = async () => {
    if (!editingSub || !editSubName.trim()) return;
    setEditLoading(true);
    try {
      await api.put(`/finance/subcategories/${editingSub.id}`, { name: editSubName.trim() });
      showToast('Subcategorie actualizată ✓');
      setEditingSub(null);
      setEditSubName('');
      fetchCategories();
    } catch (err: unknown) {
      const axiosError = err as { response?: { data?: { error?: string } } };
      showToast(axiosError?.response?.data?.error ?? 'Eroare', 'error');
    } finally {
      setEditLoading(false);
    }
  };

  const handleDeleteSub = async (id: string) => {
    try {
      await api.delete(`/finance/subcategories/${id}`);
      showToast('Subcategorie ștearsă');
      setDeleteSubId(null);
      fetchCategories();
    } catch (err: unknown) {
      const axiosError = err as { response?: { data?: { error?: string } } };
      showToast(axiosError?.response?.data?.error ?? 'Eroare la ștergere', 'error');
    }
  };

  return (
    <div className="container" style={{ paddingBottom: 24 }}>
      <div className="page-header">
        <h1 className="page-title">Setări</h1>
        <button className="btn-ghost" onClick={logout} style={{ fontSize: 13 }}>
          Ieșire
        </button>
      </div>

      <div className="dash-section">
        <div className="dash-section-title">Subcategoriile mele</div>
        <p style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 16, lineHeight: 1.5 }}>
          Subcategoriile sunt personale — modificările nu afectează alți utilizatori.
        </p>

        {loading ? (
          <div className="loading-state"><div className="spinner" /></div>
        ) : (
          categories.map((cat) => (
            <div key={cat.id} className="settings-cat-section">
              <button
                className="settings-cat-header"
                onClick={() => setExpandedCat(expandedCat === cat.id ? null : cat.id)}
              >
                <span>
                  {cat.icon && `${cat.icon} `}
                  <strong>{cat.name}</strong>
                  <span className="settings-cat-type">{cat.type === 'income' ? ' · venit' : ' · cheltuială'}</span>
                </span>
                <span style={{ fontSize: 11, color: 'var(--text-3)' }}>
                  {cat.subcategories.length} subcategorii {expandedCat === cat.id ? '▲' : '▼'}
                </span>
              </button>

              {expandedCat === cat.id && (
                <div className="settings-subs-list">
                  {cat.subcategories.map((sub) => (
                    <div key={sub.id} className="settings-sub-item">
                      {editingSub?.id === sub.id ? (
                        <div className="settings-sub-edit-row">
                          <input
                            type="text"
                            value={editSubName}
                            onChange={(e) => setEditSubName(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleEditSub()}
                            autoFocus
                            maxLength={50}
                          />
                          <button className="btn-primary" style={{ fontSize: 11, padding: '6px 10px' }} onClick={handleEditSub} disabled={editLoading}>
                            ✓
                          </button>
                          <button className="btn-ghost" style={{ fontSize: 11, padding: '6px 8px' }} onClick={() => setEditingSub(null)}>
                            ✕
                          </button>
                        </div>
                      ) : deleteSubId === sub.id ? (
                        <div className="confirm-row">
                          <span style={{ fontSize: 12 }}>Ștergi "{sub.name}"?</span>
                          <button className="btn-danger" style={{ fontSize: 11 }} onClick={() => handleDeleteSub(sub.id)}>
                            Da
                          </button>
                          <button className="btn-ghost" style={{ fontSize: 11 }} onClick={() => setDeleteSubId(null)}>
                            Nu
                          </button>
                        </div>
                      ) : (
                        <>
                          <span className="settings-sub-name">{sub.name}</span>
                          <div className="settings-sub-actions">
                            <button
                              className="btn-ghost"
                              style={{ fontSize: 11, padding: '4px 8px' }}
                              onClick={() => { setEditingSub(sub); setEditSubName(sub.name); }}
                            >
                              ✏️
                            </button>
                            <button
                              className="btn-ghost"
                              style={{ fontSize: 11, padding: '4px 8px' }}
                              onClick={() => setDeleteSubId(sub.id)}
                            >
                              🗑️
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ))}

                  {/* Adăugare subcategorie nouă */}
                  {addingTo === cat.id ? (
                    <div className="settings-sub-add-row">
                      <input
                        type="text"
                        placeholder="Nume subcategorie..."
                        value={newSubName}
                        onChange={(e) => setNewSubName(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleAddSub(cat.id)}
                        autoFocus
                        maxLength={50}
                      />
                      <button
                        className="btn-primary"
                        style={{ fontSize: 11, padding: '6px 10px' }}
                        onClick={() => handleAddSub(cat.id)}
                        disabled={addingLoading}
                      >
                        {addingLoading ? '...' : '✓'}
                      </button>
                      <button
                        className="btn-ghost"
                        style={{ fontSize: 11, padding: '6px 8px' }}
                        onClick={() => { setAddingTo(null); setNewSubName(''); }}
                      >
                        ✕
                      </button>
                    </div>
                  ) : (
                    <button
                      className="btn-ghost"
                      style={{ fontSize: 12, padding: '6px 0', width: '100%', textAlign: 'left', color: 'var(--text-3)' }}
                      onClick={() => { setAddingTo(cat.id); setNewSubName(''); }}
                    >
                      + Adaugă subcategorie
                    </button>
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
