import { useState, useEffect } from 'react';
import axios from 'axios';
import { HiOutlinePlus, HiOutlinePencilSquare, HiOutlineTrash, HiOutlinePaintBrush } from 'react-icons/hi2';
import '../style/changes.css';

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
  const [filter, setFilter] = useState('all');
  const [changes, setChanges] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchChanges = async () => {
    try {
      const { data } = await axios.get(`${API_URL}/activity-log`, {
        params: { type: filter }
      });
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
    try {
      await axios.delete(`${API_URL}/activity-log/${id}`);
      setChanges(prev => prev.filter(c => c._id !== id));
    } catch (err) {
      console.error('שגיאה במחיקה', err);
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>שינויים</h1>
        <p>היסטוריית כל השינויים שבוצעו באתר ובניהול</p>
      </div>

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
