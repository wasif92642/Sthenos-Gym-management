import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { X, Copy, MessageCircle, ExternalLink } from 'lucide-react';
import { paymentAPI } from '../services/api';
import { formatMoney } from '../utils/format';

/** Creates a Stripe payment link for one fee and lets staff copy it or send it on WhatsApp. */
export default function PayLinkModal({ fee, onClose }) {
  const [link, setLink] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    paymentAPI.createLink(fee.id).then((r) => setLink(r.data.data))
      .catch((err) => setError(err.response?.data?.message || 'Could not create the link.'));
  }, [fee.id]);

  return (
    <div className="modal-overlay" onMouseDown={onClose}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Online payment link</h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <p className="muted" style={{ marginBottom: '1rem' }}>{fee.name || fee.customer_name} · {formatMoney(fee.amount)}</p>
        {!link && !error && <div className="loading"><div className="spinner" /></div>}
        {error && <div className="strip strip-warning">{error}</div>}
        {link && (
          <>
            <input readOnly className="form-control" value={link.url} onFocus={(e) => e.target.select()} />
            <p className="muted" style={{ fontSize: 12, margin: '0.5rem 0 1rem' }}>Valid for about 24 hours. The fee is marked paid automatically once the payment succeeds.</p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn btn-primary btn-sm" onClick={() => { navigator.clipboard?.writeText(link.url); toast.success('Link copied'); }}><Copy size={14} /> Copy link</button>
              {link.whatsappUrl && <a className="btn btn-secondary btn-sm" href={link.whatsappUrl} target="_blank" rel="noreferrer"><MessageCircle size={14} /> Send on WhatsApp</a>}
              <a className="btn btn-ghost btn-sm" href={link.url} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Open</a>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
