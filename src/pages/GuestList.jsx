import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import * as XLSX from 'xlsx';
import { HiOutlineMagnifyingGlass, HiOutlinePencilSquare, HiOutlineTrash, HiOutlinePlus, HiOutlineXMark, HiOutlineArrowUpTray, HiOutlineArrowDownTray, HiOutlineChatBubbleLeftRight, HiOutlinePaperAirplane, HiOutlineSignal, HiOutlineQrCode, HiOutlineUserGroup } from 'react-icons/hi2';
import '../style/guestlist.css';
import { useDialog } from '../components/DialogProvider';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';
const API = `${API_URL}/guests`;
const WA_API = `${API_URL}/whatsapp`;

const statusMap = {
  'מאושר': 'badge-success',
  'ממתין': 'badge-warning',
  'לא מגיע': 'badge-danger',
};

const filters = ['הכל', 'מאושר', 'ממתין', 'לא מגיע'];

const CATEGORY_OPTIONS = ['משפחה', 'חברים', 'צבא', 'עבודה', 'אחר'];

const pad2 = (n) => String(n ?? 0).padStart(2, '0');

// תצוגת טלפון בפורמט מקומי לפי שפה — לקריאה נוחה למשתמש
// (במסד נשמר בפורמט בינלאומי בשביל WhatsApp)
// תצוגת המספר נקבעת לפי הספרות עצמן — לא לפי שפת המוזמן
const formatPhoneForDisplay = (phone, _language) => {
  if (!phone) return '';
  const digits = phone.toString().replace(/[^\d]/g, '');
  if (digits.startsWith('972')) {
    return '0' + digits.slice(3);
  }
  if (digits.startsWith('39')) {
    return digits.slice(2);
  }
  return digits;
};

// אפשרויות קידומת מדינה (ניתן להוסיף עוד בעתיד)
const PHONE_PREFIXES = [
  { code: '+972', label: '🇮🇱 +972', country: 'IL' },
  { code: '+39',  label: '🇮🇹 +39',  country: 'IT' },
  { code: '+44',  label: '🇬🇧 +44',  country: 'UK' },
  { code: '+1',   label: '🇺🇸 +1',   country: 'US' },
];

// זיהוי קידומת מתוך מספר שמור (כל הספרות, ללא +)
// ⚠️ לא נקבע לפי שפה! שפה היא רק לתוכן ההזמנה. הקידומת נקבעת *אך ורק* לפי הספרות שנשמרו.
const detectPrefix = (phone, _fallbackLang) => {
  const d = (phone || '').toString().replace(/[^\d]/g, '');
  if (d.startsWith('972')) return '+972';
  if (d.startsWith('39')) return '+39';
  if (d.startsWith('44')) return '+44';
  if (d.startsWith('1')) return '+1';
  // ברירת מחדל קבועה — ישראל (לא תלוי בשפה)
  return '+972';
};

// חיתוך הקידומת מתוך המספר השמור והחזרת החלק המקומי בלבד (ספרות בלבד)
const stripPrefix = (phone, prefix) => {
  const d = (phone || '').toString().replace(/[^\d]/g, '');
  const p = (prefix || '').replace('+', '');
  if (p && d.startsWith(p)) return d.slice(p.length);
  return d;
};

// הרכבת מספר לשליחה לשרת:
// • מוריד מקפים/רווחות מכל מקום
// • אם המשתמש הקליד מספר עם + (בינלאומי) — עוברים אותו כמו שהוא, ללא תלוי בקידומת הנבחרת
// • אם המספר כבר מתחיל בספרות קידומת המדינה — לא מוסיפים שוב
// • אם מתחיל ב-0 (ישראלי/איטלקי מקומי) — מסירים את ה-0 ומחברים עם קידומת המדינה
const buildPhoneForSubmit = (localValue, prefix) => {
  const raw = (localValue || '').toString().trim();

  // משתמש הקליד מספר עם + מובנה — עוברים כמו שהוא (מסיר מקפים)
  if (raw.startsWith('+')) {
    const d = raw.replace(/[^\d]/g, '');
    return d ? '+' + d : '';
  }

  // הסר כל תו שאינו ספרה (מקפ, רווח, סוגריים וכו')
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return '';

  const prefixDigits = (prefix || '+972').replace('+', '');

  // אם המשתמש כבר צירף את קידומת המדינה לפני (למשל digits=972548370092 עם prefix=+972) — לא מוסיפים שוב
  if (digits.startsWith(prefixDigits) && digits.length > prefixDigits.length + 4) {
    return '+' + digits;
  }

  // הסר אפס מוביל (מספר מקומי ישראלי: 05... או איטלקי: 0...)
  const local = digits.replace(/^0+/, '');
  if (!local) return '';

  return `${prefix || '+972'}${local}`;
};

const categoryColors = {
  'משפחה': { bg: '#fce7f3', color: '#be185d', border: '#f9a8d4' },
  'חברים': { bg: '#dbeafe', color: '#1d4ed8', border: '#93c5fd' },
  'צבא': { bg: '#dcfce7', color: '#15803d', border: '#86efac' },
  'עבודה': { bg: '#fef3c7', color: '#b45309', border: '#fcd34d' },
  'אחר': { bg: '#f3e8ff', color: '#7e22ce', border: '#d8b4fe' },
};

