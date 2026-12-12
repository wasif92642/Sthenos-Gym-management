import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { UserPlus, Save } from 'lucide-react';
import { customerAPI, settingsAPI } from '../services/api';
import PhotoCapture from '../components/PhotoCapture';
import { formatMoney, currencySymbol } from '../utils/format';
import toast from 'react-hot-toast';

export default function RegisterCustomer() {
  const navigate = useNavigate();
  const [packages, setPackages] = useState([]);
  const [customFields, setCustomFields] = useState([]);
  const [photo, setPhoto] = useState(null);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    name: '', city: '', address: '', cnic: '', phone: '', email: '',
    age: '', package_type_id: '', registration_date: new Date().toISOString().split('T')[0],
    fee_submission_date: new Date().toISOString().split('T')[0],
    monthly_fee: '', notes: '', custom_fields: {},
  });

  useEffect(() => {
    Promise.all([
      settingsAPI.getPackages(),
      settingsAPI.getCustomFields(),
    ]).then(([pkgRes, fieldsRes]) => {
      setPackages(pkgRes.data.data);
      setCustomFields(fieldsRes.data.data);
    }).catch(() => toast.error('Failed to load form data'));
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));

    if (name === 'registration_date') {
      setForm((prev) => ({
        ...prev,
        registration_date: value,
        fee_submission_date: prev.fee_submission_date || value,
      }));
    }

    if (name === 'package_type_id') {
      const pkg = packages.find((p) => p.id === parseInt(value, 10));
      if (pkg) setForm((prev) => ({ ...prev, monthly_fee: pkg.default_monthly_fee }));
    }
  };

  const handleCustomFieldChange = (fieldName, value) => {
    setForm((prev) => ({
      ...prev,
      custom_fields: { ...prev.custom_fields, [fieldName]: value },
    }));
  };

  const renderCustomField = (field) => {
    const options = field.field_options
      ? (typeof field.field_options === 'string' ? JSON.parse(field.field_options) : field.field_options)
      : [];

    const commonProps = {
      className: 'form-control',
      value: form.custom_fields[field.field_name] || '',
      onChange: (e) => handleCustomFieldChange(field.field_name, e.target.value),
      required: field.is_required,
    };

    switch (field.field_type) {
      case 'textarea':
        return <textarea {...commonProps} rows={3} />;
      case 'select':
        return (
          <select {...commonProps}>
            <option value="">Select...</option>
            {options.map((opt) => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
        );
      case 'checkbox':
        return (
          <input
            type="checkbox"
            checked={!!form.custom_fields[field.field_name]}
            onChange={(e) => handleCustomFieldChange(field.field_name, e.target.checked)}
          />
        );
      default:
        return <input type={field.field_type || 'text'} {...commonProps} />;
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const formData = new FormData();
      Object.entries(form).forEach(([key, value]) => {
        if (key === 'custom_fields') {
          formData.append(key, JSON.stringify(value));
        } else if (value !== '' && value !== null) {
          formData.append(key, value);
        }
      });

      if (photo) formData.append('photo', photo);

      const pkg = packages.find((p) => p.id === parseInt(form.package_type_id, 10));
      if (pkg) formData.append('package_type_name', pkg.name);

      const res = await customerAPI.create(formData);
      toast.success('Customer registered successfully!');
      navigate(`/customers/${res.data.data.id}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <h1><UserPlus size={28} style={{ display: 'inline', marginRight: 8, verticalAlign: 'middle' }} />Register New Customer</h1>
        <p>Fill in customer details and capture photo</p>
      </div>

      <form onSubmit={handleSubmit} className="card">
        <h3 className="card-title" style={{ marginBottom: '1.25rem' }}>Personal Information</h3>
        <div className="form-row">
          <div className="form-group">
            <label>Full Name <span className="required">*</span></label>
            <input name="name" className="form-control" value={form.name} onChange={handleChange} required />
          </div>
          <div className="form-group">
            <label>CNIC <span className="required">*</span></label>
            <input name="cnic" className="form-control" value={form.cnic} onChange={handleChange} placeholder="12345-1234567-1" required />
          </div>
          <div className="form-group">
            <label>Phone <span className="required">*</span></label>
            <input name="phone" type="tel" className="form-control" value={form.phone} onChange={handleChange} required />
          </div>
          <div className="form-group">
            <label>Email</label>
            <input name="email" type="email" className="form-control" value={form.email} onChange={handleChange} />
          </div>
          <div className="form-group">
            <label>Age</label>
            <input name="age" type="number" min="1" max="120" className="form-control" value={form.age} onChange={handleChange} />
          </div>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label>City</label>
            <input name="city" className="form-control" value={form.city} onChange={handleChange} />
          </div>
          <div className="form-group" style={{ gridColumn: 'span 2' }}>
            <label>Address</label>
            <textarea name="address" className="form-control" rows={2} value={form.address} onChange={handleChange} />
          </div>
        </div>

        <hr style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '1.5rem 0' }} />

        <h3 className="card-title" style={{ marginBottom: '1.25rem' }}>Membership Details</h3>
        <div className="form-row">
          <div className="form-group">
            <label>Package Type</label>
            <select name="package_type_id" className="form-control" value={form.package_type_id} onChange={handleChange}>
              <option value="">Select package...</option>
              {packages.map((p) => (
                <option key={p.id} value={p.id}>{p.name} — {formatMoney(p.default_monthly_fee)}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Registration Date <span className="required">*</span></label>
            <input name="registration_date" type="date" className="form-control" value={form.registration_date} onChange={handleChange} required />
          </div>
          <div className="form-group">
            <label>Fee Submission Date <span className="required">*</span></label>
            <input name="fee_submission_date" type="date" className="form-control" value={form.fee_submission_date} onChange={handleChange} required />
            <small style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Monthly fee due on this day each month</small>
          </div>
          <div className="form-group">
            <label>Monthly Fee ({currencySymbol()}) <span className="required">*</span></label>
            <input name="monthly_fee" type="number" min="0" step="0.01" className="form-control" value={form.monthly_fee} onChange={handleChange} required />
          </div>
        </div>

        {customFields.length > 0 && (
          <>
            <hr style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '1.5rem 0' }} />
            <h3 className="card-title" style={{ marginBottom: '1.25rem' }}>Additional Fields</h3>
            <div className="form-row">
              {customFields.map((field) => (
                <div key={field.id} className="form-group">
                  <label>
                    {field.field_label}
                    {field.is_required ? <span className="required"> *</span> : null}
                  </label>
                  {renderCustomField(field)}
                </div>
              ))}
            </div>
          </>
        )}

        <hr style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '1.5rem 0' }} />

        <PhotoCapture onPhotoChange={setPhoto} />

        <div className="form-group" style={{ marginTop: '1rem' }}>
          <label>Notes</label>
          <textarea name="notes" className="form-control" rows={3} value={form.notes} onChange={handleChange} />
        </div>

        <div style={{ marginTop: '1.5rem', display: 'flex', gap: '0.75rem' }}>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Registering...' : <><Save size={18} /> Register Customer</>}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/customers')}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
