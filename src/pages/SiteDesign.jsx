import { useState, useEffect, useRef } from 'react';
import { HiOutlineSparkles, HiOutlineClock, HiOutlineMapPin, HiOutlineHeart, HiOutlineArrowPath, HiOutlinePhoto, HiOutlineArrowUpTray, HiOutlineTrash } from 'react-icons/hi2';
import axios from 'axios';
import '../style/sitedesign.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';
const API = `${API_URL}/site-config`;
const BACKEND = API_URL;

const SECTIONS = {
  hero: {
    label: 'כותרת ראשית (Hero)',
    icon: <HiOutlineSparkles />,
    fields: ['groomName', 'brideName', 'heroSubtitle', 'weddingDate', 'weddingDay', 'weddingDateISO'],
  },
  event: {
    label: 'פרטי האירוע',
    icon: <HiOutlineClock />,
    fields: ['receptionTime', 'receptionTitle', 'receptionDesc', 'ceremonyTime', 'ceremonyTitle', 'ceremonyDesc', 'partyTime', 'partyTitle', 'partyDesc'],
  },
  venue: {
    label: 'מקום האירוע',
    icon: <HiOutlineMapPin />,
    fields: ['venueName', 'venueAddress', 'venueMapUrl'],
  },
  footer: {
    label: 'פוטר והורים',
    icon: <HiOutlineHeart />,
    fields: ['footerText', 'hashtag', 'groomParents', 'brideParents'],
  },
  splash: {
    label: 'מסך פתיחה (Splash)',
    icon: <HiOutlinePhoto />,
    fields: ['splashEnabled', 'splashDuration', 'splashAnimation', 'splashConfetti', 'splashFireworks'],
  },
};

const DEFAULTS = {
  groomName: "טל ג׳מיל",
  brideName: "רבקה די פורטו",
  heroSubtitle: "בשעה טובה ומוצלחת",
  weddingDate: "31.05.2026",
  weddingDay: "יום ראשון | ט״ו בסיון תשפ״ו",
  weddingDateISO: "2026-05-31T18:00:00",
  receptionTime: "18:00",
  receptionTitle: "קבלת פנים",
  receptionDesc: "קוקטייל וכיבוד קל",
  ceremonyTime: "19:30",
  ceremonyTitle: "חופה",
  ceremonyDesc: "טקס חופה וקידושין",
  partyTime: "20:00",
  partyTitle: "מסיבה",
  partyDesc: "ארוחה, ריקודים וחגיגות",
  venueName: "וואלי - אולם אירועים וכנסים בשרון",
  venueAddress: "כפר סבא",
  venueMapUrl: "https://www.google.com/maps/place/%D7%95%D7%95%D7%90%D7%9C%D7%99+-+%D7%90%D7%95%D7%9C%D7%9D+%D7%90%D7%99%D7%A8%D7%95%D7%A2%D7%99%D7%9D+%D7%95%D7%9B%D7%A0%D7%A1%D7%99%D7%9D+%D7%91%D7%A9%D7%A8%D7%95%D7%9F%E2%80%AD/@32.1882984,34.9553532,17z",
  footerText: "נשמח לראותכם חוגגים איתנו",
  hashtag: "#טלורבקה2026",
  groomParents: "יהורם וטוני",
  brideParents: "צ׳זרה ודפנה",
  splashEnabled: false,
  splashDuration: 3,
  splashAnimation: "curtain",
  splashConfetti: true,
  splashFireworks: false,
};

const TRANSLATABLE_FIELDS = ['groomName', 'brideName', 'heroSubtitle', 'weddingDay', 'receptionTitle', 'receptionDesc', 'ceremonyTitle', 'ceremonyDesc', 'partyTitle', 'partyDesc', 'venueName', 'venueAddress', 'footerText', 'groomParents', 'brideParents'];

