import axios from 'axios';
import toast from 'react-hot-toast';

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
});

let rateLimitHandled = false;

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const message = error.response?.data?.message || 'Request failed';

    if (status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('admin');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login?expired=1';
      }
    } else if (status === 429) {
      if (!rateLimitHandled) {
        rateLimitHandled = true;
        toast.error('Too many requests. Please wait a moment and try again.', { duration: 6000 });
        setTimeout(() => { rateLimitHandled = false; }, 10000);
      }
    }

    return Promise.reject(error);
  }
);

export const authAPI = {
  login: (data) => api.post('/auth/login', data),
  getProfile: () => api.get('/auth/profile'),
  changePassword: (data) => api.post('/auth/change-password', data),
};

export const customerAPI = {
  getAll: (params) => api.get('/customers', { params }),
  getById: (id) => api.get(`/customers/${id}`),
  create: (formData) => api.post('/customers', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  update: (id, formData) => api.put(`/customers/${id}`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  updateStatus: (id, status) => api.patch(`/customers/${id}/status`, { status }),
  delete: (id) => api.delete(`/customers/${id}`),
};

export const feeAPI = {
  getDashboard: () => api.get('/fees/dashboard'),
  getRecords: (params) => api.get('/fees/records', { params }),
  getPending: () => api.get('/fees/pending'),
  getDueAlerts: (params) => api.get('/fees/due-alerts', { params }),
  getAlerts: () => api.get('/fees/alerts'),
  markAlertRead: (id) => api.patch(`/fees/alerts/${id}/read`),
  markPaid: (id, data) => api.post(`/fees/${id}/pay`, data),
  reprintInvoice: (id, data) => api.post(`/fees/${id}/reprint`, data),
  syncFees: () => api.post('/fees/sync'),
};

export const templateAPI = {
  getFields: (type) => api.get('/templates/fields', { params: { type } }),
  getDefaults: (type) => api.get('/templates/defaults', { params: { type } }),
  getAll: (type) => api.get('/templates', { params: { type } }),
  getById: (id) => api.get(`/templates/${id}`),
  create: (data) => api.post('/templates', data),
  update: (id, data) => api.put(`/templates/${id}`, data),
  delete: (id) => api.delete(`/templates/${id}`),
  preview: (data) => api.post('/templates/preview', data),
  uploadLogo: (formData) => api.post('/templates/logo', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  getGymSettings: () => api.get('/templates/gym-settings'),
  getPublicGymSettings: () => axios.get('/api/public/gym-settings').then((r) => r),
  updateGymSettings: (data) => api.put('/templates/gym-settings', data),
  uploadAppLogo: (formData) => api.post('/templates/app-logo', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  uploadAlertSound: (formData) => api.post('/templates/alert-sound', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
};

export const settingsAPI = {
  getCustomFields: () => api.get('/settings/custom-fields'),
  getAllCustomFields: () => api.get('/settings/custom-fields/all'),
  createCustomField: (data) => api.post('/settings/custom-fields', data),
  updateCustomField: (id, data) => api.put(`/settings/custom-fields/${id}`, data),
  deleteCustomField: (id) => api.delete(`/settings/custom-fields/${id}`),
  getPackages: () => api.get('/settings/packages'),
  getAllPackages: () => api.get('/settings/packages/all'),
  createPackage: (data) => api.post('/settings/packages', data),
  updatePackage: (id, data) => api.put(`/settings/packages/${id}`, data),
  deletePackage: (id) => api.delete(`/settings/packages/${id}`),
};

export default api;
