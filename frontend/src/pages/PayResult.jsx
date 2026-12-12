import { CheckCircle2, XCircle } from 'lucide-react';

/** Public landing pages Stripe redirects to after Checkout. */
export default function PayResult({ ok }) {
  const Icon = ok ? CheckCircle2 : XCircle;
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '2rem', textAlign: 'center' }}>
      <div>
        <Icon size={56} color={ok ? 'var(--success, #1a7f4b)' : 'var(--danger, #c62839)'} />
        <h1 style={{ margin: '1rem 0 0.5rem' }}>{ok ? 'Payment received' : 'Payment cancelled'}</h1>
        <p className="muted">{ok ? 'Thank you! Your gym will confirm your receipt shortly. You can close this page.' : 'No money was taken. You can use your payment link again, or pay at the front desk.'}</p>
      </div>
    </div>
  );
}
