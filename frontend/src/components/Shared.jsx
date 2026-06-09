import { Search, ArrowUpDown } from 'lucide-react';

export function SearchInput({ value, onChange, placeholder = 'Search...' }) {
  return (
    <div className="search-box">
      <Search size={18} />
      <input
        type="text"
        className="form-control"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
    </div>
  );
}

export function SortSelect({ value, onChange, options }) {
  return (
    <div className="form-group">
      <label><ArrowUpDown size={14} style={{ display: 'inline', marginRight: 4 }} />Sort By</label>
      <select className="form-control" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>
    </div>
  );
}

export function StatusBadge({ status }) {
  return <span className={`badge badge-${status}`}>{status}</span>;
}

export function LoadingSpinner() {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem' }}>
      <div className="spinner" />
    </div>
  );
}

export function EmptyState({ icon: Icon, message }) {
  return (
    <div className="empty-state">
      {Icon && <Icon size={48} />}
      <p>{message}</p>
    </div>
  );
}

export function formatCurrency(amount) {
  return `PKR ${parseFloat(amount || 0).toLocaleString()}`;
}

export function formatDate(date) {
  if (!date) return 'N/A';
  return new Date(date).toLocaleDateString('en-PK', {
    day: '2-digit', month: 'short', year: 'numeric',
  });
}

export function CustomerAvatar({ customer, size = 40 }) {
  const initials = customer?.name
    ? customer.name.split(' ').map((n) => n[0]).join('').substring(0, 2).toUpperCase()
    : '?';

  if (customer?.photo_path) {
    return (
      <img
        src={`/uploads/${customer.photo_path}`}
        alt={customer.name}
        className="customer-avatar-img"
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <div className="customer-avatar-fallback" style={{ width: size, height: size, fontSize: size * 0.35 }}>
      {initials}
    </div>
  );
}

export function CustomerTable({ customers, onRowClick, showActions, onStatusChange, showPhoto = true }) {
  if (!customers.length) {
    return <EmptyState message="No customers found." />;
  }

  return (
    <div className="table-container">
      <table>
        <thead>
          <tr>
            {showPhoto && <th>Photo</th>}
            <th>Code</th>
            <th>Name</th>
            <th>Phone</th>
            <th>CNIC</th>
            <th>Package</th>
            <th>Monthly Fee</th>
            <th>Registered</th>
            <th>Status</th>
            {showActions && <th>Actions</th>}
          </tr>
        </thead>
        <tbody>
          {customers.map((c) => (
            <tr
              key={c.id}
              onClick={() => onRowClick?.(c.id)}
              style={{ cursor: onRowClick ? 'pointer' : 'default' }}
            >
              {showPhoto && (
                <td onClick={(e) => e.stopPropagation()}>
                  <div className="customer-avatar-cell">
                    <CustomerAvatar customer={c} />
                  </div>
                </td>
              )}
              <td><strong>{c.customer_code}</strong></td>
              <td>{c.name}</td>
              <td>{c.phone}</td>
              <td>{c.cnic}</td>
              <td>{c.package_type_name || c.package_name || 'N/A'}</td>
              <td>{formatCurrency(c.monthly_fee)}</td>
              <td>{formatDate(c.registration_date)}</td>
              <td><StatusBadge status={c.status} /></td>
              {showActions && (
                <td onClick={(e) => e.stopPropagation()}>
                  <select
                    className="form-control"
                    style={{ width: 'auto', padding: '0.25rem 0.5rem' }}
                    value={c.status}
                    onChange={(e) => onStatusChange?.(c.id, e.target.value)}
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
