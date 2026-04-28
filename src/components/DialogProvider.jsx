import { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';
import { HiOutlineExclamationTriangle, HiOutlineCheckCircle, HiOutlineXCircle, HiOutlineInformationCircle, HiOutlineXMark } from 'react-icons/hi2';

// ===== Context =====
const DialogContext = createContext(null);

export function useDialog() {
  const ctx = useContext(DialogContext);
  if (!ctx) throw new Error('useDialog must be used within DialogProvider');
  return ctx;
}

// תאימות-לאחור: confirm/alert/prompt בסגנון הדפדפן אך עם UI מעוצב
export function useConfirm() {
  const { confirm } = useDialog();
  return confirm;
}

let toastIdCounter = 1;

export function DialogProvider({ children }) {
  const [confirmState, setConfirmState] = useState(null);
  const [alertState, setAlertState] = useState(null);
  const [toasts, setToasts] = useState([]);
  const resolverRef = useRef(null);
  const [requireText, setRequireText] = useState('');

  // Confirm: returns Promise<boolean>
  const confirm = useCallback((opts = {}) => {
    const options = typeof opts === 'string' ? { message: opts } : opts;
    return new Promise((resolve) => {
      setRequireText('');
      setConfirmState({
        title: options.title || 'אישור פעולה',
        message: options.message || '',
        confirmText: options.confirmText || 'אישור',
        cancelText: options.cancelText || 'ביטול',
        danger: options.danger || false,
        requireText: options.requireText || null, // מחרוזת שהמשתמש חייב להקליד כדי לאשר
        icon: options.icon,
      });
      resolverRef.current = resolve;
    });
  }, []);

  const closeConfirm = (result) => {
    setConfirmState(null);
    setRequireText('');
    if (resolverRef.current) {
      resolverRef.current(result);
      resolverRef.current = null;
    }
  };

  // Alert: returns Promise<void>
  const alertDialog = useCallback((opts = {}) => {
    const options = typeof opts === 'string' ? { message: opts } : opts;
    return new Promise((resolve) => {
      setAlertState({
        title: options.title || 'הודעה',
        message: options.message || '',
        confirmText: options.confirmText || 'הבנתי',
        type: options.type || 'info', // info | success | error | warning
      });
      resolverRef.current = resolve;
    });
  }, []);

  const closeAlert = () => {
    setAlertState(null);
    if (resolverRef.current) {
      resolverRef.current();
      resolverRef.current = null;
    }
  };

  // Toast
  const toast = useCallback((opts = {}) => {
    const options = typeof opts === 'string' ? { message: opts } : opts;
    const id = toastIdCounter++;
    const t = {
      id,
      message: options.message || '',
      type: options.type || 'info',
      duration: options.duration ?? 3500,
    };
    setToasts((prev) => [...prev, t]);
    if (t.duration > 0) {
      setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), t.duration);
    }
    return id;
  }, []);

  const dismissToast = (id) => setToasts((prev) => prev.filter((t) => t.id !== id));

  const value = { confirm, alert: alertDialog, toast };

  // Esc key closes confirm/alert
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (confirmState) closeConfirm(false);
        else if (alertState) closeAlert();
      } else if (e.key === 'Enter') {
        if (alertState) closeAlert();
        else if (confirmState && !confirmState.requireText) closeConfirm(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirmState, alertState]);

  const typeColors = {
    info: { color: '#1d4ed8', bg: '#dbeafe', icon: HiOutlineInformationCircle },
    success: { color: '#15803d', bg: '#dcfce7', icon: HiOutlineCheckCircle },
    error: { color: '#991b1b', bg: '#fee2e2', icon: HiOutlineXCircle },
    warning: { color: '#b45309', bg: '#fef3c7', icon: HiOutlineExclamationTriangle },
  };

  return (
    <DialogContext.Provider value={value}>
      {children}

      {/* Confirm modal */}
      {confirmState && (
        <div style={overlayStyle} onClick={() => closeConfirm(false)}>
          <div style={modalStyle} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, marginBottom: 12 }}>
              <div style={{
                background: confirmState.danger ? '#fee2e2' : '#fef3c7',
                color: confirmState.danger ? '#991b1b' : '#b45309',
                width: 48, height: 48, borderRadius: 12,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 26, flexShrink: 0,
              }}>
                <HiOutlineExclamationTriangle />
              </div>
              <div style={{ flex: 1 }}>
                <h3 style={{ margin: 0, marginBottom: 6, fontSize: 18, color: '#111827' }}>
                  {confirmState.title}
                </h3>
                <div style={{ fontSize: 14, color: '#4b5563', whiteSpace: 'pre-line', lineHeight: 1.6 }}>
                  {confirmState.message}
                </div>
              </div>
            </div>

            {confirmState.requireText && (
              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 13, color: '#6b7280', marginBottom: 6 }}>
                  לאישור הקלד/י: <strong style={{ color: '#dc2626' }}>{confirmState.requireText}</strong>
                </div>
                <input
                  type="text"
                  autoFocus
                  value={requireText}
                  onChange={(e) => setRequireText(e.target.value)}
                  style={{
                    width: '100%', padding: '8px 12px', borderRadius: 8,
                    border: '1px solid #d1d5db', fontSize: 14,
                  }}
                  placeholder={confirmState.requireText}
                />
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 8 }}>
              <button
                onClick={() => closeConfirm(false)}
                style={{
                  padding: '9px 18px', borderRadius: 8, border: '1px solid #d1d5db',
                  background: '#fff', color: '#374151', fontSize: 14, fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                {confirmState.cancelText}
              </button>
              <button
                onClick={() => closeConfirm(true)}
                disabled={confirmState.requireText && requireText.trim() !== confirmState.requireText.trim()}
                style={{
                  padding: '9px 18px', borderRadius: 8, border: 'none',
                  background: confirmState.danger ? '#dc2626' : '#16a34a', color: '#fff',
                  fontSize: 14, fontWeight: 600,
                  cursor: confirmState.requireText && requireText.trim() !== confirmState.requireText.trim() ? 'not-allowed' : 'pointer',
                  opacity: confirmState.requireText && requireText.trim() !== confirmState.requireText.trim() ? 0.5 : 1,
                }}
              >
                {confirmState.confirmText}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Alert modal */}
      {alertState && (() => {
        const tc = typeColors[alertState.type] || typeColors.info;
        const Icon = tc.icon;
        return (
          <div style={overlayStyle} onClick={closeAlert}>
            <div style={modalStyle} onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, marginBottom: 16 }}>
                <div style={{
                  background: tc.bg, color: tc.color,
                  width: 48, height: 48, borderRadius: 12,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 26, flexShrink: 0,
                }}>
                  <Icon />
                </div>
                <div style={{ flex: 1 }}>
                  <h3 style={{ margin: 0, marginBottom: 6, fontSize: 18, color: '#111827' }}>
                    {alertState.title}
                  </h3>
                  <div style={{ fontSize: 14, color: '#4b5563', whiteSpace: 'pre-line', lineHeight: 1.6 }}>
                    {alertState.message}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  onClick={closeAlert}
                  autoFocus
                  style={{
                    padding: '9px 22px', borderRadius: 8, border: 'none',
                    background: tc.color, color: '#fff', fontSize: 14, fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {alertState.confirmText}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Toasts */}
      <div style={{
        position: 'fixed', top: 20, left: '50%', transform: 'translateX(-50%)',
        zIndex: 10000, display: 'flex', flexDirection: 'column', gap: 8,
        pointerEvents: 'none',
      }}>
        {toasts.map((t) => {
          const tc = typeColors[t.type] || typeColors.info;
          const Icon = tc.icon;
          return (
            <div
              key={t.id}
              style={{
                background: '#fff', borderRight: `4px solid ${tc.color}`,
                padding: '12px 16px', borderRadius: 8,
                boxShadow: '0 10px 25px rgba(0,0,0,0.12)',
                display: 'flex', alignItems: 'center', gap: 10,
                minWidth: 280, maxWidth: 460, fontSize: 14,
                pointerEvents: 'auto',
                animation: 'toastIn 0.3s ease-out',
              }}
            >
              <Icon style={{ color: tc.color, fontSize: 22, flexShrink: 0 }} />
              <span style={{ flex: 1, color: '#1f2937' }}>{t.message}</span>
              <button
                onClick={() => dismissToast(t.id)}
                style={{
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: '#9ca3af', display: 'flex', padding: 4,
                }}
                aria-label="סגור"
              >
                <HiOutlineXMark />
              </button>
            </div>
          );
        })}
      </div>

      <style>{`
        @keyframes toastIn {
          from { opacity: 0; transform: translateY(-12px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes dialogIn {
          from { opacity: 0; transform: scale(0.95); }
          to { opacity: 1; transform: scale(1); }
        }
      `}</style>
    </DialogContext.Provider>
  );
}

const overlayStyle = {
  position: 'fixed', inset: 0,
  background: 'rgba(15, 23, 42, 0.55)',
  backdropFilter: 'blur(2px)',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  zIndex: 9999,
  padding: 20,
};

const modalStyle = {
  background: '#fff', borderRadius: 14,
  padding: 22, maxWidth: 460, width: '100%',
  boxShadow: '0 25px 50px rgba(0, 0, 0, 0.25)',
  animation: 'dialogIn 0.2s ease-out',
  direction: 'rtl',
};
