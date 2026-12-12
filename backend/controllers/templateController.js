const pool = require('../config/db');
const { REGISTRATION_FIELDS, INVOICE_FIELDS, DEFAULT_REGISTRATION_LAYOUT, DEFAULT_INVOICE_LAYOUT } = require('../utils/templateFields');
const { renderTemplateToPDF, getGymSettings } = require('../utils/templateRenderer');
const path = require('path');
const fs = require('fs');
const { UPLOAD_DIR } = require('../config/uploads');

exports.getAvailableFields = async (req, res) => {
  try {
    const type = req.query.type || 'registration';
    let fields = type === 'invoice' ? [...INVOICE_FIELDS] : [...REGISTRATION_FIELDS];

    if (type === 'registration') {
      const [customFields] = await pool.execute(
        'SELECT field_name, field_label FROM custom_form_fields WHERE is_active = 1 ORDER BY display_order'
      );
      customFields.forEach((f) => {
        fields.push({ key: `custom_${f.field_name}`, label: f.field_label });
      });
    }

    res.json({ success: true, data: fields });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch fields.' });
  }
};

exports.getTemplates = async (req, res) => {
  try {
    const type = req.query.type;
    let query = 'SELECT id, name, template_type, page_size, logo_path, is_active, created_at, updated_at FROM pdf_templates';
    const params = [];
    if (type) {
      query += ' WHERE template_type = ?';
      params.push(type);
    }
    query += ' ORDER BY template_type, is_active DESC, name';
    const [templates] = await pool.execute(query, params);
    res.json({ success: true, data: templates });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch templates.' });
  }
};

exports.getTemplateById = async (req, res) => {
  try {
    const [rows] = await pool.execute('SELECT * FROM pdf_templates WHERE id = ?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Template not found.' });
    res.json({ success: true, data: rows[0] });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch template.' });
  }
};

exports.createTemplate = async (req, res) => {
  try {
    let { name, template_type, page_size, layout, is_active, logo_path } = req.body;
    if (typeof layout === 'string') layout = JSON.parse(layout);

    const logoPath = req.file
      ? `logos/${req.file.filename}`
      : logo_path || null;

    if (is_active) {
      await pool.execute(
        'UPDATE pdf_templates SET is_active = 0 WHERE template_type = ?',
        [template_type]
      );
    }

    const [result] = await pool.execute(
      `INSERT INTO pdf_templates (name, template_type, page_size, logo_path, layout, is_active)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [name, template_type, page_size || 'A4', logoPath, JSON.stringify(layout), is_active ? 1 : 0]
    );

    const [template] = await pool.execute('SELECT * FROM pdf_templates WHERE id = ?', [result.insertId]);
    res.status(201).json({ success: true, data: template[0] });
  } catch (error) {
    console.error('Create template error:', error);
    res.status(500).json({ success: false, message: 'Failed to create template.' });
  }
};

exports.updateTemplate = async (req, res) => {
  try {
    let { name, page_size, layout, is_active, logo_path } = req.body;
    if (typeof layout === 'string') layout = JSON.parse(layout);
    const [existing] = await pool.execute('SELECT * FROM pdf_templates WHERE id = ?', [req.params.id]);
    if (!existing.length) return res.status(404).json({ success: false, message: 'Template not found.' });

    if (is_active) {
      await pool.execute(
        'UPDATE pdf_templates SET is_active = 0 WHERE template_type = ? AND id != ?',
        [existing[0].template_type, req.params.id]
      );
    }

    const updates = [];
    const values = [];
    if (name !== undefined) { updates.push('name = ?'); values.push(name); }
    if (page_size !== undefined) { updates.push('page_size = ?'); values.push(page_size); }
    if (layout !== undefined) { updates.push('layout = ?'); values.push(JSON.stringify(layout)); }
    if (is_active !== undefined) { updates.push('is_active = ?'); values.push(is_active ? 1 : 0); }
    if (req.file) { updates.push('logo_path = ?'); values.push(`logos/${req.file.filename}`); }
    else if (logo_path !== undefined) { updates.push('logo_path = ?'); values.push(logo_path || null); }

    values.push(req.params.id);
    await pool.execute(`UPDATE pdf_templates SET ${updates.join(', ')} WHERE id = ?`, values);

    const [template] = await pool.execute('SELECT * FROM pdf_templates WHERE id = ?', [req.params.id]);
    res.json({ success: true, data: template[0] });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update template.' });
  }
};

exports.deleteTemplate = async (req, res) => {
  try {
    await pool.execute('DELETE FROM pdf_templates WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Template deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to delete template.' });
  }
};

exports.uploadLogo = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded.' });
    res.json({ success: true, data: { logo_path: `logos/${req.file.filename}` } });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Logo upload failed.' });
  }
};

exports.getGymSettings = async (req, res) => {
  try {
    const settings = await getGymSettings();
    res.json({ success: true, data: settings });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch settings.' });
  }
};

exports.updateGymSettings = async (req, res) => {
  try {
    const allowed = [
      'gym_name', 'gym_address', 'gym_phone', 'gym_email',
      'alert_sound_enabled', 'alert_sound_type', 'alert_sound_duration',
      'alert_sound_path', 'alert_poll_seconds',
      'app_logo_path', 'theme_primary', 'theme_accent',
      'theme_bg_primary', 'theme_bg_secondary',
      'language', 'currency', 'locale', 'timezone', 'default_country_code',
    ];
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        await pool.execute(
          `INSERT INTO gym_settings (setting_key, setting_value) VALUES (?, ?)
           ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
          [key, String(req.body[key])]
        );
      }
    }
    const settings = await getGymSettings();
    res.json({ success: true, data: settings });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update settings.' });
  }
};

