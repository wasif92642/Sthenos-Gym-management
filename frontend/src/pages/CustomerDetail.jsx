import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, User, FileText, CreditCard } from 'lucide-react';
import { customerAPI } from '../services/api';
import { LoadingSpinner, StatusBadge, formatCurrency, formatDate, CustomerAvatar } from '../components/Shared';
import { PaidReceiptActions } from '../components/AlertsAndPrint';
import toast from 'react-hot-toast';
import MembershipActions from '../components/MembershipActions';

export default function CustomerDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [customer, setCustomer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    customerAPI.getById(id)
      .then((res) => setCustomer(res.data.data))
      .catch(() => {
        toast.error('Customer not found');
        navigate('/customers');
      })
      .finally(() => setLoading(false));
  }, [id, navigate, tick]);

  if (loading) return <div className="page"><LoadingSpinner /></div>;
  if (!customer) return null;

  const customFields = customer.custom_fields
    ? (typeof customer.custom_fields === 'string' ? JSON.parse(customer.custom_fields) : customer.custom_fields)
    : {};

  return (
    <div className="page">
      <button className="btn btn-secondary btn-sm" onClick={() => navigate(-1)} style={{ marginBottom: '1rem' }}>
        <ArrowLeft size={16} /> Back
      </button>

      <div className="page-header">
        <h1>{customer.name}</h1>
        <p>{customer.customer_code} · <StatusBadge status={customer.status} /></p>
        <div className="page-actions"><MembershipActions customer={customer} onChanged={() => setTick((n) => n + 1)} /></div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem' }}>
        <div className="card">
          <h3 className="card-title" style={{ marginBottom: '1rem' }}>
            <User size={18} style={{ display: 'inline', marginRight: 8 }} />Customer Info
          </h3>

          <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
            <CustomerAvatar customer={customer} size={150} />
          </div>

          <div style={{ display: 'grid', gap: '0.75rem', fontSize: '0.875rem' }}>
            {[
              ['CNIC', customer.cnic],
              ['Phone', customer.phone],
              ['Email', customer.email || 'N/A'],
              ['Age', customer.age || 'N/A'],
              ['City', customer.city || 'N/A'],
              ['Address', customer.address || 'N/A'],
              ['Package', customer.package_type_name || 'N/A'],
              ['Monthly Fee', formatCurrency(customer.monthly_fee)],
              ['Registration', formatDate(customer.registration_date)],
              ['Fee Due Day', formatDate(customer.fee_submission_date || customer.registration_date)],
            ].map(([label, value]) => (
              <div key={label} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
                <span style={{ color: 'var(--text-secondary)' }}>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>

          {Object.keys(customFields).length > 0 && (
            <>
              <h4 style={{ marginTop: '1.25rem', marginBottom: '0.75rem', fontSize: '0.9375rem' }}>Custom Fields</h4>
              {Object.entries(customFields).map(([key, value]) => (
                <div key={key} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem', marginBottom: '0.5rem' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>{key}</span>
                  <span>{String(value)}</span>
                </div>
              ))}
            </>
          )}

          {customer.notes && (
            <div style={{ marginTop: '1rem', padding: '0.75rem', background: 'var(--bg-primary)', borderRadius: 'var(--radius-sm)', fontSize: '0.875rem' }}>
              <strong>Notes:</strong> {customer.notes}
            </div>
          )}
        </div>

        <div className="card">
          <h3 className="card-title" style={{ marginBottom: '1rem' }}>
            <FileText size={18} style={{ display: 'inline', marginRight: 8 }} />Registration PDF
          </h3>
          {customer.registration_pdf_path ? (
            <iframe
              src={`/uploads/${customer.registration_pdf_path}`}
              className="pdf-viewer"
              title="Registration PDF"
            />
          ) : (
            <p style={{ color: 'var(--text-secondary)' }}>No registration PDF available.</p>
          )}
        </div>
      </div>

      <div className="card" style={{ marginTop: '1.5rem' }}>
        <div className="card-header">
          <h3 className="card-title">
            <CreditCard size={18} style={{ display: 'inline', marginRight: 8 }} />Fee History
          </h3>
          <Link to="/fees" className="btn btn-sm btn-primary">Manage Fees</Link>
        </div>

        {customer.feeRecords?.length ? (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Month</th>
                  <th>Amount</th>
                  <th>Due Date</th>
                  <th>Status</th>
                  <th>Paid Date</th>
                  <th>Invoice</th>
                </tr>
              </thead>
              <tbody>
                {customer.feeRecords.map((fee) => (
                  <tr key={fee.id}>
                    <td>{formatDate(fee.fee_month)}</td>
                    <td>{formatCurrency(fee.amount)}</td>
                    <td>{formatDate(fee.due_date)}</td>
                    <td><StatusBadge status={fee.status} /></td>
                    <td>{fee.paid_date ? formatDate(fee.paid_date) : '—'}</td>
                    <td>
                      {fee.status === 'paid' ? (
                        <PaidReceiptActions fee={fee} customer={{ name: customer.name, customer_code: customer.customer_code, cnic: customer.cnic, phone: customer.phone }} />
                      ) : (
                        <Link to="/fees" className="btn btn-sm btn-success">Pay</Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p style={{ color: 'var(--text-secondary)' }}>No fee records yet.</p>
        )}
      </div>
    </div>
  );
}
