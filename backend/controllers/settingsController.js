const pool = require('../config/db');

exports.getCustomFields = async (req, res) => {
  try {
    const [fields] = await pool.execute(
      'SELECT * FROM custom_form_fields WHERE is_active = 1 ORDER BY display_order, id'
    );
    res.json({ success: true, data: fields });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch custom fields.' });
  }
};

exports.getAllCustomFields = async (req, res) => {
  try {
    const [fields] = await pool.execute(
      'SELECT * FROM custom_form_fields ORDER BY display_order, id'
    );
    res.json({ success: true, data: fields });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch custom fields.' });
  }
};

exports.createCustomField = async (req, res) => {
  try {
    const { field_name, field_label, field_type, field_options, is_required, display_order } = req.body;

    const [result] = await pool.execute(
      `INSERT INTO custom_form_fields
       (field_name, field_label, field_type, field_options, is_required, display_order)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        field_name,
        field_label,
        field_type || 'text',
        field_options ? JSON.stringify(field_options) : null,
        is_required ? 1 : 0,
        display_order || 0,
      ]
    );

    const [field] = await pool.execute('SELECT * FROM custom_form_fields WHERE id = ?', [result.insertId]);
    res.status(201).json({ success: true, data: field[0] });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ success: false, message: 'Field name already exists.' });
    }
    res.status(500).json({ success: false, message: 'Failed to create custom field.' });
  }
};

exports.updateCustomField = async (req, res) => {
  try {
    const { field_label, field_type, field_options, is_required, display_order, is_active } = req.body;
    const updates = [];
    const values = [];

    if (field_label !== undefined) { updates.push('field_label = ?'); values.push(field_label); }
    if (field_type !== undefined) { updates.push('field_type = ?'); values.push(field_type); }
    if (field_options !== undefined) { updates.push('field_options = ?'); values.push(JSON.stringify(field_options)); }
    if (is_required !== undefined) { updates.push('is_required = ?'); values.push(is_required ? 1 : 0); }
    if (display_order !== undefined) { updates.push('display_order = ?'); values.push(display_order); }
    if (is_active !== undefined) { updates.push('is_active = ?'); values.push(is_active ? 1 : 0); }

    values.push(req.params.id);
    await pool.execute(`UPDATE custom_form_fields SET ${updates.join(', ')} WHERE id = ?`, values);

    const [field] = await pool.execute('SELECT * FROM custom_form_fields WHERE id = ?', [req.params.id]);
    res.json({ success: true, data: field[0] });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update custom field.' });
  }
};

exports.deleteCustomField = async (req, res) => {
  try {
    await pool.execute('UPDATE custom_form_fields SET is_active = 0 WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Custom field removed.' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to delete custom field.' });
  }
};

exports.getPackages = async (req, res) => {
  try {
    const [packages] = await pool.execute(
      'SELECT * FROM package_types WHERE is_active = 1 ORDER BY default_monthly_fee'
    );
    res.json({ success: true, data: packages });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch packages.' });
  }
};

exports.createPackage = async (req, res) => {
  try {
    const { name, description, default_monthly_fee, duration_months } = req.body;
    const [result] = await pool.execute(
      'INSERT INTO package_types (name, description, default_monthly_fee, duration_months) VALUES (?, ?, ?, ?)',
      [name, description, default_monthly_fee, duration_months || 1]
    );
    const [pkg] = await pool.execute('SELECT * FROM package_types WHERE id = ?', [result.insertId]);
    res.status(201).json({ success: true, data: pkg[0] });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ success: false, message: 'Package name already exists.' });
    }
    res.status(500).json({ success: false, message: 'Failed to create package.' });
  }
};

exports.getAllPackages = async (req, res) => {
  try {
    const [packages] = await pool.execute(
      'SELECT * FROM package_types ORDER BY is_active DESC, default_monthly_fee'
    );
    res.json({ success: true, data: packages });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch packages.' });
  }
};

exports.updatePackage = async (req, res) => {
  try {
    const { name, description, default_monthly_fee, duration_months, is_active } = req.body;
    const updates = [];
    const values = [];

    if (name !== undefined) { updates.push('name = ?'); values.push(name); }
    if (description !== undefined) { updates.push('description = ?'); values.push(description); }
    if (default_monthly_fee !== undefined) { updates.push('default_monthly_fee = ?'); values.push(default_monthly_fee); }
    if (duration_months !== undefined) { updates.push('duration_months = ?'); values.push(duration_months); }
    if (is_active !== undefined) { updates.push('is_active = ?'); values.push(is_active ? 1 : 0); }

    if (!updates.length) {
      return res.status(400).json({ success: false, message: 'No fields to update.' });
    }

    values.push(req.params.id);
    await pool.execute(`UPDATE package_types SET ${updates.join(', ')} WHERE id = ?`, values);

    const [pkg] = await pool.execute('SELECT * FROM package_types WHERE id = ?', [req.params.id]);
    res.json({ success: true, data: pkg[0] });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ success: false, message: 'Package name already exists.' });
    }
    res.status(500).json({ success: false, message: 'Failed to update package.' });
  }
};

exports.deletePackage = async (req, res) => {
  try {
    await pool.execute('UPDATE package_types SET is_active = 0 WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Package deactivated.' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to deactivate package.' });
  }
};
