import { useState, useEffect } from 'react';
import axios from 'axios';
import { HiOutlineCheck, HiOutlineXMark, HiOutlineTrash, HiOutlineShieldCheck, HiOutlineUser } from 'react-icons/hi2';
import '../style/usermanagement.css';
import { useDialog } from '../components/DialogProvider';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

function UserManagement() {
  const { confirm } = useDialog();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState(null);
  const [busyUserId, setBusyUserId] = useState(null);

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    try {
      const token = localStorage.getItem('token');
      const { data } = await axios.get(`${API_URL}/auth/users`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setUsers(data);
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'שגיאה בטעינת המשתמשים' });
    } finally {
      setLoading(false);
    }
  };

  const showMsg = (type, text) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 3000);
  };

  const approveUser = async (id) => {
    if (busyUserId) return;
    setBusyUserId(id);
    try {
      const token = localStorage.getItem('token');
      const { data } = await axios.patch(`${API_URL}/auth/users/${id}/approve`, {}, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setUsers(prev => prev.map(u => u._id === id ? data : u));
      showMsg('success', `${data.firstName} אושר בהצלחה ✓`);
    } catch (err) {
      showMsg('error', err.response?.data?.error || 'שגיאה באישור');
    } finally {
      setBusyUserId(null);
    }
  };

  const rejectUser = async (id) => {
    if (busyUserId) return;
    setBusyUserId(id);
    try {
      const token = localStorage.getItem('token');
      const { data } = await axios.patch(`${API_URL}/auth/users/${id}/reject`, {}, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setUsers(prev => prev.map(u => u._id === id ? data : u));
      showMsg('success', `האישור של ${data.firstName} בוטל`);
    } catch (err) {
      showMsg('error', err.response?.data?.error || 'שגיאה בביטול');
    } finally {
      setBusyUserId(null);
    }
  };

  const toggleRole = async (id, currentRole) => {
    if (busyUserId) return;
    const newRole = currentRole === 'superadmin' ? 'admin' : 'superadmin';
    setBusyUserId(id);
    try {
      const token = localStorage.getItem('token');
      const { data } = await axios.patch(`${API_URL}/auth/users/${id}/role`, { role: newRole }, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setUsers(prev => prev.map(u => u._id === id ? data : u));
      showMsg('success', `${data.firstName} הוגדר כ-${newRole === 'superadmin' ? 'סופר-אדמין' : 'אדמין'}`);
    } catch (err) {
      showMsg('error', err.response?.data?.error || 'שגיאה בשינוי תפקיד');
    } finally {
      setBusyUserId(null);
    }
  };

  const deleteUser = async (id, name) => {
    if (busyUserId) return;
    const ok = await confirm({
      title: 'מחיקת משתמש',
      message: `למחוק את המשתמש ${name}?`,
      confirmText: 'מחק',
      cancelText: 'ביטול',
      danger: true,
    });
    if (!ok) return;
    setBusyUserId(id);
    try {
      const token = localStorage.getItem('token');
      await axios.delete(`${API_URL}/auth/users/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setUsers(prev => prev.filter(u => u._id !== id));
      showMsg('success', `${name} נמחק מהמערכת`);
    } catch (err) {
      showMsg('error', err.response?.data?.error || 'שגיאה במחיקה');
    } finally {
      setBusyUserId(null);
    }
  };

  const pendingUsers = users.filter(u => !u.approved);
  const approvedUsers = users.filter(u => u.approved);

  if (loading) return <div className="loading-state">טוען משתמשים...</div>;

  return (
    <div>
      <div className="page-header">
        <h1>ניהול משתמשי מערכת</h1>
        <p>אישור משתמשים חדשים, שינוי תפקידים והרשאות</p>
      </div>

      {message && (
        <div className={`site-message ${message.type}`}>{message.text}</div>
      )}

      {/* ממתינים לאישור */}
      {pendingUsers.length > 0 && (
        <div className="card um-card">
          <h3 className="um-section-title">
            <span className="um-badge-count">{pendingUsers.length}</span>
            ממתינים לאישור
          </h3>
          <div className="um-list">
            {pendingUsers.map(user => (
              <div key={user._id} className="um-item um-item-pending">
                <div className="um-item-info">
                  <div className="um-avatar pending">
                    <HiOutlineUser />
                  </div>
                  <div>
                    <div className="um-name">{user.firstName}</div>
                    <div className="um-email">{user.email}</div>
                    <div className="um-date">נרשם {new Date(user.createdAt).toLocaleDateString('he-IL')}</div>
                  </div>
                </div>
                <div className="um-actions">
                  <button className="um-btn um-btn-approve" onClick={() => approveUser(user._id)} title="אשר משתמש" disabled={busyUserId === user._id}>
                    <HiOutlineCheck /> {busyUserId === user._id ? 'מעדכן...' : 'אישור'}
                  </button>
                  <button className="um-btn um-btn-delete" onClick={() => deleteUser(user._id, user.firstName)} title="מחק משתמש" disabled={busyUserId === user._id}>
                    <HiOutlineTrash />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* משתמשים מאושרים */}
      <div className="card um-card">
        <h3 className="um-section-title">
          משתמשים פעילים ({approvedUsers.length})
        </h3>
        {approvedUsers.length === 0 ? (
          <p className="um-empty">אין משתמשים מאושרים</p>
        ) : (
          <div className="um-list">
            {approvedUsers.map(user => (
              <div key={user._id} className="um-item">
                <div className="um-item-info">
                  <div className={`um-avatar ${user.role === 'superadmin' ? 'super' : ''}`}>
                    {user.role === 'superadmin' ? <HiOutlineShieldCheck /> : <HiOutlineUser />}
                  </div>
                  <div>
                    <div className="um-name">
                      {user.firstName}
                      <span className={`um-role-badge ${user.role}`}>
                        {user.role === 'superadmin' ? 'סופר-אדמין' : 'אדמין'}
                      </span>
                    </div>
                    <div className="um-email">{user.email}</div>
                  </div>
                </div>
                <div className="um-actions">
                  <button
                    className={`um-btn ${user.role === 'superadmin' ? 'um-btn-demote' : 'um-btn-promote'}`}
                    onClick={() => toggleRole(user._id, user.role)}
                    title={user.role === 'superadmin' ? 'הורד לאדמין' : 'הפוך לסופר-אדמין'}
                    disabled={busyUserId === user._id}
                  >
                    <HiOutlineShieldCheck />
                    {user.role === 'superadmin' ? 'הורד לאדמין' : 'הפוך לסופר-אדמין'}
                  </button>
                  <button className="um-btn um-btn-reject" onClick={() => rejectUser(user._id)} title="בטל אישור" disabled={busyUserId === user._id}>
                    <HiOutlineXMark />
                  </button>
                  <button className="um-btn um-btn-delete" onClick={() => deleteUser(user._id, user.firstName)} title="מחק" disabled={busyUserId === user._id}>
                    <HiOutlineTrash />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default UserManagement;