function GuestList() {
  const { confirm, alert: alertDialog, toast } = useDialog();
  const [guests, setGuests] = useState([]);
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('הכל');
  const [showModal, setShowModal] = useState(false);
  const [editingGuest, setEditingGuest] = useState(null);
  const [form, setForm] = useState({ fullName: '', phone: '', phonePrefix: '+972', numberOfGuests: 1, side: 'חתן', status: 'ממתין', language: 'he', category: '', categoryDescription: '' });
  const [formError, setFormError] = useState(null);
  const [formSaving, setFormSaving] = useState(false);
  const [activeCategoryFilter, setActiveCategoryFilter] = useState('הכל');
  const [activeSideFilter, setActiveSideFilter] = useState('הכל');
  const [uploadMsg, setUploadMsg] = useState(null);
  const fileInputRef = useRef(null);
  const [showWaModal, setShowWaModal] = useState(false);
  const [waTarget, setWaTarget] = useState(null); // null = send to all, guest object = send to one
  const [waMessage, setWaMessage] = useState('');
  const [waMessageEn, setWaMessageEn] = useState('');
  const [waMessageIt, setWaMessageIt] = useState('');
  const [waActiveLangTab, setWaActiveLangTab] = useState('he');
  const [waInvitationUrl, setWaInvitationUrl] = useState('');
  const [waSending, setWaSending] = useState(false);
  const [waResult, setWaResult] = useState(null);
  const [waConnected, setWaConnected] = useState(false);
  const [waAuthenticated, setWaAuthenticated] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [qrCode, setQrCode] = useState(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());

  // Bulk add state
  const emptyBulkRow = () => ({ fullName: '', phone: '', phonePrefix: '+972', numberOfGuests: 1, side: 'חתן', status: 'ממתין', language: 'he', category: '', categoryDescription: '' });
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkRows, setBulkRows] = useState([emptyBulkRow(), emptyBulkRow(), emptyBulkRow()]);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkResult, setBulkResult] = useState(null);
  const [bulkRowsToAdd, setBulkRowsToAdd] = useState(5);
  const [bulkOtherDesc, setBulkOtherDesc] = useState('');

  // Bulk edit state
  const [showBulkEditModal, setShowBulkEditModal] = useState(false);
  const [bulkEditFields, setBulkEditFields] = useState({
    side: { enabled: false, value: 'חתן' },
    status: { enabled: false, value: 'ממתין' },
    language: { enabled: false, value: 'he' },
    category: { enabled: false, value: '', description: '' },
  });
  const [bulkEditSaving, setBulkEditSaving] = useState(false);

  // Delete confirmation modal
  const [deleteModal, setDeleteModal] = useState(null); // { mode: 'selected' | 'all', typed: '' }

  useEffect(() => {
    fetchGuests();
    checkWaStatus();
    // Poll WhatsApp status every 10s
    const interval = setInterval(checkWaStatus, 3000);
    return () => clearInterval(interval);
  }, []);

  // Reset category filter if the selected option no longer exists
  useEffect(() => {
    if (activeCategoryFilter === 'הכל') return;
    const validOptions = new Set(['ללא תיאור']);
    guests.forEach(g => {
      if (!g.category) return;
      validOptions.add(g.category === 'אחר' && g.categoryDescription ? `אחר: ${g.categoryDescription}` : g.category);
    });
    if (!validOptions.has(activeCategoryFilter)) {
      setActiveCategoryFilter('הכל');
    }
  }, [guests, activeCategoryFilter]);

  // Poll WhatsApp status every 2s when QR modal is open
  useEffect(() => {
    if (!showQrModal) return;
    const interval = setInterval(async () => {
      try {
        const { data } = await axios.get(`${WA_API}/status`);
        setWaConnected(data.isReady);
        setWaAuthenticated(!!data.isAuthenticated);
        // ברגע שהטלפון נקלט (authenticated) — מתייחסים אליו כמחובר וסוגרים את ה-modal
        if (data.isReady || data.isAuthenticated) {
          setQrCode(null);
          setShowQrModal(false);
        } else if (data.hasQR) {
          const qrRes = await axios.get(`${WA_API}/qr`);
          if (qrRes.data.qr) setQrCode(qrRes.data.qr);
        }
      } catch {}
    }, 2000);
    return () => clearInterval(interval);
  }, [showQrModal]);

  const checkWaStatus = async () => {
    try {
      const { data } = await axios.get(`${WA_API}/status`);
      setWaConnected(data.isReady);
      setWaAuthenticated(!!data.isAuthenticated);
    } catch {}
  };

  const openQrModal = async () => {
    setShowQrModal(true);
    setQrLoading(true);
    setQrCode(null);
    try {
      const statusRes = await axios.get(`${WA_API}/status`);
      setWaConnected(statusRes.data.isReady);
      setWaAuthenticated(!!statusRes.data.isAuthenticated);
      if (statusRes.data.isReady) {
        setQrLoading(false);
        return;
      }
      if (!statusRes.data.isAuthenticated && statusRes.data.hasQR) {
        const qrRes = await axios.get(`${WA_API}/qr`);
        if (qrRes.data.qr) setQrCode(qrRes.data.qr);
      }
    } catch {}
    setQrLoading(false);
  };

  const disconnectWhatsApp = async () => {
    try {
      await axios.post(`${WA_API}/logout`);
      setWaConnected(false);
      setWaAuthenticated(false);
      setShowQrModal(false);
    } catch (err) {
      console.error('שגיאה בהתנתקות', err);
    }
  };

  const fetchGuests = async () => {
    try {
      const { data } = await axios.get(API);
      setGuests(data);
    } catch (err) {
      console.error('שגיאה בטעינת מוזמנים', err);
    }
  };

  // קבוצת התיאורים הייחודיים שקיימים בפועל (קטגוריה + תיאור חופשי לאחר)
  const usedCategoryLabels = (() => {
    const map = new Map(); // label -> count
    guests.forEach(g => {
      if (!g.category) return;
      const label = g.category === 'אחר' && g.categoryDescription ? `אחר: ${g.categoryDescription}` : g.category;
      map.set(label, (map.get(label) || 0) + 1);
    });
    return Array.from(map.keys()).sort((a, b) => a.localeCompare(b, 'he'));
  })();

  const filteredGuests = guests.filter(g => {
    const s = search.toLowerCase();
    const matchSearch = g.fullName.toLowerCase().includes(s) || g.phone.toLowerCase().includes(s);
    const matchFilter = activeFilter === 'הכל' || g.status === activeFilter;
    const matchSide = activeSideFilter === 'הכל' || g.side === activeSideFilter;
    let matchCategory = true;
    if (activeCategoryFilter !== 'הכל') {
      if (activeCategoryFilter.startsWith('אחר: ')) {
        const desc = activeCategoryFilter.slice('אחר: '.length).trim();
        matchCategory = g.category === 'אחר' && (g.categoryDescription || '').trim() === desc;
      } else if (activeCategoryFilter === 'אחר') {
        matchCategory = g.category === 'אחר' && !g.categoryDescription;
      } else if (activeCategoryFilter === 'ללא תיאור') {
        matchCategory = !g.category;
      } else {
        matchCategory = g.category === activeCategoryFilter;
      }
    }
    return matchSearch && matchFilter && matchSide && matchCategory;
  });

  const totalGuests = guests.reduce((sum, g) => sum + g.numberOfGuests, 0);
  const confirmedGuests = guests.filter(g => g.status === 'מאושר').reduce((sum, g) => sum + g.numberOfGuests, 0);

  const openAddModal = () => {
    setEditingGuest(null);
    setForm({ fullName: '', phone: '', phonePrefix: '+972', numberOfGuests: 1, side: 'חתן', status: 'ממתין', language: 'he', category: '', categoryDescription: '' });
    setFormError(null);
    setShowModal(true);
  };

  const openEditModal = (guest) => {
    setEditingGuest(guest);
    const detectedPrefix = detectPrefix(guest.phone, guest.language || 'he');
    setForm({
      fullName: guest.fullName,
      phone: stripPrefix(guest.phone, detectedPrefix),
      phonePrefix: detectedPrefix,
      numberOfGuests: guest.numberOfGuests,
      side: guest.side,
      status: guest.status,
      language: guest.language || 'he',
      category: guest.category || '',
      categoryDescription: guest.categoryDescription || '',
    });
    setFormError(null);
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError(null);
    if (!form.fullName.trim()) {
      setFormError('שם מלא הוא שדה חובה');
      return;
    }

    setFormSaving(true);
    try {
      // הרכבת מספר טלפון מלא לפי הקידומת שנבחרה בטופס, ללא תלות בשפה
      const fullPhone = buildPhoneForSubmit(form.phone, form.phonePrefix);
      const payload = { ...form, phone: fullPhone };
      delete payload.phonePrefix;
      if (editingGuest) {
        const { data } = await axios.put(`${API}/${editingGuest._id}`, payload);
        setGuests(prev => prev.map(g => g._id === editingGuest._id ? data : g));
        setUploadMsg({ type: 'success', text: `${data.fullName} עודכן בהצלחה` });
      } else {
        const { data } = await axios.post(API, payload);
        setGuests(prev => [...prev, data]);
        setUploadMsg({ type: 'success', text: `${data.fullName} נוסף בהצלחה` });
      }
      setShowModal(false);
      setTimeout(() => setUploadMsg(null), 4000);
    } catch (err) {
      console.error('[guest save error]', err);
      setFormError(err.response?.data?.error || err.message || 'שגיאה בשמירה');
    }
    setFormSaving(false);
  };

  const deleteGuest = async (id) => {
    const guest = guests.find(g => g._id === id);
    const name = guest?.fullName || "מוזמן";
    const ok = await confirm({
      title: 'מחיקת מוזמן',
      message: `למחוק את ${name}? פעולה זו בלתי הפיכה.`,
      confirmText: 'מחק',
      cancelText: 'ביטול',
      danger: true,
    });
    if (!ok) return;
    try {
      await axios.delete(`${API}/${id}`);
      setGuests(prev => prev.filter(g => g._id !== id));
      setUploadMsg({ type: 'success', text: `${name} נמחק בהצלחה` });
    } catch (err) {
      setUploadMsg({ type: 'error', text: err.response?.data?.error || 'שגיאה במחיקת המוזמן' });
    }
    setTimeout(() => setUploadMsg(null), 4000);
  };

  const deleteSelectedGuests = async () => {
    if (selectedIds.size === 0) return;
    const ok = await confirm({
      title: 'מחיקת מוזמנים נבחרים',
      message: `למחוק ${selectedIds.size} מוזמנים נבחרים?`,
      confirmText: 'מחק',
      cancelText: 'ביטול',
      danger: true,
    });
    if (!ok) return;
    try {
      const { data } = await axios.post(`${API}/bulk-delete`, { ids: [...selectedIds] });
      const deleted = new Set([...selectedIds]);
      setGuests(prev => prev.filter(g => !deleted.has(g._id)));
      setSelectedIds(new Set());
      setUploadMsg({ type: 'success', text: `נמחקו ${data.deletedCount} מוזמנים` });
      setTimeout(() => setUploadMsg(null), 4000);
    } catch (err) {
      setUploadMsg({ type: 'error', text: err.response?.data?.error || 'שגיאה במחיקה' });
      setTimeout(() => setUploadMsg(null), 4000);
    }
  };

  const deleteAllGuests = async () => {
    if (guests.length === 0) return;
    const ok = await confirm({
      title: 'מחיקת כל המוזמנים',
      message: `פעולה זו תמחק את כל ${guests.length} המוזמנים באופן בלתי הפיך!`,
      requireText: 'מחק הכל',
      confirmText: 'מחק הכל',
      cancelText: 'ביטול',
      danger: true,
    });
    if (!ok) return;
    try {
      const { data } = await axios.post(`${API}/bulk-delete`, { deleteAll: true });
      setGuests([]);
      setSelectedIds(new Set());
      setUploadMsg({ type: 'success', text: `נמחקו ${data.deletedCount} מוזמנים` });
      setTimeout(() => setUploadMsg(null), 4000);
    } catch (err) {
      setUploadMsg({ type: 'error', text: err.response?.data?.error || 'שגיאה במחיקה' });
      setTimeout(() => setUploadMsg(null), 4000);
    }
  };

  const confirmDeleteSelected = () => setDeleteModal({ mode: 'selected', typed: '' });
  const confirmDeleteAll = () => setDeleteModal({ mode: 'all', typed: '' });

  const executeDelete = async () => {
    if (!deleteModal) return;
    try {
      if (deleteModal.mode === 'selected') {
        const idsToDelete = [...selectedIds];
        const { data } = await axios.post(`${API}/bulk-delete`, { ids: idsToDelete });
        const deleted = new Set([...idsToDelete]);
        setGuests(prev => prev.filter(g => !deleted.has(g._id)));
        setSelectedIds(new Set());
        setUploadMsg({ type: 'success', text: `נמחקו ${data.deletedCount} מוזמנים` });
      } else {
        const { data } = await axios.post(`${API}/bulk-delete`, { deleteAll: true });
        setGuests([]);
        setSelectedIds(new Set());
        setUploadMsg({ type: 'success', text: `נמחקו ${data.deletedCount} מוזמנים` });
      }
      setDeleteModal(null);
    } catch (err) {
      setUploadMsg({ type: 'error', text: err.response?.data?.error || 'שגיאה במחיקה — הבחירה נשמרה' });
      // משאירים את ה-modal פתוח כדי שהמשתמש יוכל לנסות שוב, ולא מנקים selectedIds
    }
    setTimeout(() => setUploadMsg(null), 4000);
  };

  const executeBulkEdit = async () => {
    if (selectedIds.size === 0) return;
    const updates = {};
    if (bulkEditFields.side.enabled) updates.side = bulkEditFields.side.value;
    if (bulkEditFields.status.enabled) updates.status = bulkEditFields.status.value;
    if (bulkEditFields.language.enabled) updates.language = bulkEditFields.language.value;
    if (bulkEditFields.category.enabled) {
      updates.category = bulkEditFields.category.value;
      if (bulkEditFields.category.value === 'אחר') {
        updates.categoryDescription = (bulkEditFields.category.description || '').trim();
      } else {
        updates.categoryDescription = '';
      }
    }
    if (Object.keys(updates).length === 0) {
      setUploadMsg({ type: 'error', text: 'לא נבחרו שדות לעדכון' });
      setTimeout(() => setUploadMsg(null), 3000);
      return;
    }
    setBulkEditSaving(true);
    try {
      const { data } = await axios.post(`${API}/bulk-update`, { ids: [...selectedIds], updates });
      const updatedMap = new Map((data.updated || []).map(g => [g._id, g]));
      setGuests(prev => prev.map(g => updatedMap.get(g._id) || g));
      setUploadMsg({ type: 'success', text: `עודכנו ${data.modifiedCount} מוזמנים` });
      setShowBulkEditModal(false);
      setSelectedIds(new Set());
      setBulkEditFields({
        side: { enabled: false, value: 'חתן' },
        status: { enabled: false, value: 'ממתין' },
        language: { enabled: false, value: 'he' },
        category: { enabled: false, value: '', description: '' },
      });
    } catch (err) {
      setUploadMsg({ type: 'error', text: err.response?.data?.error || 'שגיאה בעדכון המוזמנים — הבחירה נשמרה' });
      // לא סוגרים modal, לא מנקים selectedIds — מאפשר לנסות שוב
    }
    setBulkEditSaving(false);
    setTimeout(() => setUploadMsg(null), 4000);
  };

  const handleExcelUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const workbook = XLSX.read(evt.target.result, { type: 'array' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(sheet);

        const nameCol = ['name', 'שם', 'Name', 'NAME', 'fullName', 'שם מלא'];
        const telCol = ['tel', 'phone', 'טלפון', 'Tel', 'Phone', 'TEL', 'PHONE'];
        const sideCol = ['side', 'צד', 'Side', 'SIDE'];
        const guestsCol = ['numberOfGuests', 'מספר אורחים', 'guests', 'אורחים', 'Guests', 'GUESTS'];
        const statusCol = ['status', 'סטטוס', 'Status', 'STATUS'];
        const langCol = ['language', 'שפה', 'Language', 'LANGUAGE', 'lang'];
        const categoryCol = ['category', 'תיאור', 'Category', 'CATEGORY', 'שיוך'];
        const categoryDescCol = ['categoryDescription', 'תיאור חופשי', 'description', 'תיאורDescription'];

        const findCol = (row, options) => {
          for (const key of options) {
            if (row[key] !== undefined) return key;
          }
          return null;
        };

        if (rows.length === 0) {
          setUploadMsg({ type: 'error', text: 'הקובץ ריק' });
          return;
        }

        const nKey = findCol(rows[0], nameCol);
        const tKey = findCol(rows[0], telCol);
        const sKey = findCol(rows[0], sideCol);
        const gKey = findCol(rows[0], guestsCol);
        const stKey = findCol(rows[0], statusCol);
        const lKey = findCol(rows[0], langCol);
        const cKey = findCol(rows[0], categoryCol);
        const cdKey = findCol(rows[0], categoryDescCol);

        if (!nKey) {
          setUploadMsg({ type: 'error', text: 'לא נמצאה עמודת "name" או "שם" בקובץ' });
          return;
        }

        const validRows = [];
        const skippedRows = [];
        rows.forEach((row, idx) => {
          const rowNum = idx + 2; // +1 ל-header, +1 ל-1-based
          const name = row[nKey];
          if (!name || !String(name).trim()) {
            skippedRows.push({ row: rowNum, reason: 'שם חסר' });
            return;
          }
          if (tKey && row[tKey]) {
            const phoneStr = String(row[tKey]).trim();
            const digits = phoneStr.replace(/\D/g, '');
            if (digits.length < 7) {
              skippedRows.push({ row: rowNum, reason: `טלפון לא תקין: ${phoneStr}` });
              return;
            }
          }
          validRows.push(row);
        });

        if (validRows.length === 0) {
          setUploadMsg({ type: 'error', text: `לא נמצאו שורות תקינות. דולגו: ${skippedRows.length} שורות` });
          return;
        }

        const parseSide = (val) => {
          if (!val) return 'חתן';
          const s = String(val).trim();
          if (s === 'כלה' || s === 'צד כלה') return 'כלה';
          return 'חתן';
        };

        const parseGuests = (val) => {
          if (!val) return 1;
          const n = parseInt(val, 10);
          return n >= 1 ? n : 1;
        };

        const parseStatus = (val) => {
          if (!val) return 'ממתין';
          const s = String(val).trim();
          if (['מאושר', 'לא מגיע', 'ממתין'].includes(s)) return s;
          return 'ממתין';
        };

        const parseLang = (val) => {
          if (!val) return 'he';
          const s = String(val).trim().toLowerCase();
          if (['he', 'en', 'it'].includes(s)) return s;
          if (s === 'עברית' || s === 'hebrew') return 'he';
          if (s === 'אנגלית' || s === 'english') return 'en';
          if (s === 'איטלקית' || s === 'italian' || s === 'italiano') return 'it';
          return 'he';
        };

        const parseCategory = (val) => {
          if (!val) return '';
          const s = String(val).trim();
          return CATEGORY_OPTIONS.includes(s) ? s : '';
        };

        const payload = validRows.map(row => {
          const cat = cKey ? parseCategory(row[cKey]) : '';
          return {
            fullName: String(row[nKey]).trim(),
            phone: tKey && row[tKey] ? String(row[tKey]).trim() : '',
            numberOfGuests: gKey ? parseGuests(row[gKey]) : 1,
            side: sKey ? parseSide(row[sKey]) : 'חתן',
            status: stKey ? parseStatus(row[stKey]) : 'ממתין',
            language: lKey ? parseLang(row[lKey]) : 'he',
            category: cat,
            categoryDescription: cat === 'אחר' && cdKey && row[cdKey] ? String(row[cdKey]).trim() : '',
          };
        });

        let addedCount = 0;
        try {
          const { data } = await axios.post(`${API}/bulk`, { guests: payload });
          addedCount = data.insertedCount || (data.inserted?.length ?? 0);
          if (data.inserted?.length) {
            setGuests(prev => [...prev, ...data.inserted]);
          } else {
            await fetchGuests();
          }
        } catch (err) {
          setUploadMsg({ type: 'error', text: err.response?.data?.error || 'שגיאה בהוספת מוזמנים מהקובץ' });
          return;
        }

        let summary = `נוספו ${addedCount} מוזמנים מהקובץ`;
        if (skippedRows.length > 0) {
          const preview = skippedRows.slice(0, 5).map(s => `שורה ${s.row}: ${s.reason}`).join(', ');
          const more = skippedRows.length > 5 ? ` ועוד ${skippedRows.length - 5}` : '';
          summary += ` | דולגו ${skippedRows.length}: ${preview}${more}`;
        }
        setUploadMsg({ type: skippedRows.length > 0 ? 'warning' : 'success', text: summary });
      } catch {
        setUploadMsg({ type: 'error', text: 'שגיאה בקריאת הקובץ' });
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
    setTimeout(() => setUploadMsg(null), 8000);
  };

  const getInitials = (name) => {
    if (!name || !name.trim()) return '??';
    const parts = name.trim().split(/\s+/);
    return parts.length > 1 ? (parts[0][0] || '') + (parts[1][0] || '') : (parts[0][0] || '?');
  };

  const exportToExcel = (onlySelected = false) => {
    const rows = onlySelected
      ? guests.filter(g => selectedIds.has(g._id))
      : guests;
    const data = rows.map(g => ({
      'שם מלא': g.fullName,
      'טלפון': formatPhoneForDisplay(g.phone, g.language),
      'מספר אורחים': g.numberOfGuests,
      'צד': g.side,
      'סטטוס': g.status,
      'שפה': g.language || 'he',
      'תיאור': g.category || '',
      'תיאור חופשי': g.category === 'אחר' ? (g.categoryDescription || '') : '',
      'הזמנות נשלחו': g.whatsappSentCount || 0,
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'מוזמנים');
    XLSX.writeFile(wb, onlySelected ? 'מוזמנים_נבחרים.xlsx' : 'רשימת_מוזמנים.xlsx');
  };

  const openBulkModal = () => {
    setBulkRows([emptyBulkRow(), emptyBulkRow(), emptyBulkRow()]);
    setBulkResult(null);
    setShowBulkModal(true);
  };

  const updateBulkRow = (idx, field, value) => {
    setBulkRows(prev => prev.map((r, i) => i === idx ? { ...r, [field]: value } : r));
  };

  const addBulkRow = () => setBulkRows(prev => [...prev, emptyBulkRow()]);

  const addBulkRows = (count) => {
    const n = Math.max(1, Math.min(100, parseInt(count, 10) || 1));
    setBulkRows(prev => [...prev, ...Array.from({ length: n }, emptyBulkRow)]);
  };

  const applyDefaultLanguage = (lang) => {
    setBulkRows(prev => prev.map(r => ({ ...r, language: lang })));
  };

  const applyDefaultSide = (side) => {
    setBulkRows(prev => prev.map(r => ({ ...r, side })));
  };

  const applyDefaultCategory = (category, description = '') => {
    setBulkRows(prev => prev.map(r => ({ ...r, category, categoryDescription: category === 'אחר' ? (description || r.categoryDescription || '') : '' })));
  };

  const removeBulkRow = (idx) => {
    setBulkRows(prev => prev.length === 1 ? [emptyBulkRow()] : prev.filter((_, i) => i !== idx));
  };

  const removeEmptyBulkRows = () => {
    setBulkRows(prev => {
      const filled = prev.filter(r => r.fullName.trim());
      return filled.length === 0 ? [emptyBulkRow()] : filled;
    });
  };

  const handleBulkSubmit = async () => {
    const valid = bulkRows
      .map((r, idx) => ({
        _row: idx + 1,
        fullName: (r.fullName || '').trim(),
        phone: buildPhoneForSubmit(r.phone, r.phonePrefix || '+972'),
        numberOfGuests: parseInt(r.numberOfGuests, 10) >= 1 ? parseInt(r.numberOfGuests, 10) : 1,
        side: r.side || 'חתן',
        status: r.status || 'ממתין',
        language: r.language || 'he',
        category: r.category || '',
        categoryDescription: r.category === 'אחר' ? (r.categoryDescription || '').trim() : '',
      }))
      .filter(r => r.fullName);

    if (valid.length === 0) {
      setBulkResult({ type: 'error', text: 'יש למלא לפחות שם אחד' });
      return;
    }

    const payload = valid.map(({ _row, ...rest }) => rest);

    setBulkSaving(true);
    setBulkResult(null);
    try {
      const { data, status } = await axios.post(`${API}/bulk`, { guests: payload }, {
        validateStatus: (s) => s >= 200 && s < 500, // מקבלים הכל כדי לראות את ה-skipped גם ב-400
      });
      console.log('[bulk-add response]', status, data);

      if (data.inserted?.length) {
        setGuests(prev => [...prev, ...data.inserted]);
      }
      const added = data.insertedCount || data.inserted?.length || 0;
      const skipped = Array.isArray(data.skipped) ? data.skipped : [];

      if (added === 0 && skipped.length === 0) {
        // מקרה חשוד — השרת החזיר 0/0
        setBulkResult({
          type: 'error',
          text: data.error || 'לא נוסף אף מוזמן ולא נתקבלה סיבה. בדוק ב-DevTools → Network → bulk לפרטים.',
        });
      } else if (added === 0 && skipped.length > 0) {
        setBulkResult({
          type: 'error',
          text: `לא נוסף אף מוזמן — ${skipped.length} דולגו`,
          skipped,
        });
      } else if (skipped.length > 0) {
        setBulkResult({
          type: 'warning',
          text: `נוספו ${added} מוזמנים, ${skipped.length} דולגו`,
          skipped,
        });
      } else {
        setBulkResult({ type: 'success', text: `נוספו ${added} מוזמנים בהצלחה` });
      }
      if (added > 0) {
        setBulkRows([emptyBulkRow(), emptyBulkRow(), emptyBulkRow()]);
      }
    } catch (err) {
      console.error('[bulk-add error]', err);
      const d = err.response?.data;
      setBulkResult({
        type: 'error',
        text: d?.error || err.message || 'שגיאה בהוספת המוזמנים',
        skipped: Array.isArray(d?.skipped) ? d.skipped : [],
      });
    }
    setBulkSaving(false);
  };

  const toggleSelect = (id) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === filteredGuests.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredGuests.map(g => g._id)));
    }
  };

  const openWaModal = (guest = null) => {
    setWaTarget(guest);
    setWaMessage('');
    setWaResult(null);
    setShowWaModal(true);
  };

  const openWaModalForSelected = () => {
    setWaTarget('selected');
    setWaMessage('');
    setWaResult(null);
    setShowWaModal(true);
  };

  const handleSendWhatsApp = async () => {
    if (!waMessage.trim()) {
      setWaResult({ type: 'error', text: 'לא הוזנה הודעה' });
      return;
    }

    // בדיקת חיבור WhatsApp לפני כל שליחה
    if (!waConnected) {
      setWaResult({ type: 'error', text: 'WhatsApp אינו מחובר. סרוק QR לפני שליחה.' });
      return;
    }

    // אישור לפני שליחה מרובה כדי למנוע שליחה בטעות לרשימה גדולה
    const isBulk = waTarget === 'selected' || !waTarget;
    if (waTarget === 'selected') {
      const count = selectedIds.size;
      if (count === 0) {
        setWaResult({ type: 'error', text: 'לא נבחרו מוזמנים' });
        return;
      }
    }

    if (isBulk) {
      // שליפת קונפיגורציית anti-ban + הערכת זמן מהשרת
      const count = waTarget === 'selected' ? selectedIds.size : guests.length;
      try {
        const { data: est } = await axios.post(`${WA_API}/bulk-estimate`, { count });
        const cfg = est.config || {};
        const lines = [
          `ההודעה תישלח ל-${count} מוזמנים${waTarget === 'selected' ? ' נבחרים' : ''}.`,
          ``,
          `⏱ זמן משוער: ~${est.estimatedMinutes} דקות`,
          `📊 מכסה יומית: ${cfg.sentToday}/${cfg.dailyCap} (נותרו ${cfg.remainingDailyQuota})`,
          `🕒 שעות פעילות: ${pad2(cfg.activeHourStart)}:${pad2(cfg.activeMinuteStart || 0)}-${pad2(cfg.activeHourEnd)}:${pad2(cfg.activeMinuteEnd || 0)} ${cfg.withinActiveHours ? '✓' : '✗ מחוץ לשעות'}`,
          `🛡 הגנות: השהייה אקראית ${cfg.minDelayMs/1000}-${cfg.maxDelayMs/1000}s, הפסקה ${cfg.batchPauseMs/1000}s כל ${cfg.batchSize} הודעות, סימולציית הקלדה`,
          ``,
          `להמשיך?`,
        ];
        if (!cfg.withinActiveHours) {
          setWaResult({ type: 'error', text: `שליחה אסורה מחוץ לשעות הפעילות (${pad2(cfg.activeHourStart)}:${pad2(cfg.activeMinuteStart || 0)}-${pad2(cfg.activeHourEnd)}:${pad2(cfg.activeMinuteEnd || 0)})` });
          return;
        }
        if (cfg.remainingDailyQuota < count) {
          const ok = await confirm({
            title: 'מכסה יומית מוגבלת',
            message: `נותרו רק ${cfg.remainingDailyQuota} שליחות במכסה היומית מתוך ${count}.\nהשאר ידולגו. להמשיך בכל זאת?`,
            confirmText: 'כן, שלח',
            cancelText: 'ביטול',
            danger: true,
          });
          if (!ok) return;
        } else {
          const ok = await confirm({
            title: 'אישור שליחת WhatsApp',
            message: lines.join('\n'),
            confirmText: 'התחל שליחה',
            cancelText: 'ביטול',
          });
          if (!ok) return;
        }
      } catch {
        // אם ה-estimate נכשל — confirm פשוט
        const ok = await confirm({
          title: 'אישור שליחה',
          message: `ההודעה תישלח ל-${count} מוזמנים. להמשיך?`,
          confirmText: 'שלח',
          cancelText: 'ביטול',
        });
        if (!ok) return;
      }
    }

    setWaSending(true);
    setWaResult(null);
    const invUrl = waInvitationUrl.trim() || undefined;

    // הרכבת מבנה ההודעה: אם יש תרגום לאנגלית/איטלקית — שלח object לשרת
    const useMultilang = waMessageEn.trim() || waMessageIt.trim();
    const messagePayload = useMultilang
      ? { he: waMessage, en: waMessageEn.trim() || waMessage, it: waMessageIt.trim() || waMessage }
      : waMessage;
    try {
      if (waTarget === 'selected' || !waTarget) {
        // שליחה מרובה — אסינכרונית. השרת מחזיר 202 עם jobId, השליחה ממשיכה ברקע.
        const payload = waTarget === 'selected'
          ? { message: messagePayload, invitationUrl: invUrl, guestIds: [...selectedIds] }
          : { message: messagePayload, invitationUrl: invUrl };
        const { data } = await axios.post(`${WA_API}/send-all`, payload);
        const totalQueued = data.total || 0;
        setWaResult({
          type: 'success',
          text: `\u05d4\u05e9\u05dc\u05d9\u05d7\u05d4 \u05d4\u05ea\u05d7\u05d9\u05dc\u05d4 \u05d1\u05e8\u05e7\u05e2 (${totalQueued} \u05de\u05d5\u05d6\u05de\u05e0\u05d9\u05dd). \u05dc\u05de\u05e2\u05e7\u05d1 \u05d7\u05d9 \u05dc\u05d7\u05e5/\u05d9 \u05e2\u05dc \u201cWhatsApp \u05d1\u05e8\u05e7\u05e2\u201d \u05d1\u05ea\u05e4\u05e8\u05d9\u05d8.`,
          jobId: data.jobId,
        });
        if (waTarget === 'selected') setSelectedIds(new Set());
      } else if (waTarget) {
        // הודעה יחידה — בחירת הודעה לפי שפת המוזמן
        const lang = waTarget.language || 'he';
        const singleMsg = useMultilang ? messagePayload[lang] : waMessage;
        await axios.post(`${WA_API}/send`, { phone: waTarget.phone, message: singleMsg, invitationUrl: invUrl });
        setWaResult({ type: 'success', text: `ההודעה נשלחה ל-${waTarget.fullName}` });
      }
      await fetchGuests();
    } catch (err) {
      const status = err.response?.status;
      if (status === 409) {
        setWaResult({
          type: 'error',
          text: `\u05db\u05d1\u05e8 \u05e8\u05e6\u05d4 \u05e9\u05dc\u05d9\u05d7\u05d4 \u05de\u05e8\u05d5\u05d1\u05d4 \u05e4\u05e2\u05d9\u05dc\u05d4. \u05d4\u05de\u05ea\u05df/\u05d9 \u05dc\u05e1\u05d9\u05d5\u05de\u05d4 \u05d0\u05d5 \u05d1\u05d8\u05dc/\u05d9 \u05d0\u05d5\u05ea\u05d4 \u05d1\u05e2\u05de\u05d5\u05d3 \u201cWhatsApp \u05d1\u05e8\u05e7\u05e2\u201d.`,
        });
      } else {
        setWaResult({ type: 'error', text: err.response?.data?.error || 'שגיאה בשליחת ההודעה' });
      }
    }
    setWaSending(false);
  };

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h1>רשימת מוזמנים</h1>
            <p>ניהול המוזמנים לחתונה — {guests.length} מוזמנים, {totalGuests} אורחים סה"כ</p>
          </div>
          <button className={`wa-status-btn ${(waConnected || waAuthenticated) ? 'connected' : 'disconnected'}`} onClick={openQrModal}>
            <HiOutlineSignal />
            {waConnected ? 'WhatsApp מחובר' : waAuthenticated ? 'WhatsApp מתסנכרן...' : 'חבר WhatsApp'}
          </button>
        </div>
      </div>

      <div className="card">
        <div className="guestlist-toolbar">
          <div className="guestlist-search">
            <HiOutlineMagnifyingGlass className="search-icon" />
            <input
              type="text"
              placeholder="חיפוש לפי שם או טלפון..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="guestlist-filters">
            {filters.map(f => (
              <button
                key={f}
                className={`filter-btn ${activeFilter === f ? 'active' : ''}`}
                onClick={() => setActiveFilter(f)}
              >
                {f}
              </button>
            ))}
          </div>

          <button className="btn btn-primary" onClick={openAddModal}>
            <HiOutlinePlus /> הוספת מוזמן
          </button>

          <button className="btn btn-outline" style={{ display: 'flex', alignItems: 'center', gap: 6 }} onClick={openBulkModal}>
            <HiOutlineUserGroup /> הוספה מרובה
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            style={{ display: 'none' }}
            onChange={handleExcelUpload}
          />
          <button className="btn btn-outline" style={{ display: 'flex', alignItems: 'center', gap: 6 }} onClick={() => fileInputRef.current.click()}>
            <HiOutlineArrowUpTray /> העלאת Excel
          </button>

          <button className="btn btn-outline" style={{ display: 'flex', alignItems: 'center', gap: 6 }} onClick={() => exportToExcel(false)}>
            <HiOutlineArrowDownTray /> ייצוא ל-Excel
          </button>

          <button className="btn btn-whatsapp" onClick={() => openWaModal()}>
            <HiOutlineChatBubbleLeftRight /> שלח לכולם
          </button>

          {selectedIds.size > 0 && (
            <button className="btn btn-whatsapp" onClick={openWaModalForSelected}>
              <HiOutlinePaperAirplane /> שלח ל-{selectedIds.size} נבחרים
            </button>
          )}

          {selectedIds.size > 0 && (
            <button
              className="btn btn-outline"
              style={{ color: '#2563eb', borderColor: '#2563eb' }}
              onClick={() => setShowBulkEditModal(true)}
              title="עריכה מרובה"
            >
              <HiOutlinePencilSquare /> ערוך {selectedIds.size} נבחרים
            </button>
          )}

          {selectedIds.size > 0 && (
            <button
              className="btn btn-outline"
              style={{ color: '#16a34a', borderColor: '#16a34a' }}
              onClick={() => exportToExcel(true)}
              title="ייצוא נבחרים לאקסל"
            >
              <HiOutlineArrowDownTray /> ייצא {selectedIds.size} ל-Excel
            </button>
          )}

          {selectedIds.size > 0 && (
            <button
              className="btn btn-outline"
              style={{ color: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteSelected}
            >
              <HiOutlineTrash /> מחק {selectedIds.size} נבחרים
            </button>
          )}

          {guests.length > 0 && (
            <button
              className="btn btn-outline"
              style={{ color: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteAll}
              title="מחיקת כל המוזמנים"
            >
              <HiOutlineTrash /> מחק את כולם
            </button>
          )}
        </div>

        {usedCategoryLabels.length > 0 && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12, alignItems: 'center' }}>
            <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)' }}>סינון לפי תיאור:</span>
            <button
              className={`filter-btn ${activeCategoryFilter === 'הכל' ? 'active' : ''}`}
              onClick={() => setActiveCategoryFilter('הכל')}
            >
              הכל
            </button>
            {usedCategoryLabels.map(label => {
              const baseCat = label.startsWith('אחר: ') ? 'אחר' : label;
              const colors = categoryColors[baseCat] || { bg: '#f3f4f6', color: '#374151', border: '#d1d5db' };
              const active = activeCategoryFilter === label;
              return (
                <button
                  key={label}
                  className="filter-btn"
                  onClick={() => setActiveCategoryFilter(label)}
                  style={{
                    background: active ? colors.color : colors.bg,
                    color: active ? '#fff' : colors.color,
                    borderColor: colors.border,
                    fontWeight: active ? 600 : 500,
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12, alignItems: 'center' }}>
          <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)' }}>סינון לפי צד:</span>
          {['הכל', 'חתן', 'כלה'].map(s => (
            <button
              key={s}
              className={`filter-btn ${activeSideFilter === s ? 'active' : ''}`}
              onClick={() => setActiveSideFilter(s)}
            >
              {s}
            </button>
          ))}
        </div>

        {uploadMsg && (
          <div style={{
            padding: '12px 20px',
            borderRadius: 8,
            fontSize: 14,
            fontWeight: 500,
            marginBottom: 16,
            background: uploadMsg.type === 'success' ? '#f0fdf4' : '#fef2f2',
            color: uploadMsg.type === 'success' ? '#16a34a' : '#dc2626',
            border: `1px solid ${uploadMsg.type === 'success' ? '#16a34a' : '#dc2626'}`,
          }}>
            {uploadMsg.text}
          </div>
        )}

        <div className="guest-table-wrapper">
          <table className="guest-table">
            <thead>
              <tr>
                <th style={{ width: 40 }}>
                  <input
                    type="checkbox"
                    checked={filteredGuests.length > 0 && selectedIds.size === filteredGuests.length}
                    onChange={toggleSelectAll}
                  />
                </th>
                <th>שם</th>
                <th>טלפון</th>
                <th>מספר אורחים</th>
                <th>צד</th>
                <th>סטטוס</th>
                <th>שפה</th>
                <th>שולחן</th>
                <th>הזמנות נשלחו</th>
                <th>פעולות</th>
              </tr>
            </thead>
            <tbody>
              {filteredGuests.map(guest => (
                <tr key={guest._id} style={selectedIds.has(guest._id) ? { background: 'var(--primary-light, #fdf2f8)' } : {}}>
                  <td>
                    <input
                      type="checkbox"
                      checked={selectedIds.has(guest._id)}
                      onChange={() => toggleSelect(guest._id)}
                    />
                  </td>
                  <td>
                    <div className="guest-name-cell">
                      <div className="guest-avatar">{getInitials(guest.fullName)}</div>
                      <span>{guest.fullName}</span>
                      {guest.category && (() => {
                        const label = guest.category === 'אחר' && guest.categoryDescription ? guest.categoryDescription : guest.category;
                        const c = categoryColors[guest.category] || { bg: '#f3f4f6', color: '#374151', border: '#d1d5db' };
                        return (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            padding: '2px 10px',
                            borderRadius: 999,
                            fontSize: 11,
                            fontWeight: 600,
                            background: c.bg,
                            color: c.color,
                            border: `1px solid ${c.border}`,
                            marginInlineStart: 8,
                          }}>
                            ({label})
                          </span>
                        );
                      })()}
                    </div>
                  </td>
                  <td>{formatPhoneForDisplay(guest.phone, guest.language)}</td>
                  <td>{guest.numberOfGuests}</td>
                  <td>{guest.side}</td>
                  <td><span className={`badge ${statusMap[guest.status]}`}>{guest.status}</span></td>
                  <td>
                    <span className="badge badge-info">
                      {guest.language === 'it' ? '🇮🇹' : guest.language === 'en' ? '🇬🇧' : '🇮🇱'}
                    </span>
                  </td>
                  <td>
                    {guest.tableNumber ? (
                      <span className="badge badge-info">שולחן {guest.tableNumber}</span>
                    ) : (
                      <span className="badge badge-warning">לא שובץ</span>
                    )}
                  </td>
                  <td>
                    <span className={`badge ${guest.whatsappSentCount > 0 ? 'badge-success' : 'badge-warning'}`}>
                      {guest.whatsappSentCount || 0}
                    </span>
                  </td>
                  <td>
                    <div className="guest-actions">
                      <button className="guest-action-btn whatsapp" onClick={() => openWaModal(guest)} title="שלח בוואצאפ">
                        <HiOutlinePaperAirplane />
                      </button>
                      <button className="guest-action-btn" onClick={() => openEditModal(guest)} title="עריכה">
                        <HiOutlinePencilSquare />
                      </button>
                      <button className="guest-action-btn delete" onClick={() => deleteGuest(guest._id)} title="מחיקה">
                        <HiOutlineTrash />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="guest-summary">
          <span>מציג {filteredGuests.length} מתוך {guests.length} מוזמנים</span>
          <span>{confirmedGuests} אורחים מאושרים מתוך {totalGuests}</span>
        </div>
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editingGuest ? 'עריכת מוזמן' : 'הוספת מוזמן חדש'}</h3>
              <button className="modal-close" onClick={() => setShowModal(false)}>
                <HiOutlineXMark />
              </button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="modal-body">
                {formError && (
                  <div style={{
                    background: '#fee2e2',
                    color: '#991b1b',
                    border: '1px solid #fca5a5',
                    padding: '10px 14px',
                    borderRadius: 8,
                    marginBottom: 14,
                    fontSize: 14,
                    fontWeight: 500,
                  }}>
                    {formError}
                  </div>
                )}
                <div className="form-group">
                  <label>שם מלא</label>
                  <input
                    type="text"
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    placeholder="הכנס שם מלא"
                    required
                  />
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label>טלפון</label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <select
                        value={form.phonePrefix}
                        onChange={(e) => setForm({ ...form, phonePrefix: e.target.value })}
                        style={{ width: 110, flexShrink: 0 }}
                        title="קידומת מדינה"
                      >
                        {PHONE_PREFIXES.map(p => (
                          <option key={p.code} value={p.code}>{p.label}</option>
                        ))}
                      </select>
                      <input
                        type="tel"
                        value={form.phone}
                        onChange={(e) => {
                          const val = e.target.value;
                          // אם המשתמש הקליד מספר עם + בהתחלה — משנים קידומת אוטומטית
                          if (val.startsWith('+')) {
                            const detected = detectPrefix(val);
                            const stripped = stripPrefix(val, detected);
                            setForm({ ...form, phonePrefix: detected, phone: stripped });
                          } else {
                            setForm({ ...form, phone: val });
                          }
                        }}
                        placeholder={form.phonePrefix === '+972' ? '05X-XXXXXXX' : form.phonePrefix === '+39' ? '3XX XXX XXXX' : 'XXXXXXXXXX'}
                        style={{ flex: 1 }}
                      />
                    </div>
                    {form.phone && (
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6, paddingRight: 4 }}>
                        יישמר כ-WhatsApp: <strong style={{ direction: 'ltr', display: 'inline-block' }}>{buildPhoneForSubmit(form.phone, form.phonePrefix) || '—'}</strong>
                      </div>
                    )}
                  </div>
                  <div className="form-group">
                    <label>מספר אורחים</label>
                    <input
                      type="number"
                      min="1"
                      max="20"
                      value={form.numberOfGuests}
                      onChange={(e) => setForm({ ...form, numberOfGuests: parseInt(e.target.value) || 1 })}
                    />
                  </div>
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label>צד</label>
                    <select value={form.side} onChange={(e) => setForm({ ...form, side: e.target.value })}>
                      <option value="חתן">חתן</option>
                      <option value="כלה">כלה</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>סטטוס</label>
                    <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                      <option value="ממתין">ממתין</option>
                      <option value="מאושר">מאושר</option>
                      <option value="לא מגיע">לא מגיע</option>
                    </select>
                  </div>
                </div>
                <div className="form-group">
                  <label>שפה</label>
                  <select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
                    <option value="he">🇮🇱 עברית</option>
                    <option value="en">🇬🇧 English</option>
                    <option value="it">🇮🇹 Italiano</option>
                  </select>
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label>תיאור / שיוך</label>
                    <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value, categoryDescription: e.target.value === 'אחר' ? form.categoryDescription : '' })}>
                      <option value="">ללא תיאור</option>
                      {CATEGORY_OPTIONS.map(c => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  {form.category === 'אחר' && (
                    <div className="form-group">
                      <label>תיאור חופשי</label>
                      <input
                        type="text"
                        value={form.categoryDescription}
                        onChange={(e) => setForm({ ...form, categoryDescription: e.target.value })}
                        placeholder="לדוגמה: שכנים, לימודים"
                      />
                    </div>
                  )}
                </div>
              </div>
              <div className="modal-footer">
                <button type="submit" className="btn btn-primary" disabled={formSaving}>
                  {formSaving ? 'שומר...' : (editingGuest ? 'שמירת שינויים' : 'הוספה')}
                </button>
                <button type="button" className="btn btn-outline" onClick={() => setShowModal(false)}>
                  ביטול
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showWaModal && (
        <div className="modal-overlay" onClick={() => setShowWaModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{waTarget === 'selected' ? `שליחת הודעה ל-${selectedIds.size} מוזמנים נבחרים` : waTarget ? `שליחת הודעה ל-${waTarget.fullName}` : 'שליחת הודעה לכל המוזמנים'}</h3>
              <button className="modal-close" onClick={() => setShowWaModal(false)}>
                <HiOutlineXMark />
              </button>
            </div>
            <div className="modal-body">
              {!waTarget && (
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>
                  ההודעה תישלח ל-{guests.length} מוזמנים ברשימה
                </p>
              )}
              {waTarget === 'selected' && (
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>
                  ההודעה תישלח ל-{selectedIds.size} מוזמנים שנבחרו
                </p>
              )}
              <div className="form-group">
                <label>קישור לאתר ההזמנה</label>
                <input
                  type="text"
                  value={waInvitationUrl}
                  onChange={(e) => setWaInvitationUrl(e.target.value)}
                  placeholder="https://your-wedding-site.com"
                  dir="ltr"
                  style={{ width: '100%' }}
                />
                <p style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>
                  הקישור ישלח אוטומטית עם מספר הטלפון של כל מוזמן — כך השם שלו יופיע אוטומטית באתר
                </p>
              </div>
              <div className="form-group">
                <label>תוכן ההודעה</label>
                {/* טאבי שפה — מאפשרים להתאים מסר לפי שפת המוזמן */}
                <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                  {[
                    { key: 'he', label: '🇮🇱 עברית' },
                    { key: 'en', label: '🇬🇧 English' },
                    { key: 'it', label: '🇮🇹 Italiano' },
                  ].map(tab => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setWaActiveLangTab(tab.key)}
                      style={{
                        padding: '6px 12px',
                        fontSize: 12,
                        borderRadius: 6,
                        border: '1px solid',
                        borderColor: waActiveLangTab === tab.key ? '#16a34a' : '#d1d5db',
                        background: waActiveLangTab === tab.key ? '#f0fdf4' : '#fff',
                        color: waActiveLangTab === tab.key ? '#15803d' : '#374151',
                        fontWeight: waActiveLangTab === tab.key ? 600 : 400,
                        cursor: 'pointer',
                      }}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                {waActiveLangTab === 'he' && (
                  <textarea
                    rows={4}
                    value={waMessage}
                    onChange={(e) => setWaMessage(e.target.value)}
                    placeholder={'היי {name} 💍\nאתם מוזמנים לחתונה שלנו!\nלאישור הגעה:\n{link}'}
                    style={{ resize: 'vertical', width: '100%' }}
                    dir="rtl"
                  />
                )}
                {waActiveLangTab === 'en' && (
                  <textarea
                    rows={4}
                    value={waMessageEn}
                    onChange={(e) => setWaMessageEn(e.target.value)}
                    placeholder={'Hi {name} 💍\nYou are invited to our wedding!\nRSVP:\n{link}\n\n(Leave empty to use Hebrew message)'}
                    style={{ resize: 'vertical', width: '100%' }}
                    dir="ltr"
                  />
                )}
                {waActiveLangTab === 'it' && (
                  <textarea
                    rows={4}
                    value={waMessageIt}
                    onChange={(e) => setWaMessageIt(e.target.value)}
                    placeholder={'Ciao {name} 💍\nSiete invitati al nostro matrimonio!\nConfermate la presenza:\n{link}\n\n(Lascia vuoto per usare il messaggio in ebraico)'}
                    style={{ resize: 'vertical', width: '100%' }}
                    dir="ltr"
                  />
                )}
                <p style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>
                  {'השתמשו ב-{name} לשם המוזמן ו-{link} לקישור אישי — לכל מוזמן יוצג הטקסט בשפה שלו'}
                </p>
              </div>
              {waResult && (
                <div style={{
                  padding: '10px 16px',
                  borderRadius: 8,
                  fontSize: 13,
                  fontWeight: 500,
                  marginTop: 8,
                  background: waResult.type === 'success' ? '#f0fdf4' : '#fef2f2',
                  color: waResult.type === 'success' ? '#16a34a' : '#dc2626',
                  border: `1px solid ${waResult.type === 'success' ? '#16a34a' : '#dc2626'}`,
                }}>
                  {waResult.text}
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button
                className="btn btn-whatsapp"
                onClick={handleSendWhatsApp}
                disabled={waSending || !waMessage.trim()}
              >
                {waSending ? 'שולח...' : <><HiOutlinePaperAirplane /> שלח בוואצאפ</>}
              </button>
              <button type="button" className="btn btn-outline" onClick={() => setShowWaModal(false)}>
                ביטול
              </button>
            </div>
          </div>
        </div>
      )}

      {showBulkModal && (
        <div className="modal-overlay" onClick={() => setShowBulkModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 900, width: '95%' }}>
            <div className="modal-header">
              <h3><HiOutlineUserGroup style={{ verticalAlign: 'middle', marginLeft: 6 }} /> הוספת מוזמנים מרובים</h3>
              <button className="modal-close" onClick={() => setShowBulkModal(false)}>
                <HiOutlineXMark />
              </button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
                ניתן להוסיף כמה מוזמנים שרוצים בבת אחת. שורות ריקות (ללא שם) יתעלמו אוטומטית.
              </p>

              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 14px',
                background: 'var(--bg-secondary, #f9fafb)',
                border: '1px solid var(--border-light, #e5e7eb)',
                borderRadius: 8,
                marginBottom: 12,
                flexWrap: 'wrap',
              }}>
                <label style={{ fontSize: 13, fontWeight: 500 }}>שפת ברירת מחדל לכולם:</label>
                <button type="button" className="btn btn-outline" onClick={() => applyDefaultLanguage('he')}>🇮🇱 עברית</button>
                <button type="button" className="btn btn-outline" onClick={() => applyDefaultLanguage('en')}>🇬🇧 English</button>
                <button type="button" className="btn btn-outline" onClick={() => applyDefaultLanguage('it')}>🇮🇹 Italiano</button>
                <span style={{ fontSize: 11, color: 'var(--text-secondary)', marginInlineStart: 4 }}>
                  הלחיצה תחיל את השפה על כל השורות במודל
                </span>
              </div>

              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 14px',
                background: 'var(--bg-secondary, #f9fafb)',
                border: '1px solid var(--border-light, #e5e7eb)',
                borderRadius: 8,
                marginBottom: 12,
                flexWrap: 'wrap',
              }}>
                <label style={{ fontSize: 13, fontWeight: 500 }}>צד ברירת מחדל לכולם:</label>
                <button type="button" className="btn btn-outline" onClick={() => applyDefaultSide('חתן')}>חתן 🤵</button>
                <button type="button" className="btn btn-outline" onClick={() => applyDefaultSide('כלה')}>כלה 👰</button>
                <span style={{ fontSize: 11, color: 'var(--text-secondary)', marginInlineStart: 4 }}>
                  הלחיצה תחיל את הצד על כל השורות במודל
                </span>
              </div>

              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 14px',
                background: 'var(--bg-secondary, #f9fafb)',
                border: '1px solid var(--border-light, #e5e7eb)',
                borderRadius: 8,
                marginBottom: 12,
                flexWrap: 'wrap',
              }}>
                <label style={{ fontSize: 13, fontWeight: 500 }}>תיאור ברירת מחדל לכולם:</label>
                <button type="button" className="btn btn-outline" onClick={() => applyDefaultCategory('')}>ללא</button>
                {CATEGORY_OPTIONS.filter(c => c !== 'אחר').map(c => {
                  const col = categoryColors[c];
                  return (
                    <button
                      key={c}
                      type="button"
                      className="btn btn-outline"
                      style={{ borderColor: col?.border, color: col?.color }}
                      onClick={() => applyDefaultCategory(c)}
                    >
                      {c}
                    </button>
                  );
                })}
                <input
                  type="text"
                  value={bulkOtherDesc}
                  onChange={(e) => setBulkOtherDesc(e.target.value)}
                  placeholder="תיאור חופשי (לאחר)"
                  style={{ padding: '8px 10px', minWidth: 160 }}
                />
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ borderColor: categoryColors['אחר'].border, color: categoryColors['אחר'].color }}
                  onClick={() => applyDefaultCategory('אחר', bulkOtherDesc.trim())}
                  disabled={!bulkOtherDesc.trim()}
                >
                  החל "אחר"
                </button>
                <span style={{ fontSize: 11, color: 'var(--text-secondary)', marginInlineStart: 4 }}>
                  הלחיצה תחיל את התיאור על כל השורות
                </span>
              </div>
              <div style={{ overflowX: 'auto', maxHeight: '55vh' }}>
                <table className="guest-table" style={{ minWidth: 1300 }}>
                  <thead>
                    <tr>
                      <th style={{ width: 40 }}>#</th>
                      <th style={{ minWidth: 240 }}>שם מלא *</th>
                      <th style={{ minWidth: 200 }}>טלפון</th>
                      <th style={{ width: 90 }}>אורחים</th>
                      <th style={{ width: 100 }}>צד</th>
                      <th style={{ width: 120 }}>סטטוס</th>
                      <th style={{ width: 110 }}>שפה</th>
                      <th style={{ width: 130 }}>תיאור</th>
                      <th style={{ width: 150 }}>תיאור חופשי</th>
                      <th style={{ width: 50 }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {bulkRows.map((row, idx) => (
                      <tr key={idx}>
                        <td style={{ color: 'var(--text-secondary)' }}>{idx + 1}</td>
                        <td>
                          <input
                            type="text"
                            value={row.fullName}
                            onChange={(e) => updateBulkRow(idx, 'fullName', e.target.value)}
                            placeholder="שם מלא"
                            style={{ width: '100%', minWidth: 220, fontSize: 14, padding: '8px 10px' }}
                          />
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 4 }}>
                            <select
                              value={row.phonePrefix || '+972'}
                              onChange={(e) => updateBulkRow(idx, 'phonePrefix', e.target.value)}
                              style={{ width: 90, flexShrink: 0 }}
                              title="קידומת מדינה"
                            >
                              {PHONE_PREFIXES.map(p => (
                                <option key={p.code} value={p.code}>{p.code}</option>
                              ))}
                            </select>
                            <input
                              type="tel"
                              value={row.phone}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val.startsWith('+')) {
                                  const detected = detectPrefix(val);
                                  const stripped = stripPrefix(val, detected);
                                  setBulkRows(prev => prev.map((r, i) => i === idx ? { ...r, phonePrefix: detected, phone: stripped } : r));
                                } else {
                                  updateBulkRow(idx, 'phone', val);
                                }
                              }}
                              placeholder={(row.phonePrefix || '+972') === '+39' ? '3XX XXX XXXX' : '05X-XXXXXXX'}
                              style={{ flex: 1, minWidth: 0 }}
                            />
                          </div>
                        </td>
                        <td>
                          <input
                            type="number"
                            min="1"
                            max="20"
                            value={row.numberOfGuests}
                            onChange={(e) => updateBulkRow(idx, 'numberOfGuests', parseInt(e.target.value) || 1)}
                            style={{ width: '100%' }}
                          />
                        </td>
                        <td>
                          <select value={row.side} onChange={(e) => updateBulkRow(idx, 'side', e.target.value)} style={{ width: '100%' }}>
                            <option value="חתן">חתן</option>
                            <option value="כלה">כלה</option>
                          </select>
                        </td>
                        <td>
                          <select value={row.status} onChange={(e) => updateBulkRow(idx, 'status', e.target.value)} style={{ width: '100%' }}>
                            <option value="ממתין">ממתין</option>
                            <option value="מאושר">מאושר</option>
                            <option value="לא מגיע">לא מגיע</option>
                          </select>
                        </td>
                        <td>
                          <select value={row.language} onChange={(e) => updateBulkRow(idx, 'language', e.target.value)} style={{ width: '100%' }}>
                            <option value="he">🇮🇱 עברית</option>
                            <option value="en">🇬🇧 English</option>
                            <option value="it">🇮🇹 Italiano</option>
                          </select>
                        </td>
                        <td>
                          <select
                            value={row.category}
                            onChange={(e) => updateBulkRow(idx, 'category', e.target.value)}
                            style={{ width: '100%' }}
                          >
                            <option value="">ללא</option>
                            {CATEGORY_OPTIONS.map(c => (
                              <option key={c} value={c}>{c}</option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <input
                            type="text"
                            value={row.categoryDescription}
                            onChange={(e) => updateBulkRow(idx, 'categoryDescription', e.target.value)}
                            placeholder={row.category === 'אחר' ? 'תיאור' : '—'}
                            disabled={row.category !== 'אחר'}
                            style={{ width: '100%' }}
                          />
                        </td>
                        <td>
                          <button
                            type="button"
                            className="guest-action-btn delete"
                            onClick={() => removeBulkRow(idx)}
                            title="הסר שורה"
                          >
                            <HiOutlineTrash />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div style={{ display: 'flex', gap: 8, marginTop: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={bulkRowsToAdd}
                    onChange={(e) => setBulkRowsToAdd(e.target.value)}
                    style={{ width: 70, padding: '8px 10px', textAlign: 'center' }}
                    title="כמה שורות להוסיף"
                  />
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => addBulkRows(bulkRowsToAdd)}
                  >
                    <HiOutlinePlus /> הוסף {parseInt(bulkRowsToAdd, 10) || 1} שורות
                  </button>
                </div>
                <button type="button" className="btn btn-outline" onClick={addBulkRow}>
                  <HiOutlinePlus /> שורה בודדת
                </button>
                {bulkRows.some(r => !r.fullName.trim()) && (
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ color: '#dc2626', borderColor: '#dc2626' }}
                    onClick={removeEmptyBulkRows}
                    title="הסרת כל השורות הריקות"
                  >
                    <HiOutlineTrash /> מחק {bulkRows.filter(r => !r.fullName.trim()).length} שורות ריקות
                  </button>
                )}
                <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  סה"כ {bulkRows.filter(r => r.fullName.trim()).length} מוזמנים מלאים מתוך {bulkRows.length} שורות
                </span>
              </div>

              {bulkResult && (
                <div style={{
                  padding: '12px 16px',
                  borderRadius: 8,
                  fontSize: 13,
                  marginTop: 12,
                  background: bulkResult.type === 'success' ? '#f0fdf4' : bulkResult.type === 'warning' ? '#fffbeb' : '#fef2f2',
                  color: bulkResult.type === 'success' ? '#16a34a' : bulkResult.type === 'warning' ? '#b45309' : '#dc2626',
                  border: `1px solid ${bulkResult.type === 'success' ? '#16a34a' : bulkResult.type === 'warning' ? '#f59e0b' : '#dc2626'}`,
                }}>
                  <div style={{ fontWeight: 600, marginBottom: bulkResult.skipped?.length ? 8 : 0 }}>
                    {bulkResult.text}
                  </div>
                  {bulkResult.skipped?.length > 0 && (
                    <ul style={{ margin: 0, paddingInlineStart: 20, maxHeight: 160, overflowY: 'auto' }}>
                      {bulkResult.skipped.map((s, i) => (
                        <li key={i} style={{ marginBottom: 4 }}>
                          {s.row ? <strong>שורה {s.row}: </strong> : null}
                          {s.fullName ? <span>{s.fullName}</span> : null}
                          {s.phone ? <span style={{ color: 'var(--text-secondary)' }}> ({s.phone})</span> : null}
                          {' — '}
                          <span>{s.reason}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button
                className="btn btn-primary"
                onClick={handleBulkSubmit}
                disabled={bulkSaving || bulkRows.every(r => !r.fullName.trim())}
              >
                {bulkSaving ? 'שומר...' : <><HiOutlinePlus /> הוסף את כולם</>}
              </button>
              <button type="button" className="btn btn-outline" onClick={() => setShowBulkModal(false)}>
                סגור
              </button>
            </div>
          </div>
        </div>
      )}

      {showQrModal && (
        <div className="modal-overlay" onClick={() => setShowQrModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 400 }}>
            <div className="modal-header">
              <h3><HiOutlineQrCode style={{ verticalAlign: 'middle', marginLeft: 6 }} /> חיבור WhatsApp</h3>
              <button className="modal-close" onClick={() => setShowQrModal(false)}>
                <HiOutlineXMark />
              </button>
            </div>
            <div className="modal-body" style={{ textAlign: 'center' }}>
              {waConnected ? (
                <div className="wa-connected-box">
                  <div style={{ fontSize: 48, marginBottom: 12 }}>✅</div>
                  <h3 style={{ color: '#16a34a', marginBottom: 4 }}>WhatsApp מחובר!</h3>
                  <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 16 }}>אתה מוכן לשלוח הודעות</p>
                  <button
                    className="btn btn-danger"
                    onClick={disconnectWhatsApp}
                  >
                    התנתק מ-WhatsApp
                  </button>
                </div>
              ) : waAuthenticated ? (
                <div style={{ padding: '40px 0' }}>
                  <div style={{ fontSize: 44, marginBottom: 12 }}>🔄</div>
                  <h3 style={{ color: 'var(--primary, #c9a27a)', marginBottom: 6 }}>מתחבר...</h3>
                  <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>הטלפון זוהה — ממתין לסיום הסנכרון</p>
                  <p style={{ color: 'var(--text-secondary)', fontSize: 12, marginTop: 6 }}>(עשוי לקחת עד כדקה)</p>
                </div>
              ) : qrLoading ? (
                <p style={{ padding: '40px 0', color: 'var(--text-secondary)' }}>טוען QR Code...</p>
              ) : qrCode ? (
                <div>
                  <p style={{ marginBottom: 16, fontSize: 13, color: 'var(--text-secondary)' }}>סרוק את הקוד עם אפליקציית WhatsApp בנייד</p>
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(qrCode)}`}
                    alt="WhatsApp QR Code"
                    style={{ width: 250, height: 250, borderRadius: 12, border: '2px solid var(--border-light)' }}
                  />
                  <p style={{ marginTop: 12, fontSize: 12, color: 'var(--text-secondary)' }}>ממתין לחיבור אוטומטי...</p>
                </div>
              ) : (
                <div style={{ padding: '40px 0' }}>
                  <p style={{ color: 'var(--text-secondary)', marginBottom: 8 }}>אין QR Code זמין</p>
                  <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>וודא שהשרת רץ ונסה שוב</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {showBulkEditModal && (
        <div className="modal-overlay" onClick={() => !bulkEditSaving && setShowBulkEditModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 540 }}>
            <div className="modal-header">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <HiOutlinePencilSquare /> עריכה מרובה ({selectedIds.size} מוזמנים)
              </h3>
              <button className="modal-close" onClick={() => !bulkEditSaving && setShowBulkEditModal(false)}>
                <HiOutlineXMark />
              </button>
            </div>
            <div className="modal-body">
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 14, padding: '10px 12px', background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: 8 }}>
                סמן רק את השדות שברצונך לעדכן. שדות לא מסומנים יישארו ללא שינוי.
              </div>

              {/* Side */}
              <div style={{ marginBottom: 12, padding: 12, border: `1px solid ${bulkEditFields.side.enabled ? 'var(--primary, #c9a27a)' : 'var(--border-light, #e5e7eb)'}`, borderRadius: 10, background: bulkEditFields.side.enabled ? '#fef7ef' : 'transparent' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={bulkEditFields.side.enabled}
                    onChange={(e) => setBulkEditFields(prev => ({ ...prev, side: { ...prev.side, enabled: e.target.checked } }))}
                  />
                  צד
                </label>
                {bulkEditFields.side.enabled && (
                  <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    {['חתן', 'כלה'].map(s => (
                      <button
                        key={s}
                        type="button"
                        className={`filter-btn ${bulkEditFields.side.value === s ? 'active' : ''}`}
                        onClick={() => setBulkEditFields(prev => ({ ...prev, side: { ...prev.side, value: s } }))}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Status */}
              <div style={{ marginBottom: 12, padding: 12, border: `1px solid ${bulkEditFields.status.enabled ? 'var(--primary, #c9a27a)' : 'var(--border-light, #e5e7eb)'}`, borderRadius: 10, background: bulkEditFields.status.enabled ? '#fef7ef' : 'transparent' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={bulkEditFields.status.enabled}
                    onChange={(e) => setBulkEditFields(prev => ({ ...prev, status: { ...prev.status, enabled: e.target.checked } }))}
                  />
                  סטטוס
                </label>
                {bulkEditFields.status.enabled && (
                  <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    {['ממתין', 'מאושר', 'לא מגיע'].map(s => (
                      <button
                        key={s}
                        type="button"
                        className={`filter-btn ${bulkEditFields.status.value === s ? 'active' : ''}`}
                        onClick={() => setBulkEditFields(prev => ({ ...prev, status: { ...prev.status, value: s } }))}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Language */}
              <div style={{ marginBottom: 12, padding: 12, border: `1px solid ${bulkEditFields.language.enabled ? 'var(--primary, #c9a27a)' : 'var(--border-light, #e5e7eb)'}`, borderRadius: 10, background: bulkEditFields.language.enabled ? '#fef7ef' : 'transparent' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={bulkEditFields.language.enabled}
                    onChange={(e) => setBulkEditFields(prev => ({ ...prev, language: { ...prev.language, enabled: e.target.checked } }))}
                  />
                  שפה
                </label>
                {bulkEditFields.language.enabled && (
                  <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    {[{ v: 'he', l: '🇮🇱 עברית' }, { v: 'en', l: '🇬🇧 English' }, { v: 'it', l: '🇮🇹 Italiano' }].map(o => (
                      <button
                        key={o.v}
                        type="button"
                        className={`filter-btn ${bulkEditFields.language.value === o.v ? 'active' : ''}`}
                        onClick={() => setBulkEditFields(prev => ({ ...prev, language: { ...prev.language, value: o.v } }))}
                      >
                        {o.l}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Category */}
              <div style={{ marginBottom: 12, padding: 12, border: `1px solid ${bulkEditFields.category.enabled ? 'var(--primary, #c9a27a)' : 'var(--border-light, #e5e7eb)'}`, borderRadius: 10, background: bulkEditFields.category.enabled ? '#fef7ef' : 'transparent' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={bulkEditFields.category.enabled}
                    onChange={(e) => setBulkEditFields(prev => ({ ...prev, category: { ...prev.category, enabled: e.target.checked } }))}
                  />
                  תיאור / שיוך
                </label>
                {bulkEditFields.category.enabled && (
                  <>
                    <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className={`filter-btn ${bulkEditFields.category.value === '' ? 'active' : ''}`}
                        onClick={() => setBulkEditFields(prev => ({ ...prev, category: { ...prev.category, value: '', description: '' } }))}
                      >
                        ללא
                      </button>
                      {CATEGORY_OPTIONS.map(c => {
                        const col = categoryColors[c];
                        const active = bulkEditFields.category.value === c;
                        return (
                          <button
                            key={c}
                            type="button"
                            className="filter-btn"
                            style={{
                              background: active ? col.color : col.bg,
                              color: active ? '#fff' : col.color,
                              borderColor: col.border,
                              fontWeight: active ? 600 : 500,
                            }}
                            onClick={() => setBulkEditFields(prev => ({ ...prev, category: { ...prev.category, value: c } }))}
                          >
                            {c}
                          </button>
                        );
                      })}
                    </div>
                    {bulkEditFields.category.value === 'אחר' && (
                      <input
                        type="text"
                        value={bulkEditFields.category.description}
                        onChange={(e) => setBulkEditFields(prev => ({ ...prev, category: { ...prev.category, description: e.target.value } }))}
                        placeholder="תיאור חופשי (למשל: שכנים)"
                        style={{ width: '100%', marginTop: 10, padding: '8px 12px', border: '1px solid var(--border-light, #e5e7eb)', borderRadius: 8 }}
                      />
                    )}
                  </>
                )}
              </div>
            </div>
            <div className="modal-footer">
              <button
                className="btn btn-primary"
                onClick={executeBulkEdit}
                disabled={bulkEditSaving}
              >
                <HiOutlinePencilSquare /> {bulkEditSaving ? 'שומר...' : `עדכן ${selectedIds.size} מוזמנים`}
              </button>
              <button type="button" className="btn btn-outline" onClick={() => setShowBulkEditModal(false)} disabled={bulkEditSaving}>
                ביטול
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteModal && (
        <div className="modal-overlay" onClick={() => setDeleteModal(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
            <div className="modal-header" style={{ borderBottomColor: '#fecaca' }}>
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#dc2626' }}>
                <HiOutlineTrash /> {deleteModal.mode === 'all' ? 'מחיקת כל המוזמנים' : 'מחיקת מוזמנים נבחרים'}
              </h3>
              <button className="modal-close" onClick={() => setDeleteModal(null)}>
                <HiOutlineXMark />
              </button>
            </div>
            <div className="modal-body">
              <div style={{
                padding: '14px 16px',
                background: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: 10,
                marginBottom: 14,
                display: 'flex',
                gap: 10,
                alignItems: 'flex-start',
              }}>
                <div style={{
                  width: 36, height: 36, borderRadius: '50%',
                  background: '#fee2e2', color: '#dc2626',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexShrink: 0, fontSize: 20,
                }}>⚠️</div>
                <div style={{ fontSize: 13, color: '#991b1b', lineHeight: 1.6 }}>
                  {deleteModal.mode === 'all' ? (
                    <>
                      פעולה זו תמחק <strong>את כל {guests.length} המוזמנים</strong> באופן בלתי הפיך.<br />
                      לאישור הקלד למטה: <strong>מחק הכל</strong>
                    </>
                  ) : (
                    <>
                      האם אתה בטוח שברצונך למחוק <strong>{selectedIds.size} מוזמנים נבחרים</strong>?<br />
                      לא ניתן לבטל פעולה זו.
                    </>
                  )}
                </div>
              </div>

              {deleteModal.mode === 'all' && (
                <div className="form-group">
                  <input
                    type="text"
                    autoFocus
                    value={deleteModal.typed}
                    onChange={(e) => setDeleteModal({ ...deleteModal, typed: e.target.value })}
                    placeholder='הקלד "מחק הכל" כאישור'
                    style={{ width: '100%', borderColor: '#fca5a5' }}
                  />
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button
                className="btn btn-primary"
                style={{ background: '#dc2626', borderColor: '#dc2626' }}
                onClick={executeDelete}
                disabled={deleteModal.mode === 'all' && deleteModal.typed !== 'מחק הכל'}
              >
                <HiOutlineTrash /> {deleteModal.mode === 'all' ? 'מחק את כולם' : `מחק ${selectedIds.size}`}
              </button>
              <button type="button" className="btn btn-outline" onClick={() => setDeleteModal(null)}>
                ביטול
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default GuestList;
