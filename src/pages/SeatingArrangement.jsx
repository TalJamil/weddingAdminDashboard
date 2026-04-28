import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import * as XLSX from 'xlsx';
import { HiOutlinePlus, HiOutlineTrash, HiOutlineMagnifyingGlass, HiOutlinePencilSquare, HiOutlineXMark, HiOutlineArrowDownTray } from 'react-icons/hi2';
import '../style/seating.css';
import { useDialog } from '../components/DialogProvider';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';
const API = `${API_URL}/guests`;
const TABLES_API = `${API_URL}/tables`;

const categoryColors = {
  'משפחה': { bg: '#fce7f3', color: '#9d174d', border: '#f9a8d4' },
  'חברים': { bg: '#dbeafe', color: '#1e40af', border: '#93c5fd' },
  'צבא': { bg: '#dcfce7', color: '#166534', border: '#86efac' },
  'עבודה': { bg: '#fef3c7', color: '#92400e', border: '#fcd34d' },
  'אחר': { bg: '#ede9fe', color: '#5b21b6', border: '#c4b5fd' },
};

function CategoryTag({ guest, size = 'sm' }) {
  if (!guest?.category) return null;
  const label = guest.category === 'אחר' && guest.categoryDescription ? guest.categoryDescription : guest.category;
  const c = categoryColors[guest.category] || { bg: '#f3f4f6', color: '#374151', border: '#d1d5db' };
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      padding: size === 'xs' ? '1px 6px' : '2px 8px',
      borderRadius: 999,
      fontSize: size === 'xs' ? 10 : 11,
      fontWeight: 600,
      background: c.bg,
      color: c.color,
      border: `1px solid ${c.border}`,
      whiteSpace: 'nowrap',
    }}>{label}</span>
  );
}

