import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { ScrollText, Download, Upload, X } from 'lucide-react';
import { adminAPI } from '../services/api';
import { useI18n } from '../context/I18nContext';
import { EmptyState } from '../components/Shared';

const PAGE = 50;

export default function AuditLog() {
  const { t } = useI18n();
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [entities, setEntities] = useState([]);
  const [filters, setFilters] = useState({ entity: '', admin: '', from: '', to: '' });
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [restore, setRestore] = useState(null); // { name, data, counts }
  const [confirmText, setConfirmText] = useState('');
  const [restoring, setRestoring] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = { limit: PAGE, offset, ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) };
      const res = await adminAPI.audit(params);
      setRows(res.data.data); setTotal(res.data.total); setEntities(res.data.entities || []);
    } catch { toast.error('Failed to load the audit log.'); }
    finally { setLoading(false); }
  }, [filters, offset]);

  useEffect(() => { load(); }, [load]);

  const set = (k) => (e) => { setOffset(0); setFilters((f) => ({ ...f, [k]: e.target.value })); };

  const backup = async () => {
    try {
      const res = await adminAPI.backup();
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url; a.download = `sthenos-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click(); URL.revokeObjectURL(url);
      toast.success('Backup downloaded.');
      load();
    } catch { toast.error('Backup failed.'); }
  };

  const pickFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (data.app !== 'sthenos-gym' || !data.tables) throw new Error('not a backup');
        setConfirmText('');
        setRestore({ name: file.name, exportedAt: data.exportedAt, data, counts: Object.entries(data.tables).filter(([k, v]) => k !== 'staff' && Array.isArray(v)).map(([k, v]) => [k, v.length]) });
      } catch { toast.error('That file is not a STHENOS GYM backup.'); }
    };
    reader.readAsText(file);
  };

  const doRestore = async () => {
    setRestoring(true);
    try {
      const res = await adminAPI.restore(restore.data);
      toast.success(`Restored. Safety copy of the previous data: ${res.data.data.safetyBackup}`, { duration: 8000 });
      setRestore(null); load();
    } catch (err) { toast.error(err.response?.data?.message || 'Restore failed.'); }
    finally { setRestoring(false); }
  };

  return (
    <div>
      <div className="page-header">
        <h1><ScrollText size={20} /> {t('nav.audit')}</h1>
        <p>Who changed what, and when. Passwords and request bodies are never recorded.</p>
        <div className="page-actions">
          <button className="btn btn-secondary" onClick={backup}><Download size={15} /> Download full backup</button>
          <label className="btn btn-secondary" style={{ cursor: 'pointer' }}><Upload size={15} /> Restore from backup
            <input type="file" accept="application/json,.json" hidden onChange={pickFile} /></label>
        </div>
      </div>

      <div className="card" style={{ marginBottom: '1rem' }}>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <select className="form-control" style={{ maxWidth: 180 }} value={filters.entity} onChange={set('entity')}>
            <option value="">All areas</option>
            {entities.map((e) => <option key={e} value={e}>{e}</option>)}
          </select>
          <input className="form-control" style={{ maxWidth: 180 }} placeholder="User" value={filters.admin} onChange={set('admin')} />
          <input type="date" className="form-control" style={{ maxWidth: 170 }} value={filters.from} onChange={set('from')} />
          <input type="date" className="form-control" style={{ maxWidth: 170 }} value={filters.to} onChange={set('to')} />
        </div>
      </div>

      <div className="table-container">
        {loading ? <div className="loading"><div className="spinner" /></div> : rows.length === 0 ? (
          <EmptyState icon={ScrollText} message="No activity found" />
        ) : (
          <table>
            <thead><tr><th>Time</th><th>User</th><th>Action</th><th>Target</th><th>Status</th><th>IP</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{new Date(r.created_at).toLocaleString()}</td>
                  <td>{r.admin_username || '—'}</td>
                  <td><code>{r.action}</code></td>
                  <td>{r.entity_id ? `${r.entity} #${r.entity_id}` : r.entity || '—'}</td>
                  <td>{r.status || '—'}</td>
                  <td>{r.ip || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {restore && (
        <div className="modal-overlay" onMouseDown={() => !restoring && setRestore(null)}>
          <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
            <div className="modal-header"><h2>Restore from backup</h2>
              <button type="button" className="modal-close" onClick={() => setRestore(null)} aria-label="Close"><X size={18} /></button></div>
            <div className="strip strip-warning" style={{ marginBottom: 12 }}>
              This replaces ALL members, fees, attendance, expenses, classes, leads and settings with the contents of <b>{restore.name}</b>
              {restore.exportedAt && <> (exported {new Date(restore.exportedAt).toLocaleString()})</>}. Staff accounts are kept. A safety copy of the current data is saved on the server first.
            </div>
            <div className="muted" style={{ fontSize: 12, marginBottom: 12 }}>{restore.counts.map(([k, n]) => `${k}: ${n}`).join(' · ')}</div>
            <div className="form-group"><label>Type RESTORE to confirm</label>
              <input className="form-control" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoFocus /></div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setRestore(null)} disabled={restoring}>Cancel</button>
              <button className="btn btn-primary" disabled={confirmText !== 'RESTORE' || restoring} onClick={doRestore}>Restore data</button>
            </div>
          </div>
        </div>
      )}

      {total > PAGE && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem' }}>
          <span className="muted">{offset + 1}–{Math.min(offset + PAGE, total)} of {total}</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-secondary btn-sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>Previous</button>
            <button className="btn btn-secondary btn-sm" disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)}>Next</button>
          </div>
        </div>
      )}
    </div>
  );
}
