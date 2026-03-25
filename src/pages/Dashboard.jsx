import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { HiOutlineUsers, HiOutlineCheckCircle, HiOutlineClock, HiOutlineXCircle, HiOutlinePlus, HiOutlinePaintBrush, HiOutlineClipboardDocumentList } from 'react-icons/hi2';
import '../style/dashboard.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';
const API = `${API_URL}/guests`;

const statusBadge = {
  'מאושר': 'badge-success',
  'ממתין': 'badge-warning',
};

function Dashboard() {
  const [guests, setGuests] = useState([]);

  useEffect(() => {
    axios.get(API)
      .then(({ data }) => setGuests(data))
      .catch(err => console.error('שגיאה בטעינת מוזמנים', err));
  }, []);

  const totalInvitations = guests.length;
  const confirmedGuests = guests.filter(g => g.status === 'מאושר').reduce((sum, g) => sum + g.numberOfGuests, 0);
  const pendingCount = guests.filter(g => g.status === 'ממתין').length;
  const notComingCount = guests.filter(g => g.status === 'לא מגיע').length;

  const stats = [
    { label: 'סה"כ מוזמנים', value: totalInvitations, icon: <HiOutlineUsers />, color: 'gold' },
    { label: 'אורחים מאושרים', value: confirmedGuests, icon: <HiOutlineCheckCircle />, color: 'green' },
    { label: 'ממתינים לאישור', value: pendingCount, icon: <HiOutlineClock />, color: 'blue' },
    { label: 'לא מגיעים', value: notComingCount, icon: <HiOutlineXCircle />, color: 'rose' },
  ];

  const recentGuests = guests.slice(-4).reverse();

  const getInitials = (name) => {
    const parts = name.split(' ');
    return parts.length > 1 ? parts[0][0] + parts[1][0] : parts[0][0];
  };

  return (
    <div>
      <div className="page-header">
        <h1>שלום 👋</h1>
        <p>ברוכים הבאים ללוח הבקרה של החתונה</p>
      </div>

      <div className="dashboard-grid">
        {stats.map(stat => (
          <div className="card stat-card" key={stat.label}>
            <div className={`stat-icon ${stat.color}`}>
              {stat.icon}
            </div>
            <div className="stat-info">
              <h3>{stat.value}</h3>
              <p>{stat.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="dashboard-section">
        <h2>פעולות מהירות</h2>
        <div className="quick-actions">
          <Link to="/guests" className="quick-action-btn">
            <span className="action-icon"><HiOutlinePlus /></span>
            הוספת מוזמן
          </Link>
          <Link to="/design" className="quick-action-btn">
            <span className="action-icon"><HiOutlinePaintBrush /></span>
            עיצוב האתר
          </Link>
          <Link to="/changes" className="quick-action-btn">
            <span className="action-icon"><HiOutlineClipboardDocumentList /></span>
            צפייה בשינויים
          </Link>
        </div>
      </div>

      <div className="dashboard-section">
        <h2>מוזמנים אחרונים</h2>
        <div className="recent-list">
          {recentGuests.length > 0 ? recentGuests.map(guest => (
            <div className="recent-item" key={guest._id}>
              <div className="recent-item-info">
                <div className="avatar">{getInitials(guest.fullName)}</div>
                <div>
                  <div className="name">{guest.fullName}</div>
                  <div className="detail">{guest.numberOfGuests} אורחים · צד {guest.side}</div>
                </div>
              </div>
              <span className={`badge ${statusBadge[guest.status]}`}>{guest.status}</span>
            </div>
          )) : <p style={{ textAlign: 'center', color: '#888', padding: '24px 0' }}>אין מוזמנים עדיין</p>}
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
