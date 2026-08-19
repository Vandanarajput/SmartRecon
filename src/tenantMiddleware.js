const jwt = require('jsonwebtoken');
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function jwtSecret() {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error('JWT_SECRET is not configured');
  return s;
}

/**
 * Wraps each request in a DB transaction so `SET LOCAL app.current_tenant_id`
 * actually persists for the RLS policies. Uses parameterized set_config to
 * prevent SQL injection via forged JWTs.
 */
async function saasTenantMiddleware(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authorization Bearer token required.' });
  }

  let decoded;
  try {
    decoded = jwt.verify(authHeader.slice(7), jwtSecret());
  } catch {
    return res.status(403).json({ error: 'Invalid or expired token.' });
  }

  if (!decoded.tenant_id || !UUID_RE.test(decoded.tenant_id)) {
    return res.status(403).json({ error: 'Invalid tenant context.' });
  }

  req.user = decoded;
  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.current_tenant_id', $1, true)`, [decoded.tenant_id]);
    req.dbClient = client;

    let responded = false;
    const finish = async (commit) => {
      if (responded) return;
      responded = true;
      try {
        await client.query(commit ? 'COMMIT' : 'ROLLBACK');
      } catch (err) {
        console.error('[TenantMW] tx finalize error:', err.message);
      } finally {
        client.release();
      }
    };

    res.on('finish', () => finish(res.statusCode < 400));
    res.on('close', () => finish(false));
    next();
  } catch (err) {
    if (client) {
      try { await client.query('ROLLBACK'); } catch {}
      client.release();
    }
    console.error('[TenantMW] setup failed:', err);
    return res.status(500).json({ error: 'Failed to establish tenant context.' });
  }
}

module.exports = { saasTenantMiddleware, pool };
