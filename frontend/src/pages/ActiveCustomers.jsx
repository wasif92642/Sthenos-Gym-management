import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users } from 'lucide-react';
import { customerAPI } from '../services/api';
import { SearchInput, SortSelect, CustomerTable, LoadingSpinner } from '../components/Shared';
import toast from 'react-hot-toast';

export default function ActiveCustomers() {
  const navigate = useNavigate();
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('name_asc');
  const [packageFilter, setPackageFilter] = useState('');

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const parts = sortBy.split('_');
      const sortOrder = parts.pop();
      const sortField = parts.join('_');
      const res = await customerAPI.getAll({
        activeOnly: true,
        search: search || undefined,
        packageType: packageFilter || undefined,
        sortBy: sortField,
        sortOrder,
      });
      setCustomers(res.data.data);
    } catch {
      toast.error('Failed to load customers');
    } finally {
      setLoading(false);
    }
  }, [search, sortBy, packageFilter]);

  useEffect(() => {
    const timer = setTimeout(fetchCustomers, 300);
    return () => clearTimeout(timer);
  }, [fetchCustomers]);

  const handleStatusChange = async (id, status) => {
    try {
      await customerAPI.updateStatus(id, status);
      toast.success('Status updated');
      fetchCustomers();
    } catch {
      toast.error('Failed to update status');
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <h1><Users size={28} style={{ display: 'inline', marginRight: 8, verticalAlign: 'middle' }} />Active Customers</h1>
        <p>Manage all currently active gym members</p>
      </div>

      <div className="card">
        <div className="filters-bar">
          <SearchInput value={search} onChange={setSearch} placeholder="Search by name, phone, CNIC, code..." />
          <div className="form-group">
            <label>Package</label>
            <input
              className="form-control"
              value={packageFilter}
              onChange={(e) => setPackageFilter(e.target.value)}
              placeholder="Filter by package"
            />
          </div>
          <SortSelect
            value={sortBy}
            onChange={setSortBy}
            options={[
              { value: 'name_asc', label: 'Name (A-Z)' },
              { value: 'name_desc', label: 'Name (Z-A)' },
              { value: 'registration_date_desc', label: 'Newest First' },
              { value: 'registration_date_asc', label: 'Oldest First' },
              { value: 'monthly_fee_desc', label: 'Fee (High-Low)' },
              { value: 'monthly_fee_asc', label: 'Fee (Low-High)' },
            ]}
          />
        </div>

        {loading ? <LoadingSpinner /> : (
          <CustomerTable
            customers={customers}
            onRowClick={(id) => navigate(`/customers/${id}`)}
            showActions
            onStatusChange={handleStatusChange}
          />
        )}
      </div>
    </div>
  );
}
