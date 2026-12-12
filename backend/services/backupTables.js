/**
 * Tables included in backup/restore, in dependency order (parents first).
 * Staff accounts, AI/payment secrets, audit log and automation output are deliberately excluded.
 */
const TABLES = [
  'package_types', 'custom_form_fields', 'gym_settings', 'pdf_templates',
  'customers', 'fee_records', 'attendance', 'expenses',
  'membership_freezes', 'classes', 'class_bookings', 'leads', 'payment_links',
];

// Columns that reference admins(id); cleared on restore if that admin does not exist here.
const ADMIN_REFS = [['customers', 'created_by'], ['fee_records', 'marked_by'], ['attendance', 'marked_by'],
  ['expenses', 'created_by'], ['membership_freezes', 'created_by'], ['leads', 'created_by'], ['payment_links', 'created_by']];

module.exports = { TABLES, ADMIN_REFS };
