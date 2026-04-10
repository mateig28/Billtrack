import { useState, useEffect, useCallback } from 'react';
import api from '../lib/api';
import { useToast } from '../context/ToastContext';
import type { User } from '../types';

interface AdminUser extends User {
  createdAt: string;
}

// ─── Modal creare/editare user
interface UserModalProps {
  editUser?: AdminUser | null;
  onClose: () => void;
  onSaved: () => void;
}

function UserModal({ editUser, onClose, onSaved }: UserModalProps) {
  const { showToast } = useToast();
  const [username, setUsername] = useState(editUser?.username ?? '');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState(editUser?.role ?? 'guest');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!editUser && (!username.trim() || !password)) {
      showToast('Username și parola sunt obligatorii', 'error');
      return;
    }
    setSaving(true);
    try {
      if (editUser) {
        const data: { role?: string; password?: string } = { role };
        if (password) data.password = password;
        await api.put(`/admin/users/${editUser.id}`, data);
        showToast('User actualizat ✓');
      } else {
        await api.post('/admin/users', { username: username.trim(), password, role });
        showToast('User creat ✓');
      }
      onSaved();
      onClose();
    } catch (err: unknown) {
      const axiosError = err as { response?: { data?: { error?: string } } };
      showToast(axiosError?.response?.data?.error ?? 'Eroare la salvare', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <span className="modal-title">{editUser ? 'Editează user' : 'User nou'}</span>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        <div className="modal-body">
          {!editUser && (
            <div className="form-group">
              <label>Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="username"
                autoFocus
              />
            </div>
          )}

          <div className="form-group">
            <label>Parolă {editUser && '(lasă gol pentru neschimbat)'}</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={editUser ? '••••••••' : 'parolă'}
            />
          </div>

          <div className="form-group">
            <label>Rol</label>
            <select value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="admin">Admin</option>
              <option value="guest">Guest</option>
              <option value="viewer">Viewer</option>
            </select>
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn-ghost" onClick={onClose}>Anulează</button>
          <button className="btn-primary" onClick={handleSave} disabled={saving} style={{ padding: 12 }}>
            {saving ? 'Se salvează...' : editUser ? 'Actualizează' : 'Creează'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Pagina principală Admin
export function AdminPage() {
  const { showToast } = useToast();

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editUser, setEditUser] = useState<AdminUser | null>(null);

  // Câmpuri pentru ștergere cu CONFIRM
  const [confirmAll, setConfirmAll] = useState('');
  const [confirmMonth, setConfirmMonth] = useState('');
  const [delMonth, setDelMonth] = useState(String(new Date().getMonth() + 1));
  const [delYear, setDelYear] = useState(String(new Date().getFullYear()));
  const [deleting, setDeleting] = useState(false);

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
  }, []);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const handleDeleteUser = async (id: string) => {
    try {
      await api.delete(`/admin/users/${id}`);
      showToast('User șters');
      fetchUsers();
    } catch (err: unknown) {
      const axiosError = err as { response?: { data?: { error?: string } } };
      showToast(axiosError?.response?.data?.error ?? 'Eroare la ștergere', 'error');
    }
  };

  const handleDeleteAll = async () => {
    if (confirmAll !== 'CONFIRM') {
      showToast('Scrie CONFIRM pentru a continua', 'error');
      return;
    }
    setDeleting(true);
    try {
      const res = await api.delete('/admin/data/transactions', { data: { confirm: 'CONFIRM' } });
      showToast((res.data as { message: string }).message);
      setConfirmAll('');
    } catch {
      showToast('Eroare la ștergere', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteMonth = async () => {
    if (confirmMonth !== 'CONFIRM') {
      showToast('Scrie CONFIRM pentru a continua', 'error');
      return;
    }
    setDeleting(true);
    try {
      const res = await api.delete('/admin/data/transactions/month', {
        data: { confirm: 'CONFIRM', month: parseInt(delMonth), year: parseInt(delYear) },
      });
      showToast((res.data as { message: string }).message);
      setConfirmMonth('');
    } catch {
      showToast('Eroare la ștergere', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="container" style={{ paddingBottom: 24 }}>
      <div className="page-header">
        <h1 className="page-title">Admin</h1>
        <button
          className="btn-ghost"
          onClick={() => { setEditUser(null); setShowModal(true); }}
          style={{ fontSize: 13 }}
        >
          + User nou
        </button>
      </div>

      {/* ── Gestionare useri ── */}
      <div className="admin-section">
        <div className="admin-section-title">Utilizatori</div>

        {loading ? (
          <div className="loading-state"><div className="spinner" /></div>
        ) : (
          users.map((u) => (
            <div key={u.id} className="admin-user-row">
              <div>
                <span className="admin-user-name">{u.username}</span>
                <span className={`admin-user-role ${u.role}`}>{u.role}</span>
              </div>
              <div className="admin-user-actions">
                <button
                  className="btn-ghost"
                  style={{ fontSize: 12, padding: '5px 10px' }}
                  onClick={() => { setEditUser(u); setShowModal(true); }}
                >
                  ✏️
                </button>
                <button
                  className="btn-danger"
                  style={{ fontSize: 12, padding: '5px 10px' }}
                  onClick={() => handleDeleteUser(u.id)}
                >
                  🗑️
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* ── Zona periculoasă ── */}
      <div className="admin-danger-zone">
        <div className="admin-danger-title">⚠️ Zonă periculoasă</div>

        {/* Șterge toate tranzacțiile */}
        <div className="admin-danger-action">
          <p className="admin-danger-desc">
            Șterge <strong>toate tranzacțiile</strong> din contul tău. Această acțiune nu poate fi anulată.
          </p>
          <div className="admin-confirm-row">
            <input
              type="text"
              placeholder='Scrie "CONFIRM"'
              value={confirmAll}
              onChange={(e) => setConfirmAll(e.target.value)}
            />
            <button
              className="btn-danger"
              onClick={handleDeleteAll}
              disabled={deleting || confirmAll !== 'CONFIRM'}
              style={{ flexShrink: 0 }}
            >
              Șterge tot
            </button>
          </div>
        </div>

        {/* Șterge tranzacțiile dintr-o lună */}
        <div className="admin-danger-action">
          <p className="admin-danger-desc">
            Șterge tranzacțiile dintr-o <strong>lună specifică</strong>.
          </p>
          <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
            <input
              type="number"
              placeholder="Lună (1-12)"
              value={delMonth}
              onChange={(e) => setDelMonth(e.target.value)}
              min="1"
              max="12"
              style={{ flex: 1 }}
            />
            <input
              type="number"
              placeholder="An"
              value={delYear}
              onChange={(e) => setDelYear(e.target.value)}
              style={{ flex: 1 }}
            />
          </div>
          <div className="admin-confirm-row">
            <input
              type="text"
              placeholder='Scrie "CONFIRM"'
              value={confirmMonth}
              onChange={(e) => setConfirmMonth(e.target.value)}
            />
            <button
              className="btn-danger"
              onClick={handleDeleteMonth}
              disabled={deleting || confirmMonth !== 'CONFIRM'}
              style={{ flexShrink: 0 }}
            >
              Șterge luna
            </button>
          </div>
        </div>
      </div>

      {/* Modal */}
      {showModal && (
        <UserModal
          editUser={editUser}
          onClose={() => { setShowModal(false); setEditUser(null); }}
          onSaved={fetchUsers}
        />
      )}
    </div>
  );
}
