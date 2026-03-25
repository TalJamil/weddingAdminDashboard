import { useState, useRef } from 'react';
import axios from 'axios';
import '../style/auth.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

function AuthPage({ onLogin }) {
  const [mode, setMode] = useState('login'); // login | register | forgot | code | newpass
  const [form, setForm] = useState({ firstName: '', email: '', password: '', code: '', newPassword: '' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const codeRefs = useRef([]);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setError('');
    setSuccess('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      if (mode === 'login') {
        const { data } = await axios.post(`${API_URL}/auth/login`, {
          email: form.email,
          password: form.password,
        });
        localStorage.setItem('token', data.token);
        localStorage.setItem('user', JSON.stringify(data.user));
        onLogin(data.user);
      } else if (mode === 'register') {
        if (!form.firstName.trim()) {
          setError('נא להזין שם פרטי');
          setLoading(false);
          return;
        }
        const { data } = await axios.post(`${API_URL}/auth/register`, {
          firstName: form.firstName,
          email: form.email,
          password: form.password,
        });
        if (data.pendingApproval) {
          setSuccess(data.message);
          setTimeout(() => {
            switchMode('login');
          }, 3000);
        } else {
          localStorage.setItem('token', data.token);
          localStorage.setItem('user', JSON.stringify(data.user));
          onLogin(data.user);
        }
      } else if (mode === 'forgot') {
        await axios.post(`${API_URL}/auth/forgot-password`, { email: form.email });
        setSuccess('קוד איפוס נשלח למייל שלך');
        setMode('code');
      } else if (mode === 'code') {
        // בדיקה ראשונית של הקוד ומעבר לשלב סיסמה חדשה
        if (!form.code || form.code.length !== 6) {
          setError('נא להזין קוד בן 6 ספרות');
          setLoading(false);
          return;
        }
        setMode('newpass');
      } else if (mode === 'newpass') {
        const { data } = await axios.post(`${API_URL}/auth/reset-password`, {
          email: form.email,
          code: form.code,
          newPassword: form.newPassword,
        });
        setSuccess(data.message);
        setTimeout(() => {
          setMode('login');
          setForm({ firstName: '', email: '', password: '', code: '', newPassword: '' });
          setSuccess('');
        }, 2000);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'שגיאה בחיבור לשרת');
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (newMode) => {
    setMode(newMode);
    setError('');
    setSuccess('');
    if (newMode === 'login' || newMode === 'register') {
      setForm({ firstName: '', email: '', password: '', code: '', newPassword: '' });
    }
  };

  const getTitle = () => {
    switch (mode) {
      case 'register': return 'צרו חשבון חדש';
      case 'forgot': return 'שכחתי סיסמה';
      case 'code': return 'הזינו את הקוד';
      case 'newpass': return 'סיסמה חדשה';
      default: return 'התחברו לניהול החתונה שלכם';
    }
  };

  const getButtonText = () => {
    if (loading) return '...';
    switch (mode) {
      case 'register': return 'הרשמה';
      case 'forgot': return 'שליחת קוד';
      case 'code': return 'המשך';
      case 'newpass': return 'איפוס סיסמה';
      default: return 'התחברות';
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-container">
        <div className="auth-header">
          <div className="auth-logo">💍</div>
          <h1>ניהול חתונה</h1>
          <p>{getTitle()}</p>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === 'register' && (
            <div className="auth-field">
              <label htmlFor="firstName">שם פרטי</label>
              <input
                id="firstName"
                type="text"
                name="firstName"
                value={form.firstName}
                onChange={handleChange}
                placeholder="הזינו שם פרטי"
                autoComplete="given-name"
              />
            </div>
          )}

          {(mode === 'login' || mode === 'register' || mode === 'forgot') && (
            <div className="auth-field">
              <label htmlFor="email">כתובת אימייל</label>
              <input
                id="email"
                type="email"
                name="email"
                value={form.email}
                onChange={handleChange}
                placeholder="example@email.com"
                required
                autoComplete="email"
                dir="ltr"
              />
            </div>
          )}

          {(mode === 'login' || mode === 'register') && (
            <div className="auth-field">
              <label htmlFor="password">סיסמה</label>
              <input
                id="password"
                type="password"
                name="password"
                value={form.password}
                onChange={handleChange}
                placeholder={mode === 'login' ? 'הזינו סיסמה' : 'לפחות 6 תווים'}
                required
                minLength={6}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
            </div>
          )}

          {mode === 'code' && (
            <div className="auth-field">
              <label>קוד אימות</label>
              <div className="code-boxes" dir="ltr">
                {[0, 1, 2, 3, 4, 5].map(i => (
                  <input
                    key={i}
                    ref={el => codeRefs.current[i] = el}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    className="code-box"
                    value={form.code[i] || ''}
                    autoFocus={i === 0}
                    onKeyDown={(e) => {
                      if (e.key === 'Backspace' && !form.code[i] && i > 0) {
                        codeRefs.current[i - 1]?.focus();
                      }
                    }}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '');
                      if (!val && !e.target.value) return;
                      const digits = form.code.split('');
                      digits[i] = val;
                      const newCode = digits.join('').slice(0, 6);
                      setForm({ ...form, code: newCode });
                      setError('');
                      setSuccess('');
                      if (val && i < 5) codeRefs.current[i + 1]?.focus();
                    }}
                    onPaste={(e) => {
                      e.preventDefault();
                      const paste = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
                      setForm({ ...form, code: paste });
                      const focusIdx = Math.min(paste.length, 5);
                      codeRefs.current[focusIdx]?.focus();
                    }}
                  />
                ))}
              </div>
            </div>
          )}

          {mode === 'newpass' && (
            <div className="auth-field">
              <label htmlFor="newPassword">סיסמה חדשה</label>
              <input
                id="newPassword"
                type="password"
                name="newPassword"
                value={form.newPassword}
                onChange={handleChange}
                placeholder="לפחות 6 תווים"
                required
                minLength={6}
                autoComplete="new-password"
              />
            </div>
          )}

          {error && <div className="auth-error">{error}</div>}
          {success && <div className="auth-success">{success}</div>}

          <button type="submit" className="auth-btn" disabled={loading}>
            {getButtonText()}
          </button>
        </form>

        <div className="auth-switch">
          {mode === 'login' && (
            <>
              <button type="button" className="forgot-link" onClick={() => switchMode('forgot')}>
                שכחתי סיסמה
              </button>
              <span className="auth-separator">|</span>
              אין לכם חשבון?
              <button type="button" onClick={() => switchMode('register')}>
                הרשמו כאן
              </button>
            </>
          )}
          {mode === 'register' && (
            <>
              כבר יש לכם חשבון?
              <button type="button" onClick={() => switchMode('login')}>
                התחברו כאן
              </button>
            </>
          )}
          {(mode === 'forgot' || mode === 'code' || mode === 'newpass') && (
            <button type="button" onClick={() => switchMode('login')}>
              חזרה להתחברות
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default AuthPage;
