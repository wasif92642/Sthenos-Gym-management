/** Normalise a phone number to digits-only international format (for wa.me links). */
function toWhatsAppNumber(phone, defaultCountryCode) {
  const digits = String(phone || '').replace(/[^\d+]/g, '');
  if (!digits) return null;
  if (digits.startsWith('+')) return digits.slice(1);
  if (digits.startsWith('00')) return digits.slice(2);
  const cc = String(defaultCountryCode || '').replace(/\D/g, '');
  if (digits.startsWith('0') && cc) return cc + digits.slice(1);
  return digits;
}

module.exports = { toWhatsAppNumber };
