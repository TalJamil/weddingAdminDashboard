import { useEffect, useState, useRef } from 'react';
import axios from 'axios';
import { HiOutlineArrowPath, HiOutlineXCircle, HiOutlineCheckCircle, HiOutlineExclamationTriangle, HiOutlineClock, HiOutlineTrash } from 'react-icons/hi2';
import { useDialog } from '../components/DialogProvider';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';
const WA_API = `${API_URL}/whatsapp`;

const formatTime = (ts) => {
  if (!ts) return '-';
  const d = new Date(ts);
  return d.toLocaleString('he-IL', { hour: '2-digit', minute: '2-digit', second: '2-digit', day: '2-digit', month: '2-digit' });
};

const formatDuration = (ms) => {
  if (!ms || ms < 0) return '-';
  const sec = Math.floor(ms / 1000);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m === 0) return `${s} שניות`;
  return `${m} דקות, ${s} שניות`;
};

const statusBadge = (status) => {
  const map = {
    running: { bg: '#dbeafe', color: '#1d4ed8', text: 'פעיל', icon: <HiOutlineArrowPath className="spin" /> },
    completed: { bg: '#dcfce7', color: '#15803d', text: 'הושלם', icon: <HiOutlineCheckCircle /> },
    cancelled: { bg: '#fef3c7', color: '#b45309', text: 'בוטל', icon: <HiOutlineXCircle /> },
    failed: { bg: '#fee2e2', color: '#991b1b', text: 'נכשל', icon: <HiOutlineExclamationTriangle /> },
  };
  const s = map[status] || { bg: '#e5e7eb', color: '#374151', text: status };
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 6,
      padding: '4px 10px',
      borderRadius: 999,
      fontSize: 12,
      fontWeight: 600,
      background: s.bg,
      color: s.color,
    }}>
      {s.icon} {s.text}
    </span>
  );
};

