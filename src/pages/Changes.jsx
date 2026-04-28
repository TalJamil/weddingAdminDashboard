import { useState, useEffect } from 'react';
import axios from 'axios';
import { HiOutlinePlus, HiOutlinePencilSquare, HiOutlineTrash, HiOutlinePaintBrush } from 'react-icons/hi2';
import '../style/changes.css';
import { useDialog } from '../components/DialogProvider';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

const typeIcons = {
  add: <HiOutlinePlus />,
  edit: <HiOutlinePencilSquare />,
  delete: <HiOutlineTrash />,
  design: <HiOutlinePaintBrush />,
};

const filterOptions = [
  { key: 'all', label: 'הכל' },
  { key: 'add', label: 'הוספות' },
  { key: 'edit', label: 'עריכות' },
  { key: 'delete', label: 'מחיקות' },
  { key: 'design', label: 'עיצוב' },
];

function formatTimeAgo(dateStr) {
  const now = new Date();
  const date = new Date(dateStr);
  const diffMs = now - date;
  const diffMin = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMin < 1) return 'עכשיו';
  if (diffMin < 60) return `לפני ${diffMin} דקות`;
  if (diffHours < 24) return `לפני ${diffHours} שעות`;
  if (diffDays === 1) return 'אתמול';
  if (diffDays < 7) return `לפני ${diffDays} ימים`;
  return date.toLocaleDateString('he-IL');
}

function Changes() {
  const { confirm } = useDialog();
  const [filter, setFilter] = useState('all');
  const [changes, setChanges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState(null);

  const fetchChanges = async () => {
    try {
      const params = filter === 'all' ? {} : { type: filter };
      const { data } = await axios.get(`${API_URL}/activity-log`, { params });
      setChanges(data);
    } catch (err) {
      console.error('שגיאה בטעינת שינויים', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    fetchChanges();
  }, [filter]);

  const handleDelete = async (id) => {
    const ok = await confirm({
      title: 'מחיקת רשומת היסטוריה',
      message: 'למחוק את רשומת השינוי?\nהמחיקה היא קבועה ואי אפשר לשחזר.',
      confirmText: 'מחק',
      cancelText: 'ביטול',
      danger: true,
    });
    if (!ok) return;
    try {
      await axios.delete(`${API_URL}/activity-log/${id}`);
      setChanges(prev => prev.filter(c => c._id !== id));
      setMsg({ type: 'success', text: 'הרשומה נמחקה' });
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.error || 'שגיאה במחיקה' });
    }
    setTimeout(() => setMsg(null), 3000);
  };

  return (
    <div>
      <div className="page-header">
        <h1>שינויים</h1>
        <p>היסטוריית כל השינויים שבוצעו באתר ובניהול</p>
      </div>

      {msg && (
        <div style={{ margin: '12px 0', padding: '10px 14px', borderRadius: 8, background: msg.type === 'success' ? '#d1fae5' : '#fee2e2', color: msg.type === 'success' ? '#065f46' : '#991b1b' }}>
          {msg.text}
        </div>
      )}

      <div className="changes-filters">
        {filterOptions.map(f => (
          <button
            key={f.key}
            className={`filter-btn ${filter === f.key ? 'active' : ''}`}
            onClick={() => setFilter(f.key)}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="changes-timeline">
        {loading ? (
          <div className="card changes-empty">
            <p>טוען...</p>
          </div>
        ) : changes.length > 0 ? (
          changes.map(change => (
            <div className="card change-item" key={change._id}>
              <div className={`change-icon ${change.type}`}>
                {typeIcons[change.type]}
              </div>
              <div className="change-content">
                <h4>{change.title}</h4>
                <p>{change.description}</p>
                <div className="change-meta">
                  <span>{formatTimeAgo(change.createdAt)}</span>
                  <span className="dot" />
                  <span>{change.user}</span>
                </div>
              </div>
              <button className="undo-btn" title="מחיקה" onClick={() => handleDelete(change._id)}>
                <HiOutlineTrash /> מחיקה
              </button>
            </div>
          ))
        ) : (
          <div className="card changes-empty">
            <div className="empty-icon">📋</div>
            <h3>אין שינויים להצגה</h3>
            <p>לא נמצאו שינויים מסוג זה</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default Changes;
