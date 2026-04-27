import { NavLink } from 'react-router-dom';
import { HiOutlineHome, HiOutlineUsers, HiOutlineTableCells, HiOutlinePaintBrush, HiOutlineClipboardDocumentList, HiOutlineArrowRightOnRectangle, HiOutlineShieldCheck, HiOutlineHeart } from 'react-icons/hi2';
import '../style/navbar.css';

function Navbar({ user, onLogout }) {
  const handleLogout = () => {
    if (window.confirm('האם להתנתק?')) onLogout();
  };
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
    </nav>
  );
}

export default Navbar;
