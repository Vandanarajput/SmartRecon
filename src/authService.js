const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const BCRYPT_ROUNDS = 10;
const TOKEN_TTL = '24h';

function jwtSecret() {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error('JWT_SECRET is not configured');
  return s;
}

async function hashPassword(plain) {
  if (!plain || plain.length < 8) {
    const err = new Error('Password must be at least 8 characters');
    err.statusCode = 400;
    throw err;
  }
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

function issueToken(user) {
  return jwt.sign(
    { id: user.id, tenant_id: user.tenant_id, role: user.role, email: user.email },
    jwtSecret(),
    { expiresIn: TOKEN_TTL }
  );
}

async function login({ email, password, subdomain }) {
  if (!email || !password) {
    const err = new Error('email and password are required');
    err.statusCode = 400;
    throw err;
  }

  const params = [email.toLowerCase()];
  let sql = `SELECT u.id, u.tenant_id, u.email, u.role, u.password_hash, t.custom_subdomain
               FROM users u
               JOIN tenants t ON t.id = u.tenant_id
              WHERE LOWER(u.email) = $1`;
  if (subdomain) {
    params.push(subdomain.toLowerCase());
    sql += ` AND t.custom_subdomain = $2`;
  }

  const res = await pool.query(sql, params);

  if (res.rowCount === 0) {
    const err = new Error('Invalid credentials');
    err.statusCode = 401;
    throw err;
  }
  if (res.rowCount > 1) {
    const err = new Error('Email belongs to multiple agencies. Include subdomain to disambiguate.');
    err.statusCode = 409;
    err.subdomains = res.rows.map((r) => r.custom_subdomain);
    throw err;
  }

  const user = res.rows[0];
  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) {
    const err = new Error('Invalid credentials');
    err.statusCode = 401;
    throw err;
  }

  const token = issueToken(user);
  return {
    token,
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      tenant_id: user.tenant_id,
      subdomain: user.custom_subdomain
    }
  };
}

module.exports = { login, hashPassword, issueToken };
