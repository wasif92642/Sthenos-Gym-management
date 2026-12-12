const audit = require('../services/audit');

// Mutations that are not state changes worth recording.
const SKIP = [
  /^\/api\/ai\/(chat|reminder|reminders|workout-plan|notifications|config\/test)/,
  /^\/api\/attendance/,
  /^\/api\/templates\/preview/,
  /^\/api\/auth\/login/,
  /^\/api\/admin\/restore/,        // recorded explicitly by the controller
  /^\/api\/payments\/(webhook|fees)/, // recorded explicitly (link creation) / not user-driven
];

const VERB = { POST: 'create', PUT: 'update', PATCH: 'update', DELETE: 'delete' };

/**
 * Records every successful state-changing API call with who/what/where.
 * Request bodies are intentionally NOT stored (they can contain passwords or keys).
 */
function auditMutations(req, res, next) {
  if (!VERB[req.method]) return next();

  res.on('finish', () => {
    if (res.statusCode >= 400 || !req.admin) return;
    const path = req.originalUrl.split('?')[0];
    if (SKIP.some((re) => re.test(path))) return;

    const parts = path.replace(/^\/api\//, '').split('/').filter(Boolean);
    const entity = parts[0] || 'unknown';
    const idPart = parts.find((p, i) => i > 0 && /^\d+$/.test(p));
    const sub = parts.slice(1).filter((p) => !/^\d+$/.test(p))[0];
    const action = sub ? `${entity}.${sub}` : `${entity}.${VERB[req.method]}`;

    audit.record({
      adminId: req.admin.id,
      username: req.admin.username,
      action,
      entity,
      entityId: idPart || null,
      method: req.method,
      path,
      status: res.statusCode,
      ip: req.ip,
    });
  });
  next();
}

module.exports = { auditMutations };
