import { generateToken, hashToken } from '../lib/tokens.js';

export const SESSION_COOKIE = 'sid';

// ---------- Funções auxiliares (só usadas aqui dentro, sem export) ----------

function parseCookies(header = '') {
  const cookies = {};
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    cookies[name] = decodeURIComponent(value);
  }
  return cookies;
}

function cookieOptions(config) {
  return {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: 'lax',
    path: '/',
    maxAge: config.sessionTtlMs,
  };
}

// ---------- Criar e destruir sessão ----------

export function createSession(req, res, userId) {
  const { db, config } = req.app.locals;
  const token = generateToken();
  const now = Date.now();

  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
  ).run(hashToken(token), userId, now + config.sessionTtlMs, now);

  res.cookie(SESSION_COOKIE, token, cookieOptions(config));
}

export function destroySession(req, res) {
  const { db, config } = req.app.locals;
  const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];

  if (token) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
  }

  const { maxAge, ...options } = cookieOptions(config);
  res.clearCookie(SESSION_COOKIE, options);
}

// ---------- Middlewares ----------

export function loadSession(req, res, next) {
  const { db } = req.app.locals;
  const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];

  req.user = null;

  if (token) {
    const user = db
      .prepare(
        'SELECT users.id, users.name, users.email ' +
          'FROM sessions JOIN users ON users.id = sessions.user_id ' +
          'WHERE sessions.token_hash = ? AND sessions.expires_at > ?',
      )
      .get(hashToken(token), Date.now());

    req.user = user ?? null;
  }

  res.locals.user = req.user;
  next();
}

export function requireAuth(req, res, next) {
  if (!req.user) return res.redirect('/login');
  next();
}

export function requireGuest(req, res, next) {
  if (req.user) return res.redirect('/dashboard');
  next();
}

export function destroyAllSessionsOfUser(db, userId) {
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
}

export function cleanupExpired(db) {
  const now = Date.now();
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
  db.prepare('DELETE FROM password_resets WHERE expires_at <= ? OR used_at IS NOT NULL').run(now);
}