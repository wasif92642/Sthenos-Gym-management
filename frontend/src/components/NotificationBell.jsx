import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { aiAPI } from '../services/api';
import { useI18n } from '../context/I18nContext';
import { timeAgo } from '../utils/format';

export default function NotificationBell() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const ref = useRef(null);

  const load = useCallback(async () => {
    try {
      const res = await aiAPI.notifications();
      setItems(res.data.data);
      setUnread(res.data.unread);
    } catch { /* silent: bell is non-critical */ }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 120000);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    const onClick = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const openItem = async (n) => {
    setOpen(false);
    if (!n.is_read) {
      setItems((list) => list.map((x) => (x.id === n.id ? { ...x, is_read: 1 } : x)));
      setUnread((u) => Math.max(0, u - 1));
      aiAPI.markNotificationRead(n.id).catch(() => {});
    }
    if (n.link) navigate(n.link);
  };

  const readAll = async () => {
    await aiAPI.markAllNotificationsRead().catch(() => {});
    setItems((list) => list.map((x) => ({ ...x, is_read: 1 })));
    setUnread(0);
  };

  return (
    <div className="notif-wrap" ref={ref}>
      <button
        className="btn btn-ghost btn-icon"
        onClick={() => { setOpen((o) => !o); if (!open) load(); }}
        aria-label={t('notif.title')}
        title={t('notif.title')}
      >
        <Bell size={18} />
        {unread > 0 && <span className="bell-dot">{unread > 9 ? '9+' : unread}</span>}
      </button>

      {open && (
        <div className="dropdown notif-panel">
          <div className="notif-head">
            <strong>{t('notif.title')}</strong>
            {unread > 0 && <button className="btn-link-sm" onClick={readAll}>{t('notif.markAll')}</button>}
          </div>
          <div className="notif-list">
            {items.length === 0 && <div className="notif-empty">{t('notif.empty')}</div>}
            {items.map((n) => (
              <button key={n.id} className={`notif-item ${n.is_read ? '' : 'unread'}`} onClick={() => openItem(n)}>
                <span className={`notif-dot ${n.severity}`} />
                <span>
                  <strong>{n.title}</strong>
                  {n.body && <p>{n.body}</p>}
                  <time>{timeAgo(n.created_at, lang)}</time>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
