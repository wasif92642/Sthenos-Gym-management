const fs = require('fs');
const path = require('path');
const { UPLOAD_DIR } = require('../config/uploads');

function sanitizeFilePrefix(name) {
  if (!name) return 'customer';
  return String(name)
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .substring(0, 50) || 'customer';
}

function buildPrefixedFilename(customerName, customerCode, suffix, ext) {
  const prefix = sanitizeFilePrefix(customerName);
  const code = customerCode || 'unknown';
  const safeSuffix = suffix ? `_${suffix}` : '';
  const safeExt = ext.startsWith('.') ? ext : `.${ext}`;
  return `${prefix}_${code}${safeSuffix}${safeExt}`;
}

function renameUploadedPhoto(file, customerName, customerCode) {
  const ext = path.extname(file.originalname) || path.extname(file.filename) || '.jpg';
  const newFilename = buildPrefixedFilename(customerName, customerCode, 'photo', ext);
  const photosDir = path.join(UPLOAD_DIR, 'photos');
  const oldPath = path.join(photosDir, file.filename);
  const newPath = path.join(photosDir, newFilename);

  if (fs.existsSync(oldPath)) {
    if (fs.existsSync(newPath) && oldPath !== newPath) {
      fs.unlinkSync(newPath);
    }
    fs.renameSync(oldPath, newPath);
  }

  return `photos/${newFilename}`;
}

function deleteFileIfExists(relativePath) {
  if (!relativePath) return;
  const fullPath = path.join(UPLOAD_DIR, relativePath);
  if (fs.existsSync(fullPath)) {
    try { fs.unlinkSync(fullPath); } catch { /* ignore */ }
  }
}

module.exports = {
  sanitizeFilePrefix,
  buildPrefixedFilename,
  renameUploadedPhoto,
  deleteFileIfExists,
};
