const pool = require('../config/db');
const { createBox } = require('../utils/secretBox');
const { getGymSettings } = require('../utils/templateRenderer');
const { toWhatsAppNumber } = require('../utils/phone');
const stripe = require('../services/stripe');
const { settleFee } = require('../services/settle');
const audit = require('../services/audit');

const box = createBox('sthenos-payments');
const KEY_RE = /^(sk|rk)_(test|live)_[A-Za-z0-9]{16,}$/;
const WHSEC_RE = /^whsec_[A-Za-z0-9+/=_-]{16,}$/;
const LINK_REUSE_MS = 20 * 3600 * 1000;

async function loadConfig() {
  const [rows] = await pool.execute('SELECT * FROM payment_config WHERE id = 1');
  return rows[0] || null;
}

const publicConfig = (row) => ({
  enabled: Boolean(row?.enabled),
  hasKey: Boolean(row?.secret_key_enc),
  keyHint: row?.key_hint || null,
  mode: row?.secret_key_enc ? (box.decrypt(row.secret_key_enc) || '').includes('_live_') ? 'live' : 'test' : null,
  hasWebhookSecret: Boolean(row?.webhook_secret_enc),
  webhookPath: '/api/payments/webhook',
});

exports.status = async (req, res) => {
  const row = await loadConfig();
  res.json({ success: true, data: { enabled: Boolean(row?.enabled && row.secret_key_enc) } });
};

exports.getConfig = async (req, res) => {
  res.json({ success: true, data: publicConfig(await loadConfig()) });
};

exports.saveConfig = async (req, res) => {
  try {
    const { secret_key: secretKey, webhook_secret: webhookSecret, enabled } = req.body;
    const sets = []; const params = [];

    if (secretKey) {
      if (!KEY_RE.test(String(secretKey).trim())) {
        return res.status(400).json({ success: false, message: 'That does not look like a Stripe secret key (sk_test_… or sk_live_…).' });
      }
      const k = String(secretKey).trim();
      sets.push('secret_key_enc = ?', 'key_hint = ?'); params.push(box.encrypt(k), `…${k.slice(-4)}`);
    }
    if (webhookSecret) {
      if (!WHSEC_RE.test(String(webhookSecret).trim())) {
        return res.status(400).json({ success: false, message: 'That does not look like a Stripe webhook signing secret (whsec_…).' });
      }
      sets.push('webhook_secret_enc = ?'); params.push(box.encrypt(String(webhookSecret).trim()));
    }
    if (enabled !== undefined) { sets.push('enabled = ?'); params.push(enabled ? 1 : 0); }

    await pool.execute('INSERT IGNORE INTO payment_config (id) VALUES (1)');
    if (sets.length) await pool.execute(`UPDATE payment_config SET ${sets.join(', ')} WHERE id = 1`, params);

    const row = await loadConfig();
    if (row.enabled && !(row.secret_key_enc && row.webhook_secret_enc)) {
      await pool.execute('UPDATE payment_config SET enabled = 0 WHERE id = 1');
      return res.status(400).json({ success: false, message: 'Add both the secret key and the webhook signing secret before enabling payments.' });
    }
    res.json({ success: true, data: publicConfig(await loadConfig()) });
  } catch (error) {
    console.error('Payment config error:', error);
    res.status(500).json({ success: false, message: 'Failed to save payment settings.' });
  }
};

exports.removeKeys = async (req, res) => {
  await pool.execute('UPDATE payment_config SET secret_key_enc = NULL, webhook_secret_enc = NULL, key_hint = NULL, enabled = 0 WHERE id = 1');
  res.json({ success: true, data: publicConfig(await loadConfig()) });
};

