import { NavLink } from 'react-router-dom';
import { useEffect, useState } from 'react';
import axios from 'axios';
import { HiOutlineHome, HiOutlineUsers, HiOutlineTableCells, HiOutlinePaintBrush, HiOutlineClipboardDocumentList, HiOutlineArrowRightOnRectangle, HiOutlineShieldCheck, HiOutlineHeart, HiOutlinePaperAirplane } from 'react-icons/hi2';
import '../style/navbar.css';
import { useDialog } from './DialogProvider';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

function Navbar({ user, onLogout }) {
  const [activeJob, setActiveJob] = useState(null);
  const { confirm } = useDialog();

  useEffect(() => {
    let cancelled = false;
    const fetchActive = async () => {
      try {
        const { data } = await axios.get(`${API_URL}/whatsapp/jobs`);
        if (cancelled) return;
        const running = (data.jobs || []).find((j) => j.status === 'running');
        setActiveJob(running || null);
      } catch {
        if (!cancelled) setActiveJob(null);
      }
    };
    fetchActive();
    const id = setInterval(fetchActive, 3000);
    return () => { cancelled = true; clearInterval(id); };
  }, []);

  const handleLogout = async () => {
    const ok = await confirm({
      title: 'התנתקות',
      message: 'האם להתנתק מהמערכת?',
      confirmText: 'התנתק',
      cancelText: 'ביטול',
      danger: true,
    });
    if (ok) onLogout();
  };

  const activePct = activeJob && activeJob.total > 0
    ? Math.round(((activeJob.sent + activeJob.failed + activeJob.invalid + activeJob.skipped) / activeJob.total) * 100)
    : 0;

  return (
    <nav className="navbar">
      <div className="navbar-brand">
        <h2>💍 ניהול החתונה</h2>
        {user && <span>שלום, {user.firstName}</span>}
      </div>

      <ul className="navbar-menu">
        <li>
          <NavLink to="/" className={({ isActive }) => `navbar-link ${isActive ? 'active' : ''}`} end>
            <span className="icon"><HiOutlineHome /></span>
            דף הבית
          </NavLink>
        </li>
        <li>
          <NavLink to="/guests" className={({ isActive }) => `navbar-link ${isActive ? 'active' : ''}`}>
            <span className="icon"><HiOutlineUsers /></span>
            רשימת מוזמנים
          </NavLink>
        </li>
        <li>
          <NavLink to="/seating" className={({ isActive }) => `navbar-link ${isActive ? 'active' : ''}`}>
            <span className="icon"><HiOutlineTableCells /></span>
            סידור שולחנות
          </NavLink>
        </li>
        <li>
          <NavLink to="/whatsapp" className={({ isActive }) => `navbar-link ${isActive ? 'active' : ''}`}>
            <span className="icon"><HiOutlinePaperAirplane /></span>
            <span style={{ flex: 1 }}>סטטוס וואטסאפ</span>
            {activeJob && (
              <span style={{
                fontSize: 11,
                background: '#16a34a',
                color: '#fff',
                padding: '2px 8px',
                borderRadius: 999,
                fontWeight: 700,
                marginInlineStart: 6,
                animation: 'pulse 1.5s ease-in-out infinite',
              }}>
                {activePct}%
              </span>
            )}
          </NavLink>
          {activeJob && (
            <div style={{
              height: 3,
              background: '#e5e7eb',
              marginTop: 2,
              marginInlineStart: 38,
              marginInlineEnd: 14,
              borderRadius: 2,
              overflow: 'hidden',
            }}>
              <div style={{
                height: '100%',
                width: `${activePct}%`,
                background: '#16a34a',
                transition: 'width 1s linear',
              }} />
            </div>
          )}
        </li>
        <li>
          <NavLink to="/design" className={({ isActive }) => `navbar-link ${isActive ? 'active' : ''}`}>
            <span className="icon"><HiOutlinePaintBrush /></span>
            עיצוב האתר
          </NavLink>
        </li>
        <li>
          <NavLink to="/blessings" className={({ isActive }) => `navbar-link ${isActive ? 'active' : ''}`}>
            <span className="icon"><HiOutlineHeart /></span>
            ברכות
          </NavLink>
        </li>
        <li>
          <NavLink to="/changes" className={({ isActive }) => `navbar-link ${isActive ? 'active' : ''}`}>
            <span className="icon"><HiOutlineClipboardDocumentList /></span>
            שינויים
          </NavLink>
        </li>
        {user?.role === 'superadmin' && (
        <li>
          <NavLink to="/users" className={({ isActive }) => `navbar-link ${isActive ? 'active' : ''}`}>
            <span className="icon"><HiOutlineShieldCheck /></span>
            ניהול משתמשים
          </NavLink>
        </li>
        )}
      </ul>

      <div className="navbar-footer">
        <button className="navbar-link" onClick={handleLogout}>
          <span className="icon"><HiOutlineArrowRightOnRectangle /></span>
          התנתקות
        </button>
      </div>
      <style>{`
        @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.6; } }
      `}</style>
    </nav>
  );
}

export default Navbar;
