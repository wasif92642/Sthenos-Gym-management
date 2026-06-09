const pool = require('../config/db');
const { generateRegistrationPDF } = require('../utils/pdfGenerator');
const { generateCustomerCode, generateFeeRecordsForCustomer, recalculateCustomerFeeDueDates } = require('../utils/feeHelper');
const { renameUploadedPhoto, deleteFileIfExists } = require('../utils/fileHelper');

function buildCustomerQuery(filters = {}) {
  let query = `
    SELECT c.*, pt.name as package_name, pt.default_monthly_fee
    FROM customers c
    LEFT JOIN package_types pt ON c.package_type_id = pt.id
    WHERE 1=1
  `;
  const params = [];

  if (filters.status) {
    query += ' AND c.status = ?';
    params.push(filters.status);
  }

  if (filters.activeOnly) {
    query += " AND c.status = 'active'";
  }

  if (filters.search) {
    query += ' AND (c.name LIKE ? OR c.phone LIKE ? OR c.cnic LIKE ? OR c.customer_code LIKE ? OR c.email LIKE ?)';
    const s = `%${filters.search}%`;
    params.push(s, s, s, s, s);
  }

  if (filters.name) {
    query += ' AND c.name LIKE ?';
    params.push(`%${filters.name}%`);
  }

  if (filters.phone) {
    query += ' AND c.phone LIKE ?';
    params.push(`%${filters.phone}%`);
  }

  if (filters.cnic) {
    query += ' AND c.cnic LIKE ?';
    params.push(`%${filters.cnic}%`);
  }

  if (filters.packageType) {
    query += ' AND (c.package_type_name LIKE ? OR pt.name LIKE ?)';
    params.push(`%${filters.packageType}%`, `%${filters.packageType}%`);
  }

  if (filters.registrationDateFrom) {
    query += ' AND c.registration_date >= ?';
    params.push(filters.registrationDateFrom);
  }

  if (filters.registrationDateTo) {
    query += ' AND c.registration_date <= ?';
    params.push(filters.registrationDateTo);
  }

  if (filters.feeStatus) {
    if (filters.feeStatus === 'pending') {
      query += ` AND EXISTS (
        SELECT 1 FROM fee_records fr
        WHERE fr.customer_id = c.id AND fr.status IN ('pending', 'overdue')
      )`;
    } else if (filters.feeStatus === 'paid') {
      query += ` AND NOT EXISTS (
        SELECT 1 FROM fee_records fr
        WHERE fr.customer_id = c.id AND fr.status IN ('pending', 'overdue')
      )`;
    }
  }

  const sortField = {
    name: 'c.name',
    registration_date: 'c.registration_date',
    monthly_fee: 'c.monthly_fee',
    created_at: 'c.created_at',
    customer_code: 'c.customer_code',
  }[filters.sortBy] || 'c.created_at';

  const sortOrder = filters.sortOrder === 'asc' ? 'ASC' : 'DESC';
  query += ` ORDER BY ${sortField} ${sortOrder}`;

  return { query, params };
}

exports.getCustomers = async (req, res) => {
  try {
    const filters = {
      status: req.query.status,
      activeOnly: req.query.activeOnly === 'true',
      search: req.query.search,
      name: req.query.name,
      phone: req.query.phone,
      cnic: req.query.cnic,
      packageType: req.query.packageType,
      registrationDateFrom: req.query.registrationDateFrom,
      registrationDateTo: req.query.registrationDateTo,
      feeStatus: req.query.feeStatus,
      sortBy: req.query.sortBy,
      sortOrder: req.query.sortOrder,
    };

    const { query, params } = buildCustomerQuery(filters);
    const [customers] = await pool.execute(query, params);

    res.json({ success: true, data: customers, count: customers.length });
  } catch (error) {
    console.error('Get customers error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch customers.' });
  }
};

exports.getCustomerById = async (req, res) => {
  try {
    const [customers] = await pool.execute(
      `SELECT c.*, pt.name as package_name
       FROM customers c
       LEFT JOIN package_types pt ON c.package_type_id = pt.id
       WHERE c.id = ?`,
      [req.params.id]
    );

    if (!customers.length) {
      return res.status(404).json({ success: false, message: 'Customer not found.' });
    }

    const [fees] = await pool.execute(
      'SELECT * FROM fee_records WHERE customer_id = ? ORDER BY fee_month DESC',
      [req.params.id]
    );

    res.json({ success: true, data: { ...customers[0], feeRecords: fees } });
  } catch (error) {
    console.error('Get customer error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch customer.' });
  }
};

