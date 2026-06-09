const express = require('express');
const multer = require('multer');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const templateController = require('../controllers/templateController');
const { authenticate, authorize } = require('../middleware/auth');
const { UPLOAD_DIR } = require('../config/uploads');

const router = express.Router();

const logoStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(UPLOAD_DIR, 'logos')),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.png';
    cb(null, `logo_${uuidv4()}${ext}`);
  },
});

const logoUpload = multer({
  storage: logoStorage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|webp|svg/;
    if (allowed.test(path.extname(file.originalname).toLowerCase())) cb(null, true);
    else cb(new Error('Only image files allowed for logo'));
  },
});

const soundStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(UPLOAD_DIR, 'sounds')),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.mp3';
    cb(null, `alert_${uuidv4()}${ext}`);
  },
});

const soundUpload = multer({
  storage: soundStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /mp3|wav|ogg|mpeg|webm|m4a/;
    if (allowed.test(path.extname(file.originalname).toLowerCase())) cb(null, true);
    else cb(new Error('Only audio files allowed (mp3, wav, ogg, m4a)'));
  },
});

router.use(authenticate);

router.get('/fields', templateController.getAvailableFields);
router.get('/defaults', templateController.getDefaultLayout);
router.get('/gym-settings', templateController.getGymSettings);
router.put('/gym-settings', authorize('super_admin', 'admin'), templateController.updateGymSettings);
router.post('/app-logo', authorize('super_admin', 'admin'), logoUpload.single('logo'), templateController.uploadAppLogo);
router.post('/alert-sound', authorize('super_admin', 'admin'), soundUpload.single('sound'), templateController.uploadAlertSound);

router.get('/', templateController.getTemplates);
router.get('/:id', templateController.getTemplateById);
router.post('/preview', authorize('super_admin', 'admin'), templateController.previewTemplate);
router.post('/logo', authorize('super_admin', 'admin'), logoUpload.single('logo'), templateController.uploadLogo);
router.post('/', authorize('super_admin', 'admin'), logoUpload.single('logo'), templateController.createTemplate);
router.put('/:id', authorize('super_admin', 'admin'), logoUpload.single('logo'), templateController.updateTemplate);
router.delete('/:id', authorize('super_admin', 'admin'), templateController.deleteTemplate);

module.exports = router;
