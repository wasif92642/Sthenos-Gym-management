const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');
const pool = require('../config/db');
const { UPLOAD_DIR } = require('../config/uploads');

async function getGymSettings() {
  const [rows] = await pool.execute('SELECT setting_key, setting_value FROM gym_settings');
  const settings = {};
  rows.forEach((r) => { settings[r.setting_key] = r.setting_value; });
  return settings;
}

async function getActiveTemplate(templateType) {
  try {
    const [rows] = await pool.execute(
      'SELECT * FROM pdf_templates WHERE template_type = ? AND is_active = 1 LIMIT 1',
      [templateType]
    );
    return rows[0] || null;
  } catch {
    return null;
  }
}

function resolveFieldValue(fieldKey, data, gymSettings = {}) {
  const map = {
    gym_name: gymSettings.gym_name || 'STHENOS GYM',
    gym_address: gymSettings.gym_address || '',
    gym_phone: gymSettings.gym_phone || '',
    generated_date: new Date().toLocaleString(),
    receipt_number: data.receipt_number || (data.id ? `INV-${String(data.id).padStart(6, '0')}` : ''),
    date: data.paid_date ? new Date(data.paid_date).toLocaleDateString() : new Date().toLocaleDateString(),
    customer_name: data.name || data.customer_name,
    customer_code: data.customer_code,
    cnic: data.cnic,
    phone: data.phone,
    fee_month: data.fee_month
      ? new Date(data.fee_month).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
      : 'N/A',
    amount: `PKR ${parseFloat(data.paid_amount || data.amount || 0).toLocaleString()}`,
    payment_method: (data.payment_method || 'cash').toUpperCase(),
    status: (data.status || 'PAID').toUpperCase(),
    monthly_fee: `PKR ${parseFloat(data.monthly_fee || 0).toLocaleString()}`,
    registration_date: data.registration_date
      ? new Date(data.registration_date).toLocaleDateString()
      : 'N/A',
    fee_submission_date: data.fee_submission_date
      ? new Date(data.fee_submission_date).toLocaleDateString()
      : 'N/A',
    package_type_name: data.package_type_name || 'N/A',
    due_date: data.due_date
      ? new Date(data.due_date).toLocaleDateString()
      : 'N/A',
    email: data.email || 'N/A',
  };

  if (map[fieldKey] !== undefined) return String(map[fieldKey]);

  if (fieldKey.startsWith('custom_')) {
    const customKey = fieldKey.replace('custom_', '');
    let customData = data.custom_fields;
    if (typeof customData === 'string') {
      try { customData = JSON.parse(customData); } catch { customData = {}; }
    }
    return customData?.[customKey] != null ? String(customData[customKey]) : 'N/A';
  }

  const val = data[fieldKey];
  return val != null && val !== '' ? String(val) : 'N/A';
}

function getPageDimensions(pageSize) {
  if (pageSize === '2inch') return { width: 144, height: 400 };
  if (pageSize === '4inch') return { width: 288, height: 400 };
  return { width: 595, height: 842 };
}

function renderTemplateToPDF(template, data, outputFilepath, gymSettings = {}) {
  return new Promise((resolve, reject) => {
    const layout = typeof template.layout === 'string' ? JSON.parse(template.layout) : template.layout;
    const pageSize = template.page_size || 'A4';
    const dims = getPageDimensions(pageSize);

    const doc = pageSize === 'A4'
      ? new PDFDocument({ size: 'A4', margin: 0 })
      : new PDFDocument({ size: [dims.width, dims.height], margin: 0 });

    const stream = fs.createWriteStream(outputFilepath);
    doc.pipe(stream);

    const logoPath = template.logo_path
      ? path.join(UPLOAD_DIR, template.logo_path)
      : null;

    (layout.elements || []).forEach((el) => {
      const fontSize = el.fontSize || 10;
      const color = el.color || '#333333';

      switch (el.type) {
        case 'logo':
          if (logoPath && fs.existsSync(logoPath)) {
            try {
              doc.image(logoPath, el.x, el.y, {
                width: el.width || 80,
                height: el.height || el.width || 80,
              });
            } catch { /* skip bad logo */ }
          }
          break;

        case 'static_text':
          doc.fontSize(fontSize).fillColor(color);
          if (el.fontWeight === 'bold') doc.font('Helvetica-Bold');
          else doc.font('Helvetica');
          doc.text(el.content || '', el.x, el.y, {
            width: el.width || dims.width - el.x - 10,
            align: el.align || 'left',
          });
          break;

        case 'field': {
          const value = resolveFieldValue(el.fieldKey, data, gymSettings);
          const text = el.showLabel !== false && el.label
            ? `${el.label}: ${value}`
            : value;
          doc.fontSize(fontSize).fillColor(color);
          if (el.fontWeight === 'bold') doc.font('Helvetica-Bold');
          else doc.font('Helvetica');
          doc.text(text, el.x, el.y, {
            width: el.width || dims.width - el.x - 10,
            align: el.align || 'left',
          });
          break;
        }

        case 'line':
        case 'divider':
          doc.strokeColor(el.color || '#cccccc')
            .lineWidth(el.lineWidth || 1)
            .moveTo(el.x, el.y)
            .lineTo(el.x + (el.width || 200), el.y)
            .stroke();
          break;

        default:
          break;
      }
    });

    doc.end();
    stream.on('finish', () => resolve(outputFilepath));
    stream.on('error', reject);
  });
}

module.exports = {
  getGymSettings,
  getActiveTemplate,
  resolveFieldValue,
  renderTemplateToPDF,
  getPageDimensions,
};
