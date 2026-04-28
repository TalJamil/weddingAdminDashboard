import { useState, useEffect } from 'react';
import { Routes, Route } from 'react-router-dom';
import axios from 'axios';
import Navbar from './components/Navbar';
import Dashboard from './pages/Dashboard';
import GuestList from './pages/GuestList';
import SeatingArrangement from './pages/SeatingArrangement';
import SiteDesign from './pages/SiteDesign';
import Changes from './pages/Changes';
import Blessings from './pages/Blessings';
import UserManagement from './pages/UserManagement';
import WhatsAppJobs from './pages/WhatsAppJobs';
import AuthPage from './pages/AuthPage';
import { DialogProvider } from './components/DialogProvider';
import './style/global.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

// Interceptor גלובלי שמצרף את הטוקן לכל בקשה
axios.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// אם השרת מחזיר 401 — מנתקים את המשתמש אוטומטית
axios.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err?.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      if (window.location.pathname !== '/') {
        window.location.href = '/';
      }
    }
    return Promise.reject(err);
  }
);

function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      setChecking(false);
      return;
    }

    axios.get(`${API_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => setUser(res.data))
      .catch(() => {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
      })
      .finally(() => setChecking(false));
  }, []);

  const handleLogin = (userData) => {
    setUser(userData);
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
  };

  if (checking) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', fontFamily: 'Heebo, sans-serif', color: '#6b7280' }}>
        טוען...
      </div>
    );
  }

  if (!user) {
    return (
      <DialogProvider>
        <AuthPage onLogin={handleLogin} />
      </DialogProvider>
    );
  }

  return (
    <DialogProvider>
      <div className="app-layout">
        <Navbar user={user} onLogout={handleLogout} />
        <main className="main-content">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/guests" element={<GuestList />} />
            <Route path="/seating" element={<SeatingArrangement />} />
            <Route path="/design" element={<SiteDesign />} />
            <Route path="/blessings" element={<Blessings />} />
            <Route path="/changes" element={<Changes />} />
            <Route path="/whatsapp" element={<WhatsAppJobs />} />
            {user?.role === 'superadmin' && (
              <Route path="/users" element={<UserManagement />} />
            )}
          </Routes>
        </main>
      </div>
    </DialogProvider>
  );
}

export default App;