exports.createCustomer = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const {
      name, city, address, cnic, phone, email, age,
      package_type_id, package_type_name, registration_date, fee_submission_date,
      monthly_fee, custom_fields, notes, status,
    } = req.body;

    const submissionDate = fee_submission_date || registration_date;

    const customerCode = await generateCustomerCode();
    let photoPath = null;
    if (req.file) {
      photoPath = renameUploadedPhoto(req.file, name, customerCode);
    }

    let pkgName = package_type_name;
    if (package_type_id) {
      const [pkgs] = await connection.execute('SELECT name FROM package_types WHERE id = ?', [package_type_id]);
      if (pkgs.length) pkgName = pkgs[0].name;
    }

    let parsedCustomFields = custom_fields;
    if (typeof custom_fields === 'string') {
      try { parsedCustomFields = JSON.parse(custom_fields); } catch { parsedCustomFields = {}; }
    }

    const insertParams = [
      customerCode,
      name,
      city ?? null,
      address ?? null,
      cnic,
      phone,
      email ?? null,
      age ? parseInt(age, 10) : null,
      package_type_id ? parseInt(package_type_id, 10) : null,
      pkgName ?? null,
      registration_date,
      submissionDate,
      monthly_fee,
      status || 'active',
      photoPath,
      parsedCustomFields && Object.keys(parsedCustomFields).length
        ? JSON.stringify(parsedCustomFields)
        : null,
      notes ?? null,
      req.admin.id,
    ];

    const [result] = await connection.execute(
      `INSERT INTO customers
       (customer_code, name, city, address, cnic, phone, email, age,
        package_type_id, package_type_name, registration_date, fee_submission_date,
        monthly_fee, status, photo_path, custom_fields, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      insertParams
    );

    const customerId = result.insertId;

    const [newCustomer] = await connection.execute('SELECT * FROM customers WHERE id = ?', [customerId]);

    const [customFieldsMeta] = await connection.execute(
      'SELECT * FROM custom_form_fields WHERE is_active = 1 ORDER BY display_order'
    );

    const pdfResult = await generateRegistrationPDF(newCustomer[0], customFieldsMeta);
    await connection.execute(
      'UPDATE customers SET registration_pdf_path = ? WHERE id = ?',
      [pdfResult.filepath, customerId]
    );

    await generateFeeRecordsForCustomer(customerId);

    await connection.execute(
      'INSERT INTO alerts (customer_id, alert_type, message) VALUES (?, ?, ?)',
      [customerId, 'registration', `New customer registered: ${name} (${customerCode})`]
    );

    await connection.commit();

    const [finalCustomer] = await pool.execute('SELECT * FROM customers WHERE id = ?', [customerId]);

    res.status(201).json({
      success: true,
      message: 'Customer registered successfully.',
      data: finalCustomer[0],
    });
  } catch (error) {
    await connection.rollback();
    console.error('Create customer error:', error);
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ success: false, message: 'CNIC or phone already registered.' });
    }
    res.status(500).json({ success: false, message: 'Failed to register customer.' });
  } finally {
    connection.release();
  }
};

exports.updateCustomer = async (req, res) => {
  try {
    const { id } = req.params;
    const fields = req.body;

    const [existing] = await pool.execute('SELECT * FROM customers WHERE id = ?', [id]);
    if (!existing.length) {
      return res.status(404).json({ success: false, message: 'Customer not found.' });
    }

    const allowed = [
      'name', 'city', 'address', 'cnic', 'phone', 'email', 'age',
      'package_type_id', 'package_type_name', 'registration_date', 'fee_submission_date',
      'monthly_fee', 'status', 'custom_fields', 'notes',
    ];

    const updates = [];
    const values = [];

    allowed.forEach((field) => {
      if (fields[field] !== undefined) {
        updates.push(`${field} = ?`);
        let value = fields[field];
        if (field === 'custom_fields') {
          value = typeof value === 'string' ? value : JSON.stringify(value);
        } else if (value === '') {
          value = null;
        }
        values.push(value ?? null);
      }
    });

    if (req.file) {
      const customerName = fields.name || existing[0].name;
      if (existing[0].photo_path) {
        deleteFileIfExists(existing[0].photo_path);
      }
      const photoPath = renameUploadedPhoto(req.file, customerName, existing[0].customer_code);
      updates.push('photo_path = ?');
      values.push(photoPath);
    }

    if (!updates.length) {
      return res.status(400).json({ success: false, message: 'No fields to update.' });
    }

    values.push(id);
    await pool.execute(`UPDATE customers SET ${updates.join(', ')} WHERE id = ?`, values);

    if (fields.fee_submission_date !== undefined || fields.monthly_fee !== undefined || fields.registration_date !== undefined) {
      await generateFeeRecordsForCustomer(id);
      await recalculateCustomerFeeDueDates(id);
    }

    const [updated] = await pool.execute('SELECT * FROM customers WHERE id = ?', [id]);
    res.json({ success: true, message: 'Customer updated.', data: updated[0] });
  } catch (error) {
    console.error('Update customer error:', error);
    res.status(500).json({ success: false, message: 'Failed to update customer.' });
  }
};

exports.updateCustomerStatus = async (req, res) => {
  try {
    const { status } = req.body;
    await pool.execute('UPDATE customers SET status = ? WHERE id = ?', [status, req.params.id]);
    res.json({ success: true, message: `Customer status updated to ${status}.` });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update status.' });
  }
};

exports.deleteCustomer = async (req, res) => {
  try {
    await pool.execute('DELETE FROM customers WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Customer deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to delete customer.' });
  }
};
