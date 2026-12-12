import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import ActiveCustomers from './pages/ActiveCustomers';
import RegisterCustomer from './pages/RegisterCustomer';
import RegisteredCustomers from './pages/RegisteredCustomers';
import CustomerDetail from './pages/CustomerDetail';
import FeeManagement from './pages/FeeManagement';
import Settings from './pages/Settings';
import PdfDesigner from './pages/PdfDesigner';
import AIAssistant from './pages/AIAssistant';
import Attendance from './pages/Attendance';
import Finance from './pages/Finance';
import Staff from './pages/Staff';
import AuditLog from './pages/AuditLog';
import Leads from './pages/Leads';
import Classes from './pages/Classes';
import PayResult from './pages/PayResult';
import { useI18n } from './context/I18nContext';
import { FeeAlertProvider } from './context/FeeAlertContext';

function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) {
    return (
      <div className="loading-screen">
        <div className="spinner" />
        <p>Loading...</p>
      </div>
    );
  }
  return isAuthenticated ? children : <Navigate to="/login" replace />;
}

function RoleRoute({ roles, children }) {
  const { admin } = useAuth();
  return admin && roles.includes(admin.role) ? children : <Navigate to="/" replace />;
}

function App() {
  const { lang, currency, locale } = useI18n();
  return (
    <Routes key={`${lang}-${currency}-${locale}`}>
      <Route path="/login" element={<Login />} />
      <Route path="/pay/success" element={<PayResult ok />} />
      <Route path="/pay/cancelled" element={<PayResult ok={false} />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <FeeAlertProvider>
              <Layout />
            </FeeAlertProvider>
          </ProtectedRoute>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="active-customers" element={<ActiveCustomers />} />
        <Route path="register" element={<RegisterCustomer />} />
        <Route path="customers" element={<RegisteredCustomers />} />
        <Route path="customers/:id" element={<CustomerDetail />} />
        <Route path="fees" element={<FeeManagement />} />
        <Route path="ai" element={<AIAssistant />} />
        <Route path="attendance" element={<Attendance />} />
        <Route path="classes" element={<Classes />} />
        <Route path="leads" element={<Leads />} />
        <Route path="finance" element={<RoleRoute roles={['super_admin', 'admin']}><Finance /></RoleRoute>} />
        <Route path="audit" element={<RoleRoute roles={['super_admin']}><AuditLog /></RoleRoute>} />
        <Route path="staff" element={<RoleRoute roles={['super_admin']}><Staff /></RoleRoute>} />
        <Route path="pdf-designer" element={<PdfDesigner />} />
        <Route path="settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
