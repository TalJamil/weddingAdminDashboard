import { useState, useEffect } from 'react';
import axios from 'axios';
import { HiOutlineTrash, HiOutlineHeart } from 'react-icons/hi2';
import '../style/blessings.css';
import { useDialog } from '../components/DialogProvider';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';
const API = `${API_URL}/blessings`;

function Blessings() {
  const { confirm } = useDialog();
  const [blessings, setBlessings] = useState([]);
  const [loading, setLoading] = useState(true);

  const [deleting, setDeleting] = useState(null);
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    fetchBlessings();
  }, []);

  const fetchBlessings = async () => {
    try {
      const { data } = await axios.get(API);
      setBlessings(data);
    } catch (err) {
      console.error('שגיאה בטעינת ברכות', err);
    } finally {
      setLoading(false);
    }
  };

  const deleteBlessing = async (id, fullName) => {
    if (deleting) return;
    const ok = await confirm({
      title: 'מחיקת ברכה',
      message: `למחוק את הברכה מ-${fullName || 'מוזמן'}?`,
      confirmText: 'מחק',
      cancelText: 'ביטול',
      danger: true,
    });
    if (!ok) return;
    setDeleting(id);
    try {
      await axios.delete(`${API}/${id}`);
      setBlessings(prev => prev.filter(b => b._id !== id));
      setMsg({ type: 'success', text: 'הברכה נמחקה' });
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.error || 'שגיאה במחיקת הברכה' });
    }
    setDeleting(null);
    setTimeout(() => setMsg(null), 3000);
  };

  const getInitials = (name) => {
    if (!name || !name.trim()) return '??';
    const parts = name.trim().split(/\s+/);
    return parts.length > 1 ? (parts[0][0] || '') + (parts[1][0] || '') : (parts[0][0] || '?');
  };

  const formatDate = (dateStr) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('he-IL', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div>
      <div className="page-header">
        <h1>ברכות 💐</h1>
        <p>{blessings.length} ברכות התקבלו מהמוזמנים</p>
      </div>

      {msg && (
        <div style={{ margin: '12px 0', padding: '10px 14px', borderRadius: 8, background: msg.type === 'success' ? '#d1fae5' : '#fee2e2', color: msg.type === 'success' ? '#065f46' : '#991b1b' }}>
          {msg.text}
        </div>
      )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: '48px 0', color: '#6b7280' }}>טוען...</div>
      ) : blessings.length === 0 ? (
        <div className="blessings-empty">
          <div className="empty-icon">💌</div>
          <h3>אין ברכות עדיין</h3>
          <p>ברכות שהמוזמנים ישלחו מטופס אישור ההגעה יופיעו כאן</p>
        </div>
      ) : (
        <div className="blessings-grid">
          {blessings.map(b => (
            <div className="blessing-card card" key={b._id}>
              <div className="blessing-header">
                <div className="blessing-author">
                  <div className="blessing-avatar">{getInitials(b.fullName)}</div>
                  <div>
                    <div className="blessing-name">{b.fullName}</div>
                    <div className="blessing-meta">
                      <span className={`badge ${b.side === 'חתן' ? 'badge-info' : 'badge-warning'}`}>צד {b.side}</span>
                      <span className="blessing-date">{formatDate(b.updatedAt)}</span>
                    </div>
                  </div>
                </div>
                <button className="blessing-delete-btn" onClick={() => deleteBlessing(b._id, b.fullName)} title="מחיקת ברכה" disabled={deleting === b._id}>
                  <HiOutlineTrash />
                </button>
              </div>
              <div className="blessing-content">
                <HiOutlineHeart className="blessing-quote-icon" />
                <p>{b.blessing}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default Blessings;