function WhatsAppJobs() {
  const [jobs, setJobs] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [clearing, setClearing] = useState(false);
  const pollRef = useRef(null);
  const { confirm, alert: alertDialog, toast } = useDialog();

  const fetchJobs = async () => {
    try {
      const { data } = await axios.get(`${WA_API}/jobs`);
      setJobs(data.jobs || []);
      // אוטו-בחירה של הג'וב הפעיל הראשון בכניסה
      if (!selectedId && data.jobs?.length) {
        const running = data.jobs.find((j) => j.status === 'running');
        setSelectedId((running || data.jobs[0]).id);
      }
    } catch (err) {
      console.error('[WhatsAppJobs] fetch error', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchSelected = async (id) => {
    if (!id) return;
    try {
      const { data } = await axios.get(`${WA_API}/jobs/${id}`);
      setSelected(data);
    } catch (err) {
      console.error('[WhatsAppJobs] fetch detail error', err);
    }
  };

  useEffect(() => {
    fetchJobs();
    pollRef.current = setInterval(fetchJobs, 2500);
    return () => clearInterval(pollRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedId) { setSelected(null); return; }
    fetchSelected(selectedId);
    const id = setInterval(() => fetchSelected(selectedId), 2000);
    return () => clearInterval(id);
  }, [selectedId]);

  const handleCancel = async (jobId) => {
    const ok = await confirm({
      title: 'ביטול שליחה',
      message: 'לבטל את שליחת ה-WhatsApp הפעילה?\nמוזמנים שכבר נשלחו לא יבוטלו.',
      confirmText: 'כן, בטל',
      cancelText: 'המשך שליחה',
      danger: true,
    });
    if (!ok) return;
    setCancelling(true);
    try {
      await axios.post(`${WA_API}/jobs/${jobId}/cancel`);
      await fetchJobs();
      await fetchSelected(jobId);
      toast({ message: 'השליחה בוטלה בהצלחה', type: 'success' });
    } catch (err) {
      alertDialog({ title: 'שגיאה', message: err.response?.data?.error || 'לא ניתן לבטל', type: 'error' });
    }
    setCancelling(false);
  };

  const handleClearLogs = async () => {
    const ok = await confirm({
      title: 'ניקוי היסטוריית שליחות',
      message: 'למחוק את כל לוגי השליחות שהסתיימו? שליחות פעילות יישמרו.\nפעולה זו אינה הפיכה.',
      confirmText: 'מחק הכל',
      cancelText: 'ביטול',
      danger: true,
    });
    if (!ok) return;
    setClearing(true);
    try {
      const { data } = await axios.delete(`${WA_API}/jobs`);
      setSelectedId(null);
      setSelected(null);
      await fetchJobs();
      toast({ message: `נמחקו ${data.removed} לוגים`, type: 'success' });
    } catch (err) {
      alertDialog({ title: 'שגיאה', message: err.response?.data?.error || 'לא ניתן למחוק לוגים', type: 'error' });
    }
    setClearing(false);
  };

  const renderProgress = (j) => {
    if (!j) return null;
    const total = j.total || 0;
    const processed = (j.sent || 0) + (j.failed || 0) + (j.invalid || 0) + (j.skipped || 0);
    const pct = total > 0 ? Math.min(100, Math.round((processed / total) * 100)) : 0;
    return (
      <div style={{ marginTop: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6, color: '#374151' }}>
          <span>התקדמות: <strong>{processed}</strong> / {total}</span>
          <span>{pct}%</span>
        </div>
        <div style={{ height: 14, background: '#e5e7eb', borderRadius: 8, overflow: 'hidden' }}>
          <div style={{
            height: '100%',
            width: `${pct}%`,
            background: j.status === 'running' ? 'linear-gradient(90deg, #16a34a, #22c55e)' : '#9ca3af',
            transition: 'width 1s linear',
          }} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginTop: 12 }}>
          <div style={{ background: '#f0fdf4', padding: 10, borderRadius: 8, textAlign: 'center' }}>
            <div style={{ fontSize: 11, color: '#15803d' }}>נשלחו</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: '#15803d' }}>{j.sent || 0}</div>
          </div>
          <div style={{ background: '#fee2e2', padding: 10, borderRadius: 8, textAlign: 'center' }}>
            <div style={{ fontSize: 11, color: '#991b1b' }}>נכשלו</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: '#991b1b' }}>{j.failed || 0}</div>
          </div>
          <div style={{ background: '#fef3c7', padding: 10, borderRadius: 8, textAlign: 'center' }}>
            <div style={{ fontSize: 11, color: '#b45309' }}>לא רשומים</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: '#b45309' }}>{j.invalid || 0}</div>
          </div>
          <div style={{ background: '#e5e7eb', padding: 10, borderRadius: 8, textAlign: 'center' }}>
            <div style={{ fontSize: 11, color: '#374151' }}>דולגו</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: '#374151' }}>{j.skipped || 0}</div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div>
      <style>{`
        .spin { animation: spin 1.4s linear infinite; }
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
      <div className="page-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0 }}>WhatsApp ברקע</h1>
          <p style={{ margin: '4px 0 0', color: '#6b7280' }}>מעקב אחר שליחות מרובות פעילות והיסטוריית שליחות. הדף מתעדכן אוטומטית.</p>
        </div>
        {jobs.length > 0 && (
          <button
            onClick={handleClearLogs}
            disabled={clearing}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              padding: '9px 16px', borderRadius: 8,
              background: '#fff', border: '1px solid #fca5a5', color: '#b91c1c',
              fontSize: 14, fontWeight: 600,
              cursor: clearing ? 'not-allowed' : 'pointer',
              opacity: clearing ? 0.6 : 1,
            }}
          >
            <HiOutlineTrash /> {clearing ? 'מוחק...' : 'נקה לוגים'}
          </button>
        )}
      </div>

      {loading && jobs.length === 0 && (
        <div style={{ padding: 40, textAlign: 'center', color: '#6b7280' }}>טוען...</div>
      )}

      {!loading && jobs.length === 0 && (
        <div style={{ padding: 40, textAlign: 'center', color: '#6b7280', background: '#fff', borderRadius: 12, border: '1px solid #e5e7eb' }}>
          <HiOutlineClock style={{ fontSize: 48, marginBottom: 12 }} />
          <div>אין שליחות פעילות או היסטוריה</div>
          <div style={{ fontSize: 13, marginTop: 8 }}>שליחות חדשות יופיעו כאן ויעדכנו לחיים</div>
        </div>
      )}

      {jobs.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 16 }}>
          {/* רשימת ג'ובים */}
          <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #e5e7eb', overflow: 'hidden' }}>
            <div style={{ padding: 12, borderBottom: '1px solid #e5e7eb', fontWeight: 600, background: '#f9fafb' }}>
              שליחות ({jobs.length})
            </div>
            <div style={{ maxHeight: 600, overflowY: 'auto' }}>
              {jobs.map((j) => {
                const isSelected = selectedId === j.id;
                const processed = (j.sent || 0) + (j.failed || 0) + (j.invalid || 0) + (j.skipped || 0);
                const pct = j.total > 0 ? Math.round((processed / j.total) * 100) : 0;
                return (
                  <button
                    key={j.id}
                    onClick={() => setSelectedId(j.id)}
                    style={{
                      width: '100%',
                      textAlign: 'right',
                      padding: 12,
                      border: 'none',
                      borderBottom: '1px solid #f3f4f6',
                      background: isSelected ? '#f0fdf4' : '#fff',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <span style={{ fontWeight: 600, fontSize: 14 }}>יעד: {j.target}</span>
                      {statusBadge(j.status)}
                    </div>
                    <div style={{ fontSize: 12, color: '#6b7280' }}>
                      {formatTime(j.startedAt)} • {processed}/{j.total} ({pct}%)
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* פרטי הג'וב הנבחר */}
          <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #e5e7eb', padding: 20 }}>
            {!selected ? (
              <div style={{ color: '#6b7280', textAlign: 'center', padding: 40 }}>בחר/י שליחה מהרשימה</div>
            ) : (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                  <div>
                    <h3 style={{ margin: 0, marginBottom: 4 }}>שליחה ל-{selected.target}</h3>
                    <div style={{ fontSize: 12, color: '#6b7280' }}>
                      התחיל: {formatTime(selected.startedAt)}
                      {selected.finishedAt && ` • הסתיים: ${formatTime(selected.finishedAt)}`}
                      {selected.finishedAt && ` • משך: ${formatDuration(selected.finishedAt - selected.startedAt)}`}
                    </div>
                    <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>הופעל ע"י: {selected.user || 'מנהל'}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    {statusBadge(selected.status)}
                    {selected.status === 'running' && (
                      <button
                        onClick={() => handleCancel(selected.id)}
                        disabled={cancelling}
                        style={{
                          padding: '6px 12px',
                          background: '#dc2626',
                          color: '#fff',
                          border: 'none',
                          borderRadius: 6,
                          cursor: cancelling ? 'not-allowed' : 'pointer',
                          fontSize: 13,
                        }}
                      >
                        {cancelling ? 'מבטל...' : 'בטל שליחה'}
                      </button>
                    )}
                  </div>
                </div>

                {selected.status === 'running' && selected.currentName && (
                  <div style={{
                    background: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    padding: '8px 12px',
                    borderRadius: 8,
                    fontSize: 13,
                    color: '#1e40af',
                    marginTop: 8,
                  }}>
                    שולח כעת ל: <strong>{selected.currentName}</strong>
                  </div>
                )}

                {selected.error && (
                  <div style={{
                    background: '#fee2e2',
                    border: '1px solid #fca5a5',
                    color: '#991b1b',
                    padding: 10,
                    borderRadius: 8,
                    fontSize: 13,
                    marginTop: 8,
                  }}>
                    שגיאה: {selected.error}
                  </div>
                )}

                {renderProgress(selected)}

                {/* רשימת תוצאות */}
                {selected.results && selected.results.length > 0 && (
                  <div style={{ marginTop: 20 }}>
                    <h4 style={{ margin: 0, marginBottom: 8 }}>פירוט תוצאות ({selected.results.length})</h4>
                    <div style={{ maxHeight: 300, overflowY: 'auto', border: '1px solid #e5e7eb', borderRadius: 8 }}>
                      {selected.results.map((r, i) => {
                        const colorMap = {
                          sent: { bg: '#f0fdf4', color: '#15803d' },
                          failed: { bg: '#fee2e2', color: '#991b1b' },
                          invalid_number: { bg: '#fef3c7', color: '#b45309' },
                          skipped: { bg: '#f3f4f6', color: '#374151' },
                        };
                        const c = colorMap[r.status] || colorMap.skipped;
                        return (
                          <div key={i} style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '8px 12px',
                            borderBottom: '1px solid #f3f4f6',
                            fontSize: 13,
                            background: c.bg,
                          }}>
                            <div>
                              <strong>{r.name || r.phone}</strong>
                              {r.error && <span style={{ color: c.color, fontSize: 11, marginInlineStart: 8 }}>({r.error})</span>}
                            </div>
                            <span style={{ color: c.color, fontWeight: 600 }}>{r.status}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default WhatsAppJobs;
