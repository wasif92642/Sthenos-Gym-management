/**
 * Fills the database with realistic FICTIONAL demo data so contributors can see
 * dashboards, charts and AI insights without entering anything by hand.
 *
 *   npm run seed:demo           add demo data (no-op if already present)
 *   npm run seed:demo -- --reset   remove only the demo rows, then add them again
 *
 * Demo members use codes DM0001..., demo expenses are tagged "[demo]". Your real
 * data is never touched. Names, phone numbers and IDs are invented.
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const NAMES = ['Ayesha Khan', 'Omar Farooq', 'Sara Malik', 'Hamza Ali', 'Fatima Noor', 'Bilal Ahmed', 'Zainab Iqbal', 'Usman Tariq',
  'Hira Shah', 'Danish Raza', 'Maryam Aslam', 'Faisal Mehmood', 'Noor Fatima', 'Ibrahim Sheikh', 'Amna Rauf', 'Talha Javed',
  'Rabia Siddiqui', 'Kamran Butt', 'Sana Yousaf', 'Adeel Hussain', 'Iqra Zahid', 'Saad Qureshi', 'Mehwish Anwar', 'Junaid Akhtar',
  'Laiba Imran', 'Rehan Saleem', 'Anum Haider', 'Shoaib Nadeem', 'Komal Ejaz', 'Waqas Rehman'];
const CITIES = ['Lahore', 'Karachi', 'Islamabad', 'Faisalabad', 'Multan'];
const TRAINERS = ['Coach Imran', 'Coach Sana', 'Coach Bilal'];
const CLASS_DEFS = [['Morning Yoga', 1, '07:00', 12], ['HIIT Circuit', 2, '18:30', 15], ['Strength Basics', 3, '19:00', 10], ['Zumba', 4, '18:00', 20],
  ['Boxing Fitness', 6, '17:30', 12], ['Mobility & Stretch', 0, '09:00', 15], ['Spin Class', 2, '07:00', 10]];
const LEAD_DEFS = [['Hassan Raza', 'new', 'Instagram', 'Weight loss', 1], ['Mahnoor Ali', 'contacted', 'Referral', 'Premium', 0], ['Arslan Khan', 'trial', 'Walk-in', 'Strength', 2],
  ['Eman Fatima', 'new', 'Website', 'Yoga', 3], ['Shahzaib Malik', 'contacted', 'Facebook', 'Basic', -1], ['Hoorain Tariq', 'won', 'Referral', 'Premium', null], ['Danial Ahmed', 'lost', 'WhatsApp', 'Basic', null]];
const CATEGORIES = [['rent', 90000], ['salaries', 140000], ['utilities', 32000], ['equipment', 45000], ['maintenance', 12000], ['marketing', 15000], ['supplies', 8000]];

// Small seeded PRNG so every run produces the same gym.
function rng(seed) { let a = seed; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rand = rng(20260612);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const between = (a, b) => a + Math.floor(rand() * (b - a + 1));

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const monthStart = (d, offset = 0) => new Date(d.getFullYear(), d.getMonth() + offset, 1);
const dueFor = (anchorDay, month) => new Date(month.getFullYear(), month.getMonth(), Math.min(anchorDay, new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()));

async function main() {
  const db = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost', port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'sthenos_gym',
  });
  try {
    if (process.argv.includes('--reset')) {
      await db.query("DELETE FROM customers WHERE customer_code LIKE 'DM%'");
      await db.query("DELETE FROM expenses WHERE description LIKE '[demo]%'");
      await db.query("DELETE FROM leads WHERE notes LIKE '[demo]%'");
      await db.query('DELETE FROM classes WHERE trainer IN (?)', [TRAINERS]);
      console.log('Removed previous demo data.');
    }
    const [[have]] = await db.query("SELECT COUNT(*) AS c FROM customers WHERE customer_code LIKE 'DM%'");
    if (have.c > 0) { console.log('Demo data already present. Use --reset to rebuild it.'); return; }

    const [packages] = await db.query('SELECT id, name, default_monthly_fee FROM package_types WHERE is_active = 1');
    if (!packages.length) throw new Error('No packages found. Run `npm run seed` first.');
    const [[admin]] = await db.query("SELECT id FROM admins ORDER BY id LIMIT 1");

    const today = new Date();
    const thisMonth = monthStart(today);
    const members = [];

    for (let i = 0; i < NAMES.length; i += 1) {
      const pkg = pick(packages);
      const joinedMonthsAgo = i < 6 ? between(0, 1) : between(1, 8);   // recent signups + older base
      const reg = new Date(today.getFullYear(), today.getMonth() - joinedMonthsAgo, between(1, 28));
      const status = i % 11 === 10 ? 'inactive' : 'active';
      const [res] = await db.query(
        `INSERT INTO customers (customer_code, name, city, cnic, phone, age, package_type_id, package_type_name,
           registration_date, fee_submission_date, monthly_fee, status, notes, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Demo member', ?)`,
        [`DM${String(i + 1).padStart(4, '0')}`, NAMES[i], pick(CITIES), `99${String(i).padStart(3, '0')}-${String(1000000 + i * 7919).slice(0, 7)}-1`,
          `03${between(0, 4)}${between(10000000, 99999999)}`, between(18, 52), pkg.id, pkg.name,
          ymd(reg), ymd(reg), pkg.default_monthly_fee, status, admin?.id || null]
      );
      members.push({ id: res.insertId, reg, anchor: reg.getDate(), fee: Number(pkg.default_monthly_fee), status, habit: rand() });
    }

    // Fee history: each member has a payment "habit"; a few are chronically late (churn-risk demo).
    let feeRows = 0;
    for (const m of members) {
      for (let month = monthStart(m.reg); month <= thisMonth; month = monthStart(month, 1)) {
        const due = dueFor(m.anchor, month);
        const isCurrent = month.getTime() === thisMonth.getTime();
        const lateHabit = m.habit < 0.18;
        let status; let paidDate = null;
        if (m.status === 'inactive' && !isCurrent) status = 'waived';
        else if (isCurrent) status = due < today ? (rand() < (lateHabit ? 0.9 : 0.25) ? 'overdue' : 'paid') : 'pending';
        else status = lateHabit && rand() < 0.5 ? 'overdue' : 'paid';
        if (status === 'paid') { const p = new Date(due); p.setDate(p.getDate() + (lateHabit ? between(3, 12) : between(-3, 2))); paidDate = p > today ? today : p; }
        await db.query(
          `INSERT IGNORE INTO fee_records (customer_id, fee_month, amount, due_date, status, paid_date, paid_amount, payment_method, marked_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [m.id, ymd(month), m.fee, ymd(due), status, paidDate && `${ymd(paidDate)} 12:00:00`, status === 'paid' ? m.fee : null,
            pick(['cash', 'cash', 'card', 'bank_transfer']), admin?.id || null]
        );
        feeRows += 1;
      }
    }

    // Attendance for the last 30 days: peaks at 6-8am and 5-8pm; late payers visit less.
    let visits = 0;
    for (let d = 29; d >= 0; d -= 1) {
      const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - d);
      if (day.getDay() === 5) continue; // closed Fridays in this fictional gym
      for (const m of members) {
        if (m.status !== 'active' || m.reg > day) continue;
        if (rand() > (m.habit < 0.18 ? 0.12 : 0.5)) continue;
        const hour = rand() < 0.5 ? between(6, 8) : between(17, 20);
        const inAt = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, between(0, 59));
        if (inAt > today) continue;
        const outAt = new Date(inAt.getTime() + between(45, 110) * 60000);
        await db.query('INSERT INTO attendance (customer_id, check_in, check_out, method, marked_by) VALUES (?, ?, ?, ?, ?)',
          [m.id, inAt, outAt < today ? outAt : null, 'code', admin?.id || null]);
        visits += 1;
      }
    }

    // Six months of expenses.
    let expenseRows = 0;
    for (let k = 5; k >= 0; k -= 1) {
      const month = monthStart(today, -k);
      for (const [category, base] of CATEGORIES) {
        if (rand() < 0.15 && !['rent', 'salaries'].includes(category)) continue;
        const date = new Date(month.getFullYear(), month.getMonth(), between(1, 27));
        if (date > today) continue;
        await db.query('INSERT INTO expenses (category, description, amount, expense_date, payment_method, created_by) VALUES (?, ?, ?, ?, ?, ?)',
          [category, `[demo] ${category} ${ymd(month).slice(0, 7)}`, Math.round(base * (0.9 + rand() * 0.25)), ymd(date), pick(['cash', 'bank_transfer']), admin?.id || null]);
        expenseRows += 1;
      }
    }

    // Classes with a few bookings on their next sessions, and a small lead pipeline.
    let bookingRows = 0;
    for (const [name, weekday, time, capacity] of CLASS_DEFS) {
      const [c] = await db.query('INSERT INTO classes (name, trainer, weekday, start_time, duration_min, capacity) VALUES (?, ?, ?, ?, 60, ?)', [name, pick(TRAINERS), weekday, `${time}:00`, capacity]);
      for (let d = 0; d < 7; d += 1) {
        const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + d);
        if (day.getDay() !== weekday) continue;
        for (const m of members.filter((x) => x.status === 'active').slice(0, between(3, Math.min(capacity - 2, 9)))) {
          await db.query('INSERT IGNORE INTO class_bookings (class_id, customer_id, session_date) VALUES (?, ?, ?)', [c.insertId, m.id, ymd(day)]);
          bookingRows += 1;
        }
      }
    }
    for (const [name, status, source, interest, offset] of LEAD_DEFS) {
      const follow = offset === null ? null : ymd(new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset));
      await db.query('INSERT INTO leads (name, phone, source, interest, status, follow_up_date, notes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [name, `03${between(0, 4)}${between(10000000, 99999999)}`, source, interest, status, follow, '[demo] sample lead', admin?.id || null]);
    }

    console.log(`Demo data added: ${members.length} members, ${feeRows} fee records, ${visits} check-ins, ${expenseRows} expenses, ${CLASS_DEFS.length} classes (${bookingRows} bookings), ${LEAD_DEFS.length} leads.`);
    console.log('Open the app and try Dashboard, Attendance, Finance and AI Assistant.');
  } catch (e) {
    console.error('Demo seed failed:', e.message);
    process.exitCode = 1;
  } finally {
    await db.end();
  }
}

main();
