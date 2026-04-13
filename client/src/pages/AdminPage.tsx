import { useState, useEffect, useCallback } from 'react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { Category, Subcategory } from '../types';

interface AdminUser {
  id: string;
  username: string;
  role: string;
  createdAt: string;
}

// ─── Tab Useri ───
function UsersTab() {
  const { showToast } = useToast();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);

  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<'guest' | 'admin'>('guest');
  const [adding, setAdding] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPassword, setEditPassword] = useState('');
  const [editLoading, setEditLoading] = useState(false);

  const [deleteId, setDeleteId] = useState<string | null>(null);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<AdminUser[]>('/admin/users');
      setUsers(res.data);
    } catch {
      showToast('Eroare la încărcarea userilor', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const handleAddUser = async () => {
    if (!newUsername.trim() || !newPassword.trim()) {
      showToast('Username și parola sunt obligatorii', 'error');
      return;
    }
    setAdding(true);
    try {
      await api.post('/admin/users', {
        username: newUsername.trim(),
        password: newPassword,
        role: newRole,
      });
      showToast('User creat ✓');
      setNewUsername('');
      setNewPassword('');
      setNewRole('guest');
      setShowAddForm(false);
      fetchUsers();
    } catch (err: unknown) {
      const axiosError = err as { response?: { data?: { error?: string } } };
      showToast(axiosError?.response?.data?.error ?? 'Eroare', 'error');
    } finally {
      setAdding(false);
    }
  };

  const handleChangePassword = async (id: string) => {
    if (!editPassword.trim()) { showToast('Parola nu poate fi goală', 'error'); return; }
    setEditLoading(true);
    try {
      await api.put(`/admin/users/${id}`, { password: editPassword });
      showToast('Parolă actualizată ✓');
      setEditingId(null);
      setEditPassword('');
    } catch {
      showToast('Eroare la actualizare', 'error');
    } finally {
      setEditLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.delete(`/admin/users/${id}`);
      showToast('User șters');
      setDeleteId(null);
      fetchUsers();
    } catch (err: unknown) {
      const axiosError = err as { response?: { data?: { error?: string } } };
      showToast(axiosError?.response?.data?.error ?? 'Eroare la ștergere', 'error');
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 16 }}>
        <button
          className="btn-primary"
          onClick={() => setShowAddForm((v) => !v)}
          style={{ fontSize: 13, padding: '8px 14px' }}
        >
          {showAddForm ? '✕ Anulează' : '+ User nou'}
        </button>
      </div>

      {showAddForm && (
        <div className="dash-section" style={{ marginBottom: 16 }}>
          <div className="form-group">
            <label>Username</label>
            <input type="text" value={newUsername} onChange={(e) => setNewUsername(e.target.value)}
              placeholder="username" maxLength={50} autoFocus />
          </div>
          <div className="form-group">
            <label>Parolă</label>
            <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)}
              placeholder="parolă" />
          </div>
          <div className="form-group">
            <label>Rol</label>
            <select value={newRole} onChange={(e) => setNewRole(e.target.value as 'guest' | 'admin')}>
              <option value="guest">Guest</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <button className="btn-primary" onClick={handleAddUser} disabled={adding}
            style={{ padding: '10px', marginTop: 4 }}>
            {adding ? 'Se creează...' : 'Creează user'}
          </button>
        </div>
      )}

      {loading ? (
        <div className="loading-state"><div className="spinner" /></div>
      ) : (
        <div className="txn-list">
          {users.map((user) => (
            <div key={user.id} className="txn-item">
              <div className="txn-main">
                <div className="txn-icon">{user.role === 'admin' ? '🛡️' : '👤'}</div>
                <div className="txn-info">
                  <div className="txn-category">{user.username}</div>
                  <div className="txn-sub-note">
                    {user.role} · {new Date(user.createdAt).toLocaleDateString('ro-RO')}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    className="btn-ghost"
                    style={{ fontSize: 11, padding: '5px 8px' }}
                    onClick={() => { setEditingId(editingId === user.id ? null : user.id); setEditPassword(''); }}
                  >
                    🔑
                  </button>
                  {deleteId === user.id ? (
                    <>
                      <button className="btn-danger" style={{ fontSize: 11 }} onClick={() => handleDelete(user.id)}>Da</button>
                      <button className="btn-ghost" style={{ fontSize: 11 }} onClick={() => setDeleteId(null)}>Nu</button>
                    </>
                  ) : (
                    <button className="btn-ghost" style={{ fontSize: 11, padding: '5px 8px' }}
                      onClick={() => setDeleteId(user.id)}>🗑️</button>
                  )}
                </div>
              </div>

              {editingId === user.id && (
                <div style={{ padding: '8px 12px', display: 'flex', gap: 8 }}>
                  <input
                    type="password"
                    placeholder="Parolă nouă..."
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleChangePassword(user.id)}
                    autoFocus
                    style={{ flex: 1 }}
                  />
                  <button className="btn-primary" style={{ fontSize: 12, padding: '6px 12px' }}
                    onClick={() => handleChangePassword(user.id)} disabled={editLoading}>
                    {editLoading ? '...' : 'Salvează'}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Tab Setări (subcategorii admin) ───
function SettingsTab() {
  const { showToast } = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedCat, setExpandedCat] = useState<string | null>(null);
  const [addingTo, setAddingTo] = useState<string | null>(null);
  const [newSubName, setNewSubName] = useState('');
  const [addingLoading, setAddingLoading] = useState(false);
  const [editingSub, setEditingSub] = useState<Subcategory | null>(null);
  const [editSubName, setEditSubName] = useState('');
  const [editLoading, setEditLoading] = useState(false);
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
    if (!newSubName.trim()) { showToast('Introduceți un nume', 'error'); return; }
    setAddingLoading(true);
    try {
      await api.post('/finance/subcategories', { name: newSubName.trim(), categoryId });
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
    <div>
      <p style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 16, lineHeight: 1.5 }}>
        Subcategoriile tale personale — nu afectează alți useri.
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
                {cat.icon && `${cat.icon} `}<strong>{cat.name}</strong>
                <span className="settings-cat-type">{cat.type === 'income' ? ' · venit' : ' · cheltuială'}</span>
              </span>
              <span style={{ fontSize: 11, color: 'var(--text-3)' }}>
                {cat.subcategories.length} {expandedCat === cat.id ? '▲' : '▼'}
              </span>
            </button>

            {expandedCat === cat.id && (
              <div className="settings-subs-list">
                {cat.subcategories.map((sub) => (
                  <div key={sub.id} className="settings-sub-item">
                    {editingSub?.id === sub.id ? (
                      <div className="settings-sub-edit-row">
                        <input type="text" value={editSubName} onChange={(e) => setEditSubName(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && handleEditSub()} autoFocus maxLength={50} />
                        <button className="btn-primary" style={{ fontSize: 11, padding: '6px 10px' }}
                          onClick={handleEditSub} disabled={editLoading}>✓</button>
                        <button className="btn-ghost" style={{ fontSize: 11, padding: '6px 8px' }}
                          onClick={() => setEditingSub(null)}>✕</button>
                      </div>
                    ) : deleteSubId === sub.id ? (
                      <div className="confirm-row">
                        <span style={{ fontSize: 12 }}>Ștergi "{sub.name}"?</span>
                        <button className="btn-danger" style={{ fontSize: 11 }}
                          onClick={() => handleDeleteSub(sub.id)}>Da</button>
                        <button className="btn-ghost" style={{ fontSize: 11 }}
                          onClick={() => setDeleteSubId(null)}>Nu</button>
                      </div>
                    ) : (
                      <>
                        <span className="settings-sub-name">{sub.name}</span>
                        <div className="settings-sub-actions">
                          <button className="btn-ghost" style={{ fontSize: 11, padding: '4px 8px' }}
                            onClick={() => { setEditingSub(sub); setEditSubName(sub.name); }}>✏️</button>
                          <button className="btn-ghost" style={{ fontSize: 11, padding: '4px 8px' }}
                            onClick={() => setDeleteSubId(sub.id)}>🗑️</button>
                        </div>
                      </>
                    )}
                  </div>
                ))}

                {addingTo === cat.id ? (
                  <div className="settings-sub-add-row">
                    <input type="text" placeholder="Nume subcategorie..." value={newSubName}
                      onChange={(e) => setNewSubName(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleAddSub(cat.id)} autoFocus maxLength={50} />
                    <button className="btn-primary" style={{ fontSize: 11, padding: '6px 10px' }}
                      onClick={() => handleAddSub(cat.id)} disabled={addingLoading}>
                      {addingLoading ? '...' : '✓'}
                    </button>
                    <button className="btn-ghost" style={{ fontSize: 11, padding: '6px 8px' }}
                      onClick={() => { setAddingTo(null); setNewSubName(''); }}>✕</button>
                  </div>
                ) : (
                  <button className="btn-ghost"
                    style={{ fontSize: 12, padding: '6px 0', width: '100%', textAlign: 'left', color: 'var(--text-3)' }}
                    onClick={() => { setAddingTo(cat.id); setNewSubName(''); }}>
                    + Adaugă subcategorie
                  </button>
                )}
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}

// ─── Pagina Admin ───
type AdminTab = 'users' | 'settings';

export function AdminPage() {
  const { logout } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('users');

  return (
    <div className="container" style={{ paddingBottom: 24 }}>
      <div className="page-header">
        <h1 className="page-title">Admin</h1>
        <button className="btn-ghost" onClick={logout} style={{ fontSize: 13 }}>
          Ieșire
        </button>
      </div>

      <div className="type-filter" style={{ marginBottom: 20 }}>
        <button
          className={`type-filter-btn ${activeTab === 'users' ? 'active' : ''}`}
          onClick={() => setActiveTab('users')}
        >
          👥 Useri
        </button>
        <button
          className={`type-filter-btn ${activeTab === 'settings' ? 'active' : ''}`}
          onClick={() => setActiveTab('settings')}
        >
          ⚙️ Setările mele
        </button>
      </div>

      {activeTab === 'users' ? <UsersTab /> : <SettingsTab />}
    </div>
  );
}
