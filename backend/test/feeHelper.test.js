const test = require('node:test');
const assert = require('node:assert/strict');
const { parseLocalDate, formatLocalDate, getFeeDueDate } = require('../utils/feeHelper');

test('parseLocalDate normalises strings and Dates to local midnight', () => {
  const d = parseLocalDate('2026-03-15T22:30:00.000Z');
  assert.equal(d.getHours(), 0);
  assert.equal(formatLocalDate(parseLocalDate('2026-03-15')), '2026-03-15');
  assert.equal(parseLocalDate(null), null);
  assert.equal(parseLocalDate('not-a-date'), null);
});

test('due date keeps the anchor day of month', () => {
  assert.equal(formatLocalDate(getFeeDueDate('2026-01-10', '2026-06-01')), '2026-06-10');
});

test('due date clamps to the last day of short months', () => {
  assert.equal(formatLocalDate(getFeeDueDate('2026-01-31', '2026-02-01')), '2026-02-28');
  assert.equal(formatLocalDate(getFeeDueDate('2026-01-31', '2028-02-01')), '2028-02-29'); // leap year
  assert.equal(formatLocalDate(getFeeDueDate('2026-01-31', '2026-04-01')), '2026-04-30');
});