exports.uploadAppLogo = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded.' });
    const logoPath = `logos/${req.file.filename}`;
    await pool.execute(
      `INSERT INTO gym_settings (setting_key, setting_value) VALUES ('app_logo_path', ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [logoPath]
    );
    res.json({ success: true, data: { app_logo_path: logoPath } });
  } catch (error) {
    res.status(500).json({ success: false, message: 'App logo upload failed.' });
  }
};

exports.uploadAlertSound = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded.' });
    const soundPath = `sounds/${req.file.filename}`;
    await pool.execute(
      `INSERT INTO gym_settings (setting_key, setting_value) VALUES ('alert_sound_path', ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [soundPath]
    );
    await pool.execute(
      `INSERT INTO gym_settings (setting_key, setting_value) VALUES ('alert_sound_type', 'custom')
       ON DUPLICATE KEY UPDATE setting_value = 'custom'`
    );
    const settings = await getGymSettings();
    res.json({
      success: true,
      data: {
        alert_sound_path: soundPath,
        alert_sound_type: 'custom',
        settings,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Alert sound upload failed.' });
  }
};

exports.previewTemplate = async (req, res) => {
  try {
    const { layout, page_size, logo_path, template_type } = req.body;
    const gymSettings = await getGymSettings();

    const sampleData = template_type === 'invoice' ? {
      id: 1,
      name: 'Sample Customer',
      customer_name: 'Sample Customer',
      customer_code: 'SG260001',
      cnic: '12345-1234567-1',
      phone: '0300-1234567',
      email: 'sample@email.com',
      package_type_name: 'Standard',
      monthly_fee: 5000,
      fee_submission_date: new Date().toISOString().split('T')[0],
      registration_date: new Date().toISOString().split('T')[0],
      fee_month: new Date().toISOString().split('T')[0],
      due_date: new Date().toISOString().split('T')[0],
      amount: 5000,
      paid_amount: 5000,
      payment_method: 'cash',
      status: 'PAID',
    } : {
      customer_code: 'SG260001',
      name: 'Sample Customer',
      cnic: '12345-1234567-1',
      phone: '0300-1234567',
      email: 'sample@email.com',
      age: 25,
      city: 'Karachi',
      address: 'Sample Address',
      package_type_name: 'Standard',
      monthly_fee: 5000,
      registration_date: new Date().toISOString().split('T')[0],
      status: 'active',
    };

    const filename = `preview_${Date.now()}.pdf`;
    const filepath = path.join(UPLOAD_DIR, 'pdfs', filename);

    await renderTemplateToPDF(
      { layout, page_size: page_size || 'A4', logo_path },
      sampleData,
      filepath,
      gymSettings
    );

    res.json({ success: true, data: { previewUrl: `/uploads/pdfs/${filename}` } });
  } catch (error) {
    console.error('Preview error:', error);
    res.status(500).json({ success: false, message: 'Preview generation failed.' });
  }
};

exports.getDefaultLayout = async (req, res) => {
  const type = req.query.type || 'registration';
  res.json({
    success: true,
    data: type === 'invoice' ? DEFAULT_INVOICE_LAYOUT : DEFAULT_REGISTRATION_LAYOUT,
  });
};