function SeatingArrangement() {
  const { confirm, alert: alertDialog } = useDialog();
  const [guests, setGuests] = useState([]);
  const [tables, setTables] = useState([]);
  const [search, setSearch] = useState('');
  const [editingTable, setEditingTable] = useState(null);
  const [editName, setEditName] = useState('');
  const draggedGuest = useRef(null);
  const dragLock = useRef(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    let guestsData = [];
    let tablesData = [];
    try {
      const { data } = await axios.get(API);
      guestsData = data;
      setGuests(data);
    } catch (err) {
      console.error('שגיאה בטעינת מוזמנים', err);
    }
    try {
      const { data } = await axios.get(TABLES_API);
      tablesData = data;
    } catch (err) {
      console.error('שגיאה בטעינת שולחנות', err);
    }
    // בניית מבנה שולחנות עם אורחים
    const dbTables = tablesData.map(t => ({
      number: t.number,
      name: t.name || '',
      guestIds: guestsData.filter(g => g.tableNumber === t.number).map(g => g._id),
    }));
    setTables(dbTables);
  };

  // רק מוזמנים שאישרו הגעה
  const confirmedGuests = guests.filter(g => g.status === 'מאושר');
  // מוזמנים שלא שובצו לשולחן
  const unseatedGuests = confirmedGuests.filter(g => !g.tableNumber);
  const filteredUnseated = unseatedGuests.filter(g =>
    g.fullName.toLowerCase().includes(search.toLowerCase())
  );

  const addTable = async () => {
    try {
      const maxNum = tables.length > 0 ? Math.max(...tables.map(t => t.number)) : 0;
      const newNum = maxNum + 1;
      await axios.post(TABLES_API, { number: newNum });
      setTables(prev => [...prev, { number: newNum, name: '', guestIds: [] }]);
    } catch (err) {
      console.error('שגיאה ביצירת שולחן', err);
    }
  };

  const removeTable = async (tableNumber) => {
    const table = tables.find(t => t.number === tableNumber);
    const occupied = table?.guestIds?.length || 0;
    const message = occupied > 0
      ? `למחוק את שולחן ${tableNumber}?\n${occupied} מוזמנים יוסרו מהשיבוץ.`
      : `למחוק את שולחן ${tableNumber}?`;
    const ok = await confirm({
      title: 'מחיקת שולחן',
      message,
      confirmText: 'מחק',
      cancelText: 'ביטול',
      danger: true,
    });
    if (!ok) return;
    try {
      await axios.delete(`${TABLES_API}/${tableNumber}`);
      setGuests(prev => prev.map(g =>
        g.tableNumber === tableNumber ? { ...g, tableNumber: null } : g
      ));
      setTables(prev => prev.filter(t => t.number !== tableNumber));
    } catch (err) {
      alertDialog({ title: 'שגיאה', message: err.response?.data?.error || 'שגיאה במחיקת שולחן', type: 'error' });
    }
  };

  const handleDragStart = (guestId) => {
    draggedGuest.current = guestId;
  };

  const handleDropOnTable = async (tableNumber) => {
    const guestId = draggedGuest.current;
    if (!guestId) return;
    draggedGuest.current = null;

    // נעילה — מונעת race condition בגרירות מקבילות
    if (dragLock.current) {
      alert('שיבוץ קודם עדיין בתהליך — המתן שניה');
      return;
    }

    // בדיקה שהמוזמן לא כבר בשולחן הזה
    const table = tables.find(t => t.number === tableNumber);
    if (table && table.guestIds.includes(guestId)) return;

    dragLock.current = true;
    try {
      await axios.put(`${API}/${guestId}`, { tableNumber });
      setGuests(prev => prev.map(g => g._id === guestId ? { ...g, tableNumber } : g));
      setTables(prev => prev.map(t => ({
        ...t,
        guestIds: t.number === tableNumber
          ? [...t.guestIds.filter(id => id !== guestId), guestId]
          : t.guestIds.filter(id => id !== guestId),
      })));
    } catch (err) {
      alert(err.response?.data?.error || 'שגיאה בעדכון שולחן — הגרירה בוטלה');
    } finally {
      dragLock.current = false;
    }
  };

  const removeGuestFromTable = async (guestId, tableNumber) => {
    if (dragLock.current) return;
    dragLock.current = true;
    try {
      await axios.put(`${API}/${guestId}`, { tableNumber: null });
      setGuests(prev => prev.map(g => g._id === guestId ? { ...g, tableNumber: null } : g));
      setTables(prev => prev.map(t =>
        t.number === tableNumber
          ? { ...t, guestIds: t.guestIds.filter(id => id !== guestId) }
          : t
      ));
    } catch (err) {
      alert(err.response?.data?.error || 'שגיאה בהסרת המוזמן מהשולחן');
    } finally {
      dragLock.current = false;
    }
  };

  const getGuestById = (id) => guests.find(g => g._id === id);

  const updateTableName = async (tableNumber, newName) => {
    try {
      await axios.put(`${TABLES_API}/${tableNumber}`, { name: newName });
      setTables(prev => prev.map(t =>
        t.number === tableNumber ? { ...t, name: newName } : t
      ));
    } catch (err) {
      console.error('שגיאה בעדכון שם שולחן', err);
    }
  };

  const openEditNameModal = (table) => {
    setEditingTable(table.number);
    setEditName(table.name || '');
  };

  const handleSaveTableName = async () => {
    await updateTableName(editingTable, editName);
    setEditingTable(null);
    setEditName('');
  };

  const totalSeated = confirmedGuests.filter(g => g.tableNumber).length;

  const exportToExcel = () => {
    const rows = [];
    tables.forEach(table => {
      const tableName = table.name ? `שולחן ${table.number} (${table.name})` : `שולחן ${table.number}`;
      if (table.guestIds.length === 0) {
        rows.push({ 'שולחן': tableName, 'שם מלא': '', 'טלפון': '', 'צד': '', 'מספר אורחים': '' });
      } else {
        table.guestIds.forEach(id => {
          const g = getGuestById(id);
          if (!g) return;
          rows.push({
            'שולחן': tableName,
            'שם מלא': g.fullName,
            'טלפון': g.phone || '',
            'צד': g.side || '',
            'מספר אורחים': g.numberOfGuests || 1,
          });
        });
      }
    });
    // לא משובצים
    unseatedGuests.forEach(g => {
      rows.push({
        'שולחן': 'לא שובץ',
        'שם מלא': g.fullName,
        'טלפון': g.phone || '',
        'צד': g.side || '',
        'מספר אורחים': g.numberOfGuests || 1,
      });
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{ wch: 25 }, { wch: 20 }, { wch: 15 }, { wch: 10 }, { wch: 14 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'סידור שולחנות');
    XLSX.writeFile(wb, 'סידור_שולחנות.xlsx');
  };

  return (
    <div>
      <div className="page-header">
        <h1>סידור שולחנות</h1>
        <p>גררו מוזמנים לשולחנות — {totalSeated} שובצו מתוך {confirmedGuests.length} מאושרים</p>
      </div>

      <div className="seating-layout">
        {/* רשימת מוזמנים לא משובצים */}
        <div className="seating-sidebar card">
          <h3>מוזמנים לשיבוץ ({unseatedGuests.length})</h3>
          <div className="seating-search">
            <HiOutlineMagnifyingGlass className="search-icon" />
            <input
              type="text"
              placeholder="חיפוש לפי שם..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="unseated-list">
            {filteredUnseated.length > 0 ? filteredUnseated.map(guest => (
              <div
                key={guest._id}
                className="guest-chip"
                draggable
                onDragStart={() => handleDragStart(guest._id)}
              >
                <span className="chip-name">{guest.fullName}</span>
                <CategoryTag guest={guest} />
                <span className="chip-side">{guest.side}</span>
              </div>
            )) : (
              <p className="empty-msg">
                {search ? 'לא נמצאו תוצאות' : 'כל המוזמנים שובצו!'}
              </p>
            )}
          </div>
        </div>

        {/* אזור השולחנות */}
        <div className="seating-tables">
          <div className="tables-header">
            <h3>שולחנות ({tables.length})</h3>
            <div className="tables-header-actions">
              <button className="btn btn-outline btn-sm" onClick={exportToExcel}>
                <HiOutlineArrowDownTray /> ייצוא לאקסל
              </button>
              <button className="btn btn-primary btn-sm" onClick={addTable}>
                <HiOutlinePlus /> הוסף שולחן
              </button>
            </div>
          </div>
          <div className="tables-grid">
            {tables.map(table => (
              <div
                key={table.number}
                className="table-card card"
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDropOnTable(table.number)}
              >
                <div className="table-card-header">
                  <h4>שולחן {table.number}</h4>
                  {table.name && <span className="table-name">({table.name})</span>}
                  <span className="table-count">{table.guestIds.length} אורחים</span>
                  <button
                    className="table-edit-btn"
                    onClick={() => openEditNameModal(table)}
                    title="ערוך תיאור"
                  >
                    <HiOutlinePencilSquare />
                  </button>
                  <button className="table-remove-btn" onClick={() => removeTable(table.number)} title="מחק שולחן">
                    <HiOutlineTrash />
                  </button>
                </div>
                <div className="table-guests">
                  {table.guestIds.map(guestId => {
                    const g = getGuestById(guestId);
                    if (!g) return null;
                    return (
                      <div key={guestId} className="table-guest-item">
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          {g.fullName}
                          <CategoryTag guest={g} size="xs" />
                        </span>
                        <button
                          className="remove-guest-btn"
                          onClick={() => removeGuestFromTable(guestId, table.number)}
                          title="הסר מהשולחן"
                        >
                          ✕
                        </button>
                      </div>
                    );
                  })}
                  {table.guestIds.length === 0 && (
                    <p className="empty-table-msg">גררו מוזמנים לכאן</p>
                  )}
                </div>
              </div>
            ))}
            {tables.length === 0 && (
              <div className="no-tables">
                <p>אין שולחנות עדיין</p>
                <button className="btn btn-primary" onClick={addTable}>
                  <HiOutlinePlus /> צור שולחן ראשון
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {editingTable !== null && (
        <div className="modal-overlay" onClick={() => setEditingTable(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 400 }}>
            <div className="modal-header">
              <h3>תיאור שולחן {editingTable}</h3>
              <button className="modal-close" onClick={() => setEditingTable(null)}>
                <HiOutlineXMark />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>תיאור</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="למשל: משפחה, חברים, עבודה..."
                  autoFocus
                  onKeyDown={(e) => e.key === 'Enter' && handleSaveTableName()}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-primary" onClick={handleSaveTableName}>
                שמירה
              </button>
              <button className="btn btn-outline" onClick={() => setEditingTable(null)}>
                ביטול
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default SeatingArrangement;