exports.testConnection = async (req, res) => {
  const row = await loadConfig();
  const key = row?.secret_key_enc && box.decrypt(row.secret_key_enc);
  if (!key) return res.status(400).json({ success: false, message: 'Save a Stripe secret key first.' });
  try {
    await stripe.checkBalance(key);
    res.json({ success: true, message: 'Connected to Stripe.' });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

/** Create (or reuse) a hosted payment link for one unpaid fee. */
exports.createLink = async (req, res) => {
  try {
    const row = await loadConfig();
    const key = row?.enabled && row.secret_key_enc && box.decrypt(row.secret_key_enc);
    if (!key) return res.status(400).json({ success: false, message: 'Online payments are not enabled. Connect Stripe in Settings.' });

    const [fees] = await pool.execute(
      `SELECT fr.id, fr.amount, fr.status, fr.fee_month, c.name, c.phone, c.email, c.customer_code
       FROM fee_records fr JOIN customers c ON fr.customer_id = c.id WHERE fr.id = ?`, [req.params.id]
    );
    if (!fees.length) return res.status(404).json({ success: false, message: 'Fee record not found.' });
    const fee = fees[0];
    if (!['pending', 'overdue'].includes(fee.status)) {
      return res.status(400).json({ success: false, message: `This fee is already ${fee.status}.` });
    }

    const settings = await getGymSettings();
    const currency = String(settings.currency || 'PKR').toUpperCase();
    const monthLabel = new Date(fee.fee_month).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

    const [open] = await pool.execute(
      "SELECT url, created_at FROM payment_links WHERE fee_record_id = ? AND status = 'open' AND currency = ? AND amount = ? ORDER BY id DESC LIMIT 1",
      [fee.id, currency, fee.amount]
    );
    let url = open[0] && Date.now() - new Date(open[0].created_at).getTime() < LINK_REUSE_MS ? open[0].url : null;

    if (!url) {
      const base = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '');
      let session;
      try {
        session = await stripe.createCheckoutSession(key, {
          amount: fee.amount, currency,
          productName: `${settings.gym_name || 'Gym'} membership fee - ${monthLabel}`,
          description: `${fee.name} (${fee.customer_code})`,
          feeRecordId: fee.id, customerEmail: fee.email || undefined,
          successUrl: `${base}/pay/success`, cancelUrl: `${base}/pay/cancelled`,
        });
      } catch (error) {
        return res.status(502).json({ success: false, message: `Stripe: ${error.message}` });
      }
      url = session.url;
      await pool.execute(
        'INSERT INTO payment_links (fee_record_id, session_id, url, amount, currency, created_by) VALUES (?, ?, ?, ?, ?, ?)',
        [fee.id, session.id, url, fee.amount, currency, req.admin.id]
      );
      await audit.record({ adminId: req.admin.id, username: req.admin.username, action: 'payments.link_created', entity: 'fees', entityId: String(fee.id), ip: req.ip });
    }

    const wa = toWhatsAppNumber(fee.phone, settings.default_country_code);
    const text = `Hi ${fee.name}, your ${monthLabel} membership fee (${currency} ${Number(fee.amount).toLocaleString('en-US')}) can be paid securely online here: ${url}`;
    res.json({
      success: true,
      data: { url, amount: Number(fee.amount), currency, message: text, whatsappUrl: wa ? `https://wa.me/${wa}?text=${encodeURIComponent(text)}` : null },
    });
  } catch (error) {
    console.error('Create link error:', error);
    res.status(500).json({ success: false, message: 'Failed to create payment link.' });
  }
};

/** Stripe → us. Mounted with express.raw so the signature covers the exact bytes. */
exports.webhook = async (req, res) => {
  try {
    const row = await loadConfig();
    const secret = row?.webhook_secret_enc && box.decrypt(row.webhook_secret_enc);
    const raw = req.body instanceof Buffer ? req.body.toString('utf8') : '';
    if (!secret || !stripe.verifySignature(raw, req.get('stripe-signature'), secret)) {
      return res.status(400).json({ success: false, message: 'Invalid signature.' });
    }

    const event = JSON.parse(raw);
    const session = event.data?.object;
    const sessionId = session?.id;

    if (['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event.type) && session?.payment_status === 'paid') {
      const [links] = await pool.execute('SELECT * FROM payment_links WHERE session_id = ?', [sessionId]);
      const link = links[0];
      if (link && link.status === 'open') {
        if (session.amount_total !== stripe.toMinorUnits(link.amount, link.currency)
          || String(session.currency).toUpperCase() !== link.currency) {
          console.error(`Stripe amount mismatch for session ${sessionId}`);
          await audit.record({ username: 'stripe', action: 'payments.amount_mismatch', entity: 'fees', entityId: String(link.fee_record_id) });
          return res.json({ received: true });
        }
        const [claim] = await pool.execute("UPDATE payment_links SET status = 'paid', paid_at = NOW() WHERE id = ? AND status = 'open'", [link.id]);
        if (claim.affectedRows) {
          const settled = await settleFee(link.fee_record_id, {
            method: 'card', amount: link.amount, notes: `Stripe ${session.payment_intent || sessionId}`,
          });
          await audit.record({ username: 'stripe', action: settled ? 'payments.stripe_paid' : 'payments.stripe_duplicate', entity: 'fees', entityId: String(link.fee_record_id) });
        }
      }
    } else if (event.type === 'checkout.session.expired') {
      await pool.execute("UPDATE payment_links SET status = 'expired' WHERE session_id = ? AND status = 'open'", [sessionId]);
    }
    res.json({ received: true });
  } catch (error) {
    console.error('Stripe webhook error:', error);
    res.status(500).json({ success: false });
  }
};
