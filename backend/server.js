require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');

require('./config/uploads');

const authRoutes = require('./routes/auth');
const customerRoutes = require('./routes/customers');
const feeRoutes = require('./routes/fees');
const settingsRoutes = require('./routes/settings');
const templateRoutes = require('./routes/templates');
const aiRoutes = require('./routes/ai');
const attendanceRoutes = require('./routes/attendance');
const expenseRoutes = require('./routes/expenses');
const staffRoutes = require('./routes/staff');
const adminRoutes = require('./routes/admin');
const paymentRoutes = require('./routes/payments');
const membershipRoutes = require('./routes/memberships');
const leadRoutes = require('./routes/leads');
const classRoutes = require('./routes/classes');
const { auditMutations } = require('./middleware/audit');
const { getGymSettings } = require('./utils/templateRenderer');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true,
}));
// Stripe signs the exact request bytes, so this route must be parsed raw BEFORE express.json.
app.post('/api/payments/webhook', express.raw({ type: 'application/json', limit: '1mb' }), require('./controllers/paymentController').webhook);
// Backups can be large; allow it only on the restore route.
app.use('/api/admin/restore', require('./middleware/auth').authenticate, require('./middleware/auth').authorize('super_admin'), express.json({ limit: '100mb' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX, 10) || (process.env.NODE_ENV === 'production' ? 600 : 2000),
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests. Please try again later.' },
  skip: (req) => (
    req.path === '/health'
    || req.path === '/public/gym-settings'
  ),
});
app.use('/api/', limiter);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.AUTH_RATE_LIMIT_MAX, 10) || 20,
  message: { success: false, message: 'Too many login attempts.' },
});
app.use('/api/auth/login', authLimiter);

app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.set('trust proxy', parseInt(process.env.TRUST_PROXY, 10) || 0);
app.use('/api', auditMutations);

app.use('/api/auth', authRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/fees', feeRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/templates', templateRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/memberships', membershipRoutes);
app.use('/api/leads', leadRoutes);
app.use('/api/classes', classRoutes);

app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'STHENOS GYM API is running', timestamp: new Date().toISOString() });
});

app.get('/api/public/gym-settings', async (req, res) => {
  try {
    const settings = await getGymSettings();
    res.json({ success: true, data: settings });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load settings.' });
  }
});

app.use((err, req, res, next) => {
  console.error('Error:', err);
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ success: false, message: 'File too large. Max 5MB.' });
  }
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal server error',
  });
});

app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

app.listen(PORT, () => {
  console.log(`STHENOS GYM API running on http://localhost:${PORT}`);
  require('./services/automation').start();
});

module.exports = app;
