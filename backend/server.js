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
const { getGymSettings } = require('./utils/templateRenderer');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true,
}));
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
  max: 20,
  message: { success: false, message: 'Too many login attempts.' },
});
app.use('/api/auth/login', authLimiter);

app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.use('/api/auth', authRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/fees', feeRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/templates', templateRoutes);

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
});

module.exports = app;
