import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { X, Snowflake, Play, Repeat } from 'lucide-react';
import { membershipAPI, settingsAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatMoney } from '../utils/format';

/** Freeze / resume / change plan buttons for the member detail header (admin roles). */
export default function MembershipActions({ customer, onChanged }) {
  const { admin } = useAuth();
  const [modal, setModal] = useState(null); // 'freeze' | 'plan'
  const [days, setDays] = useState(14);
  const [reason, setReason] = useState('');
  const [packages, setPackages] = useState([]);
  const [pkgId, setPkgId] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (modal === 'plan') settingsAPI.getPackages().then((r) => { setPackages(r.data.data); setPkgId(customer.package_type_id || ''); });
  }, [modal, customer.package_type_id]);

  if (!admin || !['super_admin', 'admin'].includes(admin.role)) return null;

  const run = async (fn, close = true) => {
    setBusy(true);
    try {
      const r = await fn();
      toast.success(r.data.message || 'Done');
      if (close) setModal(null);
      onChanged();
    } catch (err) { toast.error(err.response?.data?.message || 'Request failed.'); }
    finally { setBusy(false); }
  };

  const selected = packages.find((p) => String(p.id) === String(pkgId));

  return (
    <>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {customer.status === 'active' && <button className="btn btn-secondary btn-sm" onClick={() => setModal('freeze')}><Snowflake size={14} /> Freeze</button>}
        {customer.status === 'suspended' && <button className="btn btn-secondary btn-sm" onClick={() => run(() => membershipAPI.unfreeze(customer.id), false)}><Play size={14} /> Resume membership</button>}
        <button className="btn btn-secondary btn-sm" onClick={() => setModal('plan')}><Repeat size={14} /> Change plan</button>
      </div>

      {modal && (
        <div className="modal-overlay" onMouseDown={() => setModal(null)}>
          <form className="modal" onMouseDown={(e) => e.stopPropagation()} onSubmit={(e) => {
            e.preventDefault();
            if (modal === 'freeze') run(() => membershipAPI.freeze(customer.id, { days: Number(days), reason }));
            else run(() => membershipAPI.changePlan(customer.id, { package_type_id: pkgId }));
          }}>
            <div className="modal-header">
              <h2>{modal === 'freeze' ? 'Freeze membership' : 'Change plan'} — {customer.name}</h2>
              <button type="button" className="modal-close" onClick={() => setModal(null)} aria-label="Close"><X size={18} /></button>
            </div>
            {modal === 'freeze' ? (
              <>
                <div className="form-group">
                  <label>Freeze for (days, max 90)</label>
                  <input type="number" min={1} max={90} className="form-control" value={days} onChange={(e) => setDays(e.target.value)} required autoFocus />
                  <small>Fees falling due during the freeze are waived; amounts already overdue stay owed. The member is resumed automatically afterwards.</small>
                </div>
                <div className="form-group">
                  <label>Reason (optional)</label>
                  <input className="form-control" maxLength={255} value={reason} onChange={(e) => setReason(e.target.value)} />
                </div>
              </>
            ) : (
              <div className="form-group">
                <label>New package</label>
                <select className="form-control" value={pkgId} onChange={(e) => setPkgId(e.target.value)} required>
                  <option value="">Select…</option>
                  {packages.map((p) => <option key={p.id} value={p.id}>{p.name} — {formatMoney(p.default_monthly_fee)}</option>)}
                </select>
                {selected && <small>New monthly fee {formatMoney(selected.default_monthly_fee)}. It applies to upcoming unpaid fees; paid and overdue fees are unchanged.</small>}
              </div>
            )}
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setModal(null)}>Cancel</button>
              <button className="btn btn-primary" disabled={busy}>{modal === 'freeze' ? 'Freeze' : 'Change plan'}</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