const TRANSLATION_DEFAULTS = {
  en: {
    groomName: 'Tal Jamil',
    brideName: 'Rebecca Di Porto',
    heroSubtitle: 'With great joy and happiness',
    weddingDay: 'Sunday | May 31st, 2026',
    receptionTitle: 'Reception',
    receptionDesc: 'Cocktails & appetizers',
    ceremonyTitle: 'Ceremony',
    ceremonyDesc: 'Wedding ceremony',
    partyTitle: 'Party',
    partyDesc: 'Dinner, dancing & celebration',
    venueName: 'Wally - Events Hall in Sharon',
    venueAddress: 'Kfar Saba',
    footerText: "We can't wait to celebrate with you",
    groomParents: 'Yoram & Toni',
    brideParents: 'Cesare & Dafne',
  },
  it: {
    groomName: 'Tal Jamil',
    brideName: 'Rebecca Di Porto',
    heroSubtitle: 'Con grande gioia e felicità',
    weddingDay: 'Domenica | 31 maggio 2026',
    receptionTitle: 'Ricevimento',
    receptionDesc: 'Cocktail e stuzzichini',
    ceremonyTitle: 'Cerimonia',
    ceremonyDesc: 'Cerimonia nuziale',
    partyTitle: 'Festa',
    partyDesc: 'Cena, balli e festeggiamenti',
    venueName: 'Wally - Sala eventi a Sharon',
    venueAddress: 'Kfar Saba',
    footerText: "Non vediamo l'ora di festeggiare con voi",
    groomParents: 'Yoram e Toni',
    brideParents: 'Cesare e Dafne',
  },
};

const LABELS = {
  he: {
    heroTitle: 'כותרת ראשית (Hero)',
    groomName: 'שם החתן',
    brideName: 'שם הכלה',
    heroSubtitle: 'כותרת משנה',
    weddingDate: 'תאריך (תצוגה)',
    weddingDay: 'יום ותאריך עברי',
    weddingDateISO: 'תאריך ISO (לספירה לאחור)',
    eventTitle: 'פרטי האירוע',
    receptionTime: 'שעת קבלת פנים',
    receptionTitle: 'כותרת קבלת פנים',
    receptionDesc: 'תיאור קבלת פנים',
    ceremonyTime: 'שעת חופה',
    ceremonyTitle: 'כותרת חופה',
    ceremonyDesc: 'תיאור חופה',
    partyTime: 'שעת מסיבה',
    partyTitle: 'כותרת מסיבה',
    partyDesc: 'תיאור מסיבה',
    venueTitle: 'מקום האירוע',
    venueName: 'שם האולם',
    venueAddress: 'כתובת',
    venueMapUrl: 'קישור למפה (Google Maps)',
    footerTitle: 'פוטר והורים',
    footerText: 'טקסט פוטר',
    hashtag: 'האשטאג',
    groomParents: 'הורי החתן',
    brideParents: 'הורי הכלה',
  },
  en: {
    heroTitle: 'Main Title (Hero)',
    groomName: 'Groom Name',
    brideName: 'Bride Name',
    heroSubtitle: 'Subtitle',
    weddingDay: 'Day & Date',
    eventTitle: 'Event Details',
    receptionTitle: 'Reception Title',
    receptionDesc: 'Reception Description',
    ceremonyTitle: 'Ceremony Title',
    ceremonyDesc: 'Ceremony Description',
    partyTitle: 'Party Title',
    partyDesc: 'Party Description',
    venueTitle: 'Venue',
    venueName: 'Venue Name',
    venueAddress: 'Address',
    footerTitle: 'Footer & Parents',
    footerText: 'Footer Text',
    groomParents: "Groom's Parents",
    brideParents: "Bride's Parents",
  },
  it: {
    heroTitle: 'Titolo Principale (Hero)',
    groomName: 'Nome dello Sposo',
    brideName: 'Nome della Sposa',
    heroSubtitle: 'Sottotitolo',
    weddingDay: 'Giorno e Data',
    eventTitle: "Dettagli dell'evento",
    receptionTitle: 'Titolo Ricevimento',
    receptionDesc: 'Descrizione Ricevimento',
    ceremonyTitle: 'Titolo Cerimonia',
    ceremonyDesc: 'Descrizione Cerimonia',
    partyTitle: 'Titolo Festa',
    partyDesc: 'Descrizione Festa',
    venueTitle: 'Luogo',
    venueName: 'Nome della Sala',
    venueAddress: 'Indirizzo',
    footerTitle: 'Footer e Genitori',
    footerText: 'Testo Footer',
    groomParents: 'Genitori dello Sposo',
    brideParents: 'Genitori della Sposa',
  },
};

