import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { List, Filter } from 'lucide-react';
import { customerAPI } from '../services/api';
import { SearchInput, SortSelect, CustomerTable, LoadingSpinner } from '../components/Shared';
import toast from 'react-hot-toast';

export default function RegisteredCustomers() {
  const navigate = useNavigate();
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showFilters, setShowFilters] = useState(true);
  const [filters, setFilters] = useState({
    search: '', name: '', phone: '', cnic: '', packageType: '',
    feeStatus: '', status: '', registrationDateFrom: '', registrationDateTo: '',
    sortBy: 'created_at_desc',
  });

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const parts = filters.sortBy.split('_');
      const sortOrder = parts.pop();
      const sortField = parts.join('_');
      const params = {
        sortBy: sortField,
        sortOrder,
        search: filters.search || undefined,
        name: filters.name || undefined,
        phone: filters.phone || undefined,
        cnic: filters.cnic || undefined,
        packageType: filters.packageType || undefined,
        feeStatus: filters.feeStatus || undefined,
        status: filters.status || undefined,
        registrationDateFrom: filters.registrationDateFrom || undefined,
        registrationDateTo: filters.registrationDateTo || undefined,
      };
      const res = await customerAPI.getAll(params);
      setCustomers(res.data.data);
    } catch {
      toast.error('Failed to load customers');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    const timer = setTimeout(fetchCustomers, 300);
    return () => clearTimeout(timer);
  }, [fetchCustomers]);

  const updateFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div className="page">
      <div className="page-header">
        <h1><List size={28} style={{ display: 'inline', marginRight: 8, verticalAlign: 'middle' }} />All Registered Customers</h1>
        <p>Search and filter all gym customers</p>
      </div>

      <div className="card">
        <div className="card-header">
          <SearchInput value={filters.search} onChange={(v) => updateFilter('search', v)} placeholder="Quick search..." />
          <button className="btn btn-secondary btn-sm" onClick={() => setShowFilters(!showFilters)}>
            <Filter size={16} /> {showFilters ? 'Hide' : 'Show'} Filters
          </button>
        </div>

        {showFilters && (
          <div className="filters-bar" style={{ marginBottom: '1.25rem' }}>
            <div className="form-group">
              <label>Name</label>
              <input className="form-control" value={filters.name} onChange={(e) => updateFilter('name', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Phone</label>
              <input className="form-control" value={filters.phone} onChange={(e) => updateFilter('phone', e.target.value)} />
            </div>
            <div className="form-group">
              <label>CNIC</label>
              <input className="form-control" value={filters.cnic} onChange={(e) => updateFilter('cnic', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Package</label>
              <input className="form-control" value={filters.packageType} onChange={(e) => updateFilter('packageType', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Fee Status</label>
              <select className="form-control" value={filters.feeStatus} onChange={(e) => updateFilter('feeStatus', e.target.value)}>
                <option value="">All</option>
                <option value="pending">Has Pending Fees</option>
                <option value="paid">All Paid</option>
              </select>
            </div>
            <div className="form-group">
              <label>Status</label>
              <select className="form-control" value={filters.status} onChange={(e) => updateFilter('status', e.target.value)}>
                <option value="">All</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>
            <div className="form-group">
              <label>Reg. From</label>
              <input type="date" className="form-control" value={filters.registrationDateFrom} onChange={(e) => updateFilter('registrationDateFrom', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Reg. To</label>
              <input type="date" className="form-control" value={filters.registrationDateTo} onChange={(e) => updateFilter('registrationDateTo', e.target.value)} />
            </div>
            <SortSelect
              value={filters.sortBy}
              onChange={(v) => updateFilter('sortBy', v)}
              options={[
                { value: 'created_at_desc', label: 'Recently Added' },
                { value: 'name_asc', label: 'Name (A-Z)' },
                { value: 'registration_date_desc', label: 'Registration Date' },
                { value: 'monthly_fee_desc', label: 'Fee (High-Low)' },
              ]}
            />
          </div>
        )}

        <p style={{ marginBottom: '1rem', color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
          Showing {customers.length} customer{customers.length !== 1 ? 's' : ''}
        </p>

        {loading ? <LoadingSpinner /> : (
          <CustomerTable customers={customers} onRowClick={(id) => navigate(`/customers/${id}`)} />
        )}
      </div>
    </div>
  );
}
