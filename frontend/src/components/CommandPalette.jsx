import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, User, CornerDownLeft } from 'lucide-react';
import { customerAPI } from '../services/api';
import { useI18n } from '../context/I18nContext';

export default function CommandPalette({ onClose, navItems, role }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [members, setMembers] = useState([]);
  const [index, setIndex] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const pages = useMemo(() => {
    const all = navItems.flatMap((g) => g.items).filter((i) => !i.roles || i.roles.includes(role));
    const q = query.trim().toLowerCase();
    return all
      .map((i) => ({ type: 'page', id: i.to, label: t(i.key), icon: i.icon, to: i.to }))
      .filter((i) => !q || i.label.toLowerCase().includes(q));
  }, [navItems, role, query, t]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) { setMembers([]); return undefined; }
    let alive = true;
    const timer = setTimeout(() => {
      customerAPI.getAll({ search: q })
        .then((res) => { if (alive) setMembers((res.data.data || []).slice(0, 6)); })
        .catch(() => {});
    }, 180);
    return () => { alive = false; clearTimeout(timer); };
  }, [query]);

  const results = useMemo(() => [
    ...members.map((m) => ({ type: 'member', id: `m${m.id}`, label: m.name, hint: m.customer_code, icon: User, to: `/customers/${m.id}` })),
    ...pages,
  ], [members, pages]);

  useEffect(() => { setIndex(0); }, [query, members.length]);

  const go = (item) => { if (item) { navigate(item.to); onClose(); } };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'ArrowDown') { e.preventDefault(); setIndex((i) => Math.min(i + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIndex((i) => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter') go(results[index]);
  };

  let lastType = null;
  return (
    <div className="modal-overlay palette-overlay" onMouseDown={onClose}>
      <div className="palette" onMouseDown={(e) => e.stopPropagation()} onKeyDown={onKeyDown} role="dialog" aria-label={t('search.placeholder')}>
        <div className="palette-input">
          <Search size={18} />
          <input ref={inputRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('search.placeholder')} />
          <kbd>Esc</kbd>
        </div>
        <div className="palette-list">
          {results.length === 0 && <div className="notif-empty">{t('search.empty')}</div>}
          {results.map((item, i) => {
            const header = item.type !== lastType ? (item.type === 'member' ? t('search.members') : t('search.pages')) : null;
            lastType = item.type;
            const Icon = item.icon;
            return (
              <div key={item.id}>
                {header && <div className="palette-section">{header}</div>}
                <button
                  className={`palette-item ${i === index ? 'active' : ''}`}
                  onMouseEnter={() => setIndex(i)}
                  onClick={() => go(item)}
                >
                  <Icon size={16} />
                  <span>{item.label}</span>
                  {item.hint && <small>{item.hint}</small>}
                </button>
              </div>
            );
          })}
        </div>
        <div className="palette-foot">
          <span><kbd>↑</kbd> <kbd>↓</kbd> {t('search.navigate')}</span>
          <span><CornerDownLeft size={11} style={{ verticalAlign: -1 }} /> {t('search.open')}</span>
        </div>
      </div>
    </div>
  );
}