function SiteDesign() {
  const [config, setConfig] = useState(null);
  const [savedConfig, setSavedConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [savingSection, setSavingSection] = useState(null);
  const [message, setMessage] = useState(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);
  const [editLang, setEditLang] = useState('he');
  const L = LABELS[editLang] || LABELS.he;

  useEffect(() => {
    fetchConfig();
  }, []);

  const fetchConfig = async () => {
    try {
      const { data } = await axios.get(API);
      setConfig(data);
      setSavedConfig(data);
    } catch (err) {
      setMessage({ type: 'error', text: 'שגיאה בטעינת ההגדרות' });
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (field, value) => {
    setConfig(prev => ({ ...prev, [field]: value }));
  };

  const getVal = (field) => {
    if (editLang === 'he') return config?.[field] || DEFAULTS[field] || '';
    return config?.translations?.[editLang]?.[field] || TRANSLATION_DEFAULTS[editLang]?.[field] || '';
  };

  const setVal = (field, value) => {
    if (editLang === 'he') {
      handleChange(field, value);
    } else {
      setConfig(prev => ({
        ...prev,
        translations: {
          ...prev.translations,
          [editLang]: {
            ...(prev.translations?.[editLang] || {}),
            [field]: value
          }
        }
      }));
    }
  };

  const isSectionDirty = (sectionKey) => {
    if (!config || !savedConfig) return false;
    if (SECTIONS[sectionKey].fields.some(f => config[f] !== savedConfig[f])) return true;
    const transFields = SECTIONS[sectionKey].fields.filter(f => TRANSLATABLE_FIELDS.includes(f));
    for (const lang of ['en', 'it']) {
      for (const f of transFields) {
        if ((config.translations?.[lang]?.[f] || '') !== (savedConfig.translations?.[lang]?.[f] || '')) return true;
      }
    }
    return false;
  };

  const handleSaveSection = async (sectionKey) => {
    setSavingSection(sectionKey);
    setMessage(null);
    try {
      const body = {};
      SECTIONS[sectionKey].fields.forEach(f => {
        body[f] = config[f] !== undefined && config[f] !== null ? config[f] : DEFAULTS[f];
      });
      body.translations = config.translations || { en: {}, it: {} };
      const { data } = await axios.put(API, body);
      setConfig(data);
      setSavedConfig(data);
      setMessage({ type: 'success', text: `${SECTIONS[sectionKey].label} — נשמר בהצלחה ✓` });
    } catch (err) {
      setMessage({ type: 'error', text: 'שגיאה בשמירה' });
    } finally {
      setSavingSection(null);
    }
  };

  const handleResetSection = (sectionKey) => {
    setConfig(prev => {
      const updated = { ...prev };
      SECTIONS[sectionKey].fields.forEach(f => { updated[f] = savedConfig[f]; });
      const transFields = SECTIONS[sectionKey].fields.filter(f => TRANSLATABLE_FIELDS.includes(f));
      if (transFields.length > 0) {
        updated.translations = JSON.parse(JSON.stringify(prev.translations || { en: {}, it: {} }));
        for (const lang of ['en', 'it']) {
          if (!updated.translations[lang]) updated.translations[lang] = {};
          transFields.forEach(f => {
            updated.translations[lang][f] = savedConfig.translations?.[lang]?.[f] || '';
          });
        }
      }
      return updated;
    });
    setMessage({ type: 'success', text: `${SECTIONS[sectionKey].label} — השינויים בוטלו` });
  };

  const handleResetDefaults = async (sectionKey) => {
    if (!window.confirm(`לאפס את "${SECTIONS[sectionKey].label}" לברירת מחדל?`)) return;
    setSavingSection(sectionKey);
    setMessage(null);
    try {
      const body = {};
      SECTIONS[sectionKey].fields.forEach(f => { body[f] = DEFAULTS[f]; });
      const transFields = SECTIONS[sectionKey].fields.filter(f => TRANSLATABLE_FIELDS.includes(f));
      if (transFields.length > 0) {
        const trans = JSON.parse(JSON.stringify(config.translations || { en: {}, it: {} }));
        for (const lang of ['en', 'it']) {
          if (trans[lang]) transFields.forEach(f => { delete trans[lang][f]; });
        }
        body.translations = trans;
      }
      const { data } = await axios.put(API, body);
      setConfig(data);
      setSavedConfig(data);
      setMessage({ type: 'success', text: `${SECTIONS[sectionKey].label} — אופס לברירת מחדל ✓` });
    } catch (err) {
      setMessage({ type: 'error', text: 'שגיאה באיפוס' });
    } finally {
      setSavingSection(null);
    }
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    setMessage(null);
    try {
      const formData = new FormData();
      formData.append('image', file);
      const { data } = await axios.post(`${API}/upload-splash`, formData);
      setConfig(prev => ({ ...prev, splashImageUrl: data.imageUrl, splashEnabled: true }));
      setSavedConfig(prev => ({ ...prev, splashImageUrl: data.imageUrl, splashEnabled: true }));
      // הפעלה אוטומטית של הספלאש כשמעלים תמונה
      await axios.put(API, { splashEnabled: true });
      setMessage({ type: 'success', text: 'התמונה הועלתה והספלאש הופעל ✓' });
    } catch (err) {
      setMessage({ type: 'error', text: 'שגיאה בהעלאת התמונה' });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveImage = async () => {
    try {
      const { data } = await axios.put(API, { splashImageUrl: '' });
      setConfig(data);
      setSavedConfig(data);
      setMessage({ type: 'success', text: 'התמונה הוסרה' });
    } catch (err) {
      setMessage({ type: 'error', text: 'שגיאה בהסרת התמונה' });
    }
  };

  if (loading) return <div className="loading-state">טוען הגדרות...</div>;
  if (!config) return <div className="error-state">לא ניתן לטעון הגדרות</div>;

  const sectionActions = (sectionKey) => {
    const dirty = isSectionDirty(sectionKey);
    const isSaving = savingSection === sectionKey;
    return (
      <div className="section-actions">
        <button className="btn btn-primary btn-sm" onClick={() => handleSaveSection(sectionKey)} disabled={!dirty || isSaving}>
          {isSaving ? 'שומר...' : 'שמירה'}
        </button>
        <button className="btn btn-outline btn-sm" onClick={() => handleResetSection(sectionKey)} disabled={!dirty || isSaving}>
          ביטול שינויים
        </button>
        <button className="btn btn-ghost btn-sm" onClick={() => handleResetDefaults(sectionKey)} disabled={isSaving}>
          <HiOutlineArrowPath />
          ברירת מחדל
        </button>
      </div>
    );
  };

  return (
    <div>
      <div className="page-header">
        <h1>תוכן האתר</h1>
        <p>עריכת תוכן אתר ההזמנה — השינויים יופיעו באתר ההזמנה לאחר שמירה</p>
      </div>

      {message && (
        <div className={`site-message ${message.type}`}>{message.text}</div>
      )}

      <div className="lang-tabs">
        {[
          { id: 'he', label: 'עברית' },
          { id: 'en', label: 'English' },
          { id: 'it', label: 'Italiano' },
        ].map(l => (
          <button
            key={l.id}
            className={`lang-tab ${editLang === l.id ? 'active' : ''}`}
            onClick={() => setEditLang(l.id)}
          >
            {l.label}
          </button>
        ))}
      </div>
      {editLang !== 'he' && (
        <p className="lang-hint">
          {editLang === 'en'
            ? 'Edit the English content — fields that don\'t need translation (times, links, hashtag) are hidden'
            : 'Modifica il contenuto in italiano — i campi che non necessitano traduzione (orari, link, hashtag) sono nascosti'}
        </p>
      )}

      {/* Hero Section */}
      <div className="card design-card">
        <h3>
          <span className="icon"><HiOutlineSparkles /></span>
          {L.heroTitle}
        </h3>
        <div className="form-grid">
          <div className="form-group">
            <label>{L.groomName}</label>
            <input type="text" value={getVal('groomName')} onChange={e => setVal('groomName', e.target.value)} placeholder={editLang !== 'he' ? config.groomName : ''} />
          </div>
          <div className="form-group">
            <label>{L.brideName}</label>
            <input type="text" value={getVal('brideName')} onChange={e => setVal('brideName', e.target.value)} placeholder={editLang !== 'he' ? config.brideName : ''} />
          </div>
          <div className="form-group">
            <label>{L.heroSubtitle}</label>
            <input type="text" value={getVal('heroSubtitle')} onChange={e => setVal('heroSubtitle', e.target.value)} placeholder={editLang !== 'he' ? config.heroSubtitle : ''} />
          </div>
          {editLang === 'he' && (
          <div className="form-group">
            <label>{L.weddingDate}</label>
            <input type="text" value={config.weddingDate} onChange={e => handleChange('weddingDate', e.target.value)} />
          </div>
          )}
          <div className="form-group">
            <label>{L.weddingDay}</label>
            <input type="text" value={getVal('weddingDay')} onChange={e => setVal('weddingDay', e.target.value)} placeholder={editLang !== 'he' ? config.weddingDay : ''} />
          </div>
          {editLang === 'he' && (
          <div className="form-group">
            <label>{L.weddingDateISO}</label>
            <input type="text" value={config.weddingDateISO} onChange={e => handleChange('weddingDateISO', e.target.value)} placeholder="2026-05-31T18:00:00" />
          </div>
          )}
        </div>
        {sectionActions('hero')}
      </div>

      {/* Event Details */}
      <div className="card design-card">
        <h3>
          <span className="icon"><HiOutlineClock /></span>
          {L.eventTitle}
        </h3>
        <div className="form-grid">
          {editLang === 'he' && (
          <div className="form-group">
            <label>{L.receptionTime}</label>
            <input type="text" value={config.receptionTime} onChange={e => handleChange('receptionTime', e.target.value)} />
          </div>
          )}
          <div className="form-group">
            <label>{L.receptionTitle}</label>
            <input type="text" value={getVal('receptionTitle')} onChange={e => setVal('receptionTitle', e.target.value)} placeholder={editLang !== 'he' ? config.receptionTitle : ''} />
          </div>
          <div className="form-group">
            <label>{L.receptionDesc}</label>
            <input type="text" value={getVal('receptionDesc')} onChange={e => setVal('receptionDesc', e.target.value)} placeholder={editLang !== 'he' ? config.receptionDesc : ''} />
          </div>
          {editLang === 'he' && (
          <div className="form-group">
            <label>{L.ceremonyTime}</label>
            <input type="text" value={config.ceremonyTime} onChange={e => handleChange('ceremonyTime', e.target.value)} />
          </div>
          )}
          <div className="form-group">
            <label>{L.ceremonyTitle}</label>
            <input type="text" value={getVal('ceremonyTitle')} onChange={e => setVal('ceremonyTitle', e.target.value)} placeholder={editLang !== 'he' ? config.ceremonyTitle : ''} />
          </div>
          <div className="form-group">
            <label>{L.ceremonyDesc}</label>
            <input type="text" value={getVal('ceremonyDesc')} onChange={e => setVal('ceremonyDesc', e.target.value)} placeholder={editLang !== 'he' ? config.ceremonyDesc : ''} />
          </div>
          {editLang === 'he' && (
          <div className="form-group">
            <label>{L.partyTime}</label>
            <input type="text" value={config.partyTime} onChange={e => handleChange('partyTime', e.target.value)} />
          </div>
          )}
          <div className="form-group">
            <label>{L.partyTitle}</label>
            <input type="text" value={getVal('partyTitle')} onChange={e => setVal('partyTitle', e.target.value)} placeholder={editLang !== 'he' ? config.partyTitle : ''} />
          </div>
          <div className="form-group">
            <label>{L.partyDesc}</label>
            <input type="text" value={getVal('partyDesc')} onChange={e => setVal('partyDesc', e.target.value)} placeholder={editLang !== 'he' ? config.partyDesc : ''} />
          </div>
        </div>
        {sectionActions('event')}
      </div>

      {/* Venue */}
      <div className="card design-card">
        <h3>
          <span className="icon"><HiOutlineMapPin /></span>
          {L.venueTitle}
        </h3>
        <div className="form-grid">
          <div className="form-group full-width">
            <label>{L.venueName}</label>
            <input type="text" value={getVal('venueName')} onChange={e => setVal('venueName', e.target.value)} placeholder={editLang !== 'he' ? config.venueName : ''} />
          </div>
          <div className="form-group">
            <label>{L.venueAddress}</label>
            <input type="text" value={getVal('venueAddress')} onChange={e => setVal('venueAddress', e.target.value)} placeholder={editLang !== 'he' ? config.venueAddress : ''} />
          </div>
          {editLang === 'he' && (
          <div className="form-group full-width">
            <label>{L.venueMapUrl}</label>
            <input type="text" value={config.venueMapUrl} onChange={e => handleChange('venueMapUrl', e.target.value)} dir="ltr" />
          </div>
          )}
        </div>
        {sectionActions('venue')}
      </div>

      {/* Footer */}
      <div className="card design-card">
        <h3>
          <span className="icon"><HiOutlineHeart /></span>
          {L.footerTitle}
        </h3>
        <div className="form-grid">
          <div className="form-group full-width">
            <label>{L.footerText}</label>
            <input type="text" value={getVal('footerText')} onChange={e => setVal('footerText', e.target.value)} placeholder={editLang !== 'he' ? config.footerText : ''} />
          </div>
          {editLang === 'he' && (
          <div className="form-group">
            <label>{L.hashtag}</label>
            <input type="text" value={config.hashtag} onChange={e => handleChange('hashtag', e.target.value)} />
          </div>
          )}
          <div className="form-group">
            <label>{L.groomParents}</label>
            <input type="text" value={getVal('groomParents')} onChange={e => setVal('groomParents', e.target.value)} placeholder={editLang !== 'he' ? config.groomParents : ''} />
          </div>
          <div className="form-group">
            <label>{L.brideParents}</label>
            <input type="text" value={getVal('brideParents')} onChange={e => setVal('brideParents', e.target.value)} placeholder={editLang !== 'he' ? config.brideParents : ''} />
          </div>
        </div>
        {sectionActions('footer')}
      </div>

      {/* Splash Screen */}
      {editLang === 'he' && (
      <div className="card design-card">
        <h3>
          <span className="icon"><HiOutlinePhoto /></span>
          מסך פתיחה (Splash)
        </h3>

        <div className="form-grid">
          <div className="form-group">
            <label>הפעלת מסך פתיחה</label>
            <div className="toggle-wrapper">
              <button
                className={`toggle-btn ${config.splashEnabled ? 'active' : ''}`}
                onClick={() => handleChange('splashEnabled', !config.splashEnabled)}
              >
                {config.splashEnabled ? 'מופעל ✓' : 'כבוי'}
              </button>
            </div>
          </div>
          <div className="form-group">
            <label>משך תצוגה (שניות)</label>
            <div className="duration-control">
              <input
                type="range"
                min="1"
                max="10"
                step="0.5"
                value={config.splashDuration}
                onChange={e => handleChange('splashDuration', parseFloat(e.target.value))}
              />
              <span className="duration-value">{config.splashDuration} שניות</span>
            </div>
          </div>
          <div className="form-group">
            <label>סוג אנימציה</label>
            <div className="animation-options">
              {[
                { id: 'curtain', label: 'וילון', icon: '🎭' },
                { id: 'fade', label: 'דעיכה', icon: '✨' },
                { id: 'zoom', label: 'זום', icon: '🔍' },
                { id: 'slide', label: 'החלקה', icon: '➡️' },
                { id: 'blur', label: 'טשטוש', icon: '🌫️' },
                { id: 'flip', label: 'היפוך', icon: '🔄' },
                { id: 'split', label: 'פיצול', icon: '💠' },
                { id: 'spiral', label: 'ספירלה', icon: '🌀' },
              ].map(anim => (
                <button
                  key={anim.id}
                  className={`anim-option ${config.splashAnimation === anim.id ? 'active' : ''}`}
                  onClick={() => handleChange('splashAnimation', anim.id)}
                >
                  <span className="anim-icon">{anim.icon}</span>
                  <span>{anim.label}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="form-group">
            <label>קונפטי לאחר פתיחה</label>
            <div className="toggle-wrapper">
              <button
                className={`toggle-btn ${config.splashConfetti ? 'active' : ''}`}
                onClick={() => handleChange('splashConfetti', !config.splashConfetti)}
              >
                {config.splashConfetti ? '🎊 מופעל' : 'כבוי'}
              </button>
            </div>
          </div>
          <div className="form-group">
            <label>זיקוקים לאחר פתיחה</label>
            <div className="toggle-wrapper">
              <button
                className={`toggle-btn ${config.splashFireworks ? 'active' : ''}`}
                onClick={() => handleChange('splashFireworks', !config.splashFireworks)}
              >
                {config.splashFireworks ? '🎆 מופעל' : 'כבוי'}
              </button>
            </div>
          </div>
        </div>

        {/* Image Upload */}
        <div className="splash-image-section">
          <label>תמונת פתיחה</label>
          {config.splashImageUrl ? (
            <div className="splash-preview">
              <img src={`${BACKEND}${config.splashImageUrl}`} alt="splash" />
              <div className="splash-preview-actions">
                <button className="btn btn-outline btn-sm" onClick={() => fileInputRef.current?.click()}>
                  <HiOutlineArrowUpTray /> החלף תמונה
                </button>
                <button className="btn btn-ghost btn-sm" onClick={handleRemoveImage}>
                  <HiOutlineTrash /> הסר
                </button>
              </div>
            </div>
          ) : (
            <div className="splash-upload-area" onClick={() => fileInputRef.current?.click()}>
              <HiOutlineArrowUpTray className="upload-icon" />
              <p>{uploading ? 'מעלה...' : 'לחצו להעלאת תמונה'}</p>
              <span>JPG, PNG, GIF, WEBP — עד 5MB</span>
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleImageUpload}
            style={{ display: 'none' }}
          />
        </div>

        {sectionActions('splash')}
      </div>
      )}
    </div>
  );
}

export default SiteDesign;
