import { useState, useEffect, useCallback } from 'react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatDate } from '../lib/format';
import { CategoryIcon } from '../lib/categories';
import type { Category, Subcategory } from '../types';

interface AdminUser {
  id: string;
  username: string;
  role: string;
  createdAt: string;
}

// ─── Users tab ───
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
      showToast("Couldn't load users", 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const handleAddUser = async () => {
    if (!newUsername.trim() || !newPassword.trim()) {
      showToast('Username and password are both required', 'error');
      return;
    }
    setAdding(true);
    try {
      await api.post('/admin/users', {
        username: newUsername.trim(),
        password: newPassword,
        role: newRole,
      });
      showToast('User created ✓');
      setNewUsername('');
      setNewPassword('');
      setNewRole('guest');
      setShowAddForm(false);
      fetchUsers();
    } catch (err: unknown) {
      const axiosError = err as { response?: { data?: { error?: string } } };
      showToast(axiosError?.response?.data?.error ?? 'Something went wrong', 'error');
    } finally {
      setAdding(false);
    }
  };

  const handleChangePassword = async (id: string) => {
    if (!editPassword.trim()) { showToast("Password can't be empty", 'error'); return; }
    setEditLoading(true);
    try {
      await api.put(`/admin/users/${id}`, { password: editPassword });
      showToast('Password updated ✓');
      setEditingId(null);
      setEditPassword('');
    } catch {
      showToast("Couldn't update the password", 'error');
    } finally {
      setEditLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.delete(`/admin/users/${id}`);
      showToast('User deleted');
      setDeleteId(null);
      fetchUsers();
    } catch (err: unknown) {
      const axiosError = err as { response?: { data?: { error?: string } } };
      showToast(axiosError?.response?.data?.error ?? "Couldn't delete that", 'error');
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
          {showAddForm ? '✕ Cancel' : '+ New user'}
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
            <label>Password</label>
            <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)}
              placeholder="password" />
          </div>
          <div className="form-group">
            <label>Role</label>
            <select value={newRole} onChange={(e) => setNewRole(e.target.value as 'guest' | 'admin')}>
              <option value="guest">Guest</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <button className="btn-primary" onClick={handleAddUser} disabled={adding}
            style={{ padding: '10px', marginTop: 4 }}>
            {adding ? 'Creating...' : 'Create user'}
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
                    {user.role} · {formatDate(user.createdAt)}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    className="btn-ghost"
                    style={{ fontSize: 11, padding: '5px 8px' }}
                    onClick={() => { setEditingId(editingId === user.id ? null : user.id); setEditPassword(''); }}
                    aria-label="Change password"
                  >
                    🔑
                  </button>
                  {deleteId === user.id ? (
                    <>
                      <button className="btn-danger" style={{ fontSize: 11 }} onClick={() => handleDelete(user.id)}>Yes</button>
                      <button className="btn-ghost" style={{ fontSize: 11 }} onClick={() => setDeleteId(null)}>No</button>
                    </>
                  ) : (
                    <button className="btn-ghost" style={{ fontSize: 11, padding: '5px 8px' }}
                      onClick={() => setDeleteId(user.id)} aria-label="Delete user">🗑️</button>
                  )}
                </div>
              </div>

              {editingId === user.id && (
                <div style={{ padding: '8px 12px', display: 'flex', gap: 8 }}>
                  <input
                    type="password"
                    placeholder="New password..."
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleChangePassword(user.id)}
                    autoFocus
                    style={{ flex: 1 }}
                  />
                  <button className="btn-primary" style={{ fontSize: 12, padding: '6px 12px' }}
                    onClick={() => handleChangePassword(user.id)} disabled={editLoading}>
                    {editLoading ? '...' : 'Save'}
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

// ─── Settings tab (admin's own subcategories) ───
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
      showToast("Couldn't load categories", 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { fetchCategories(); }, [fetchCategories]);

  const handleAddSub = async (categoryId: string) => {
    if (!newSubName.trim()) { showToast('Give it a name first', 'error'); return; }
    setAddingLoading(true);
    try {
      await api.post('/finance/subcategories', { name: newSubName.trim(), categoryId });
      showToast('Subcategory added ✓');
      setNewSubName('');
      setAddingTo(null);
      fetchCategories();
    } catch (err: unknown) {
      const axiosError = err as { response?: { data?: { error?: string } } };
      showToast(axiosError?.response?.data?.error ?? 'Something went wrong', 'error');
    } finally {
      setAddingLoading(false);
    }
  };

  const handleEditSub = async () => {
    if (!editingSub || !editSubName.trim()) return;
    setEditLoading(true);
    try {
      await api.put(`/finance/subcategories/${editingSub.id}`, { name: editSubName.trim() });
      showToast('Subcategory updated ✓');
      setEditingSub(null);
      fetchCategories();
    } catch (err: unknown) {
      const axiosError = err as { response?: { data?: { error?: string } } };
      showToast(axiosError?.response?.data?.error ?? 'Something went wrong', 'error');
    } finally {
      setEditLoading(false);
    }
  };

  const handleDeleteSub = async (id: string) => {
    try {
      await api.delete(`/finance/subcategories/${id}`);
      showToast('Subcategory deleted');
      setDeleteSubId(null);
      fetchCategories();
    } catch (err: unknown) {
      const axiosError = err as { response?: { data?: { error?: string } } };
      showToast(axiosError?.response?.data?.error ?? "Couldn't delete that", 'error');
    }
  };

  return (
    <div>
      <p style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 16, lineHeight: 1.5 }}>
        Your personal subcategories — other users won't see them.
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
                {cat.icon && <><CategoryIcon icon={cat.icon} size={16} />{' '}</>}<strong>{cat.name}</strong>
                <span className="settings-cat-type">{cat.type === 'income' ? ' · income' : ' · expense'}</span>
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
                          onClick={handleEditSub} disabled={editLoading} aria-label="Save">✓</button>
                        <button className="btn-ghost" style={{ fontSize: 11, padding: '6px 8px' }}
                          onClick={() => setEditingSub(null)} aria-label="Cancel">✕</button>
                      </div>
                    ) : deleteSubId === sub.id ? (
                      <div className="confirm-row">
                        <span style={{ fontSize: 12 }}>Delete "{sub.name}"?</span>
                        <button className="btn-danger" style={{ fontSize: 11 }}
                          onClick={() => handleDeleteSub(sub.id)}>Yes</button>
                        <button className="btn-ghost" style={{ fontSize: 11 }}
                          onClick={() => setDeleteSubId(null)}>No</button>
                      </div>
                    ) : (
                      <>
                        <span className="settings-sub-name">{sub.name}</span>
                        <div className="settings-sub-actions">
                          <button className="btn-ghost" style={{ fontSize: 11, padding: '4px 8px' }}
                            onClick={() => { setEditingSub(sub); setEditSubName(sub.name); }}
                            aria-label="Rename subcategory">✏️</button>
                          <button className="btn-ghost" style={{ fontSize: 11, padding: '4px 8px' }}
                            onClick={() => setDeleteSubId(sub.id)} aria-label="Delete subcategory">🗑️</button>
                        </div>
                      </>
                    )}
                  </div>
                ))}

                {addingTo === cat.id ? (
                  <div className="settings-sub-add-row">
                    <input type="text" placeholder="Subcategory name..." value={newSubName}
                      onChange={(e) => setNewSubName(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleAddSub(cat.id)} autoFocus maxLength={50} />
                    <button className="btn-primary" style={{ fontSize: 11, padding: '6px 10px' }}
                      onClick={() => handleAddSub(cat.id)} disabled={addingLoading} aria-label="Add">
                      {addingLoading ? '...' : '✓'}
                    </button>
                    <button className="btn-ghost" style={{ fontSize: 11, padding: '6px 8px' }}
                      onClick={() => { setAddingTo(null); setNewSubName(''); }} aria-label="Cancel">✕</button>
                  </div>
                ) : (
                  <button className="btn-ghost"
                    style={{ fontSize: 12, padding: '6px 0', width: '100%', textAlign: 'left', color: 'var(--text-3)' }}
                    onClick={() => { setAddingTo(cat.id); setNewSubName(''); }}>
                    + Add subcategory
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

// ─── Admin page ───
type AdminTab = 'users' | 'settings';

export function AdminPage() {
  const { logout } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('users');

  return (
    <div className="container" style={{ paddingBottom: 24 }}>
      <div className="page-header">
        <h1 className="page-title">Admin</h1>
        <button className="btn-ghost" onClick={() => logout()} style={{ fontSize: 13 }}>
          Log out
        </button>
      </div>

      <div className="type-filter" style={{ marginBottom: 20 }}>
        <button
          className={`type-filter-btn ${activeTab === 'users' ? 'active' : ''}`}
          onClick={() => setActiveTab('users')}
        >
          👥 Users
        </button>
        <button
          className={`type-filter-btn ${activeTab === 'settings' ? 'active' : ''}`}
          onClick={() => setActiveTab('settings')}
        >
          ⚙️ My settings
        </button>
      </div>

      {activeTab === 'users' ? <UsersTab /> : <SettingsTab />}
    </div>
  );
}
