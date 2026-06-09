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

function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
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
        <Route path="pdf-designer" element={<PdfDesigner />} />
        <Route path="settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
