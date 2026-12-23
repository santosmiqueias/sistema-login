import { Router } from 'express';
import { hashPassword, verifyPassword, DUMMY_HASH } from '../lib/password.js';
import { normalizeEmail, validateRegistration, validateNewPassword } from '../lib/validation.js';
import { 
    createSession, 
    destroySession, 
    destroyAllSessionsOfUser,
    requireAuth, 
    requireGuest 
} from '../middleware/session.js';
import { rateLimit } from '../middleware/security.js';
import { generateToken, hashToken } from '../lib/tokens.js';

const LOGIN_MESSAGES = {
    'logged-out': 'Você saiu da conta.',
    'password-reset': 'Senha alterada com sucesso. Entre com a nova senha.',
};

export function authRouter() {
    const router = Router();

    const loginLimiter = rateLimit({ windowMs: 15 * 60_000, max: 10 });
    const registerLimiter = rateLimit({ windowMs: 15 * 60_000, max: 5});
    const forgotLimiter = rateLimit({ windowMs: 15 * 60_000, max: 5 });
    
    router.get('/', (req, res) => {
        res.redirect(req.user ? '/dashboard' : '/login');
});

// ---------- CADASTRO ----------
router.get('/register', requireGuest, (req, res) => {
    res.render('register', { errors: [], values: {} });
});

router.post('/register', requireGuest, registerLimiter, async (req, res) => {
    const { db} = req.app.locals;

    const name = String(req.body.name ?? '').trim();
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password ?? '');
    const passwordConfirm = String(req.body.passwordConfirm ?? '');

    const errors = validateRegistration({ name, email, password, passwordConfirm });
    if (errors.length > 0) {
        return res.status(400).render('register', { errors, values: { name, email }});
    }

    const passwordHash = await hashPassword(password);

    try {
        const { id } = db
        .prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?) RETURNING id')
        .get(name, email, passwordHash);

        createSession(req, res, id);
        return res.redirect('/dashboard');
    } catch (error) {
    if (String(error.message).includes('UNIQUE')) {
        return res.status(409).render('register', { 
            errors: ['Este e-mail já está cadastrado. Tente entrar ou recuperar sua senha.'], 
            values: { name, email },
        });
    }
    throw error;
    }
});

// ---------- LOGIN ----------
router.get('/login', requireGuest, (req, res) => {
    const notice = LOGIN_MESSAGES[req.query.msg] ?? null;
    res.render('login', { error: null, notice, values: {} });
});

router.post('/login', requireGuest, loginLimiter, async (req, res) => {
    const { db } = req.app.locals;
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password ?? '').slice(0, 128);

    const user = db.prepare('SELECT id, password_hash FROM users WHERE email = ?').get(email);

    const passwordOk = await verifyPassword(password, user?.password_hash ?? DUMMY_HASH);

    if(!user || !passwordOk) {
        return res.status(401).render('login', {
            error: 'Email ou senha incorretos.',
            notice: null,
            values: { email },
        });
    }

    createSession(req, res, user.id);
    res.redirect('/dashboard');
});

// ---------- LOGOUT ----------
router.post('/logout', (req, res) => {
    destroySession(req, res);
    res.redirect('/login?msg=logged-out');
});

// ---------- ÁREA LOGADA ----------
router.get('/dashboard', requireAuth, (req, res) => {
    res.render('dashboard');
});

  // ---------- ESQUECI MINHA SENHA ----------
  router.get('/forgot-password', (req, res) => {
    res.render('forgot-password', { sent: false });
  });

  router.post('/forgot-password', forgotLimiter, (req, res) => {
    const { db, config, mailer } = req.app.locals;
    const email = normalizeEmail(req.body.email);

    const user = db.prepare('SELECT id, email FROM users WHERE email = ?').get(email);

    if (user) {
      db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(user.id);

      const token = generateToken();
      db.prepare(
        'INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?, ?, ?)',
      ).run(hashToken(token), user.id, Date.now() + config.resetTokenTtlMs);

      const link = config.appUrl + '/reset-password?token=' + encodeURIComponent(token);

      mailer.sendPasswordReset(user.email, link).catch((error) => {
        console.error('Falha ao enviar e-mail de recuperação:', error);
      });
    }

    res.render('forgot-password', { sent: true });
  });

  // ---------- REDEFINIR SENHA ----------
  function findValidReset(db, token) {
    if (typeof token !== 'string' || token.length === 0) return null;
    return (
      db
        .prepare(
          'SELECT token_hash, user_id FROM password_resets ' +
            'WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?',
        )
        .get(hashToken(token), Date.now()) ?? null
    );
  }

  function renderInvalidLink(res) {
    return res.status(400).render('message', {
      title: 'Link inválido',
      message: 'Este link de recuperação é inválido, já foi usado ou expirou. Peça um novo.',
      link: { href: '/forgot-password', text: 'Pedir novo link' },
    });
  }

  router.get('/reset-password', (req, res) => {
    const { db } = req.app.locals;
    const token = req.query.token;

    if (!findValidReset(db, token)) return renderInvalidLink(res);

    res.render('reset-password', { token, errors: [] });
  });

  router.post('/reset-password', async (req, res) => {
    const { db } = req.app.locals;
    const token = String(req.body.token ?? '');
    const password = String(req.body.password ?? '');
    const passwordConfirm = String(req.body.passwordConfirm ?? '');

    const reset = findValidReset(db, token);
    if (!reset) return renderInvalidLink(res);

    const errors = validateNewPassword(password, passwordConfirm);
    if (errors.length > 0) {
      return res.status(400).render('reset-password', { token, errors });
    }

    const passwordHash = await hashPassword(password);

    db.exec('BEGIN');
    try {
      const { changes } = db
        .prepare('UPDATE password_resets SET used_at = ? WHERE token_hash = ? AND used_at IS NULL')
        .run(Date.now(), reset.token_hash);
      if (changes === 0) throw new Error('Link de recuperação já utilizado');

      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, reset.user_id);

      destroyAllSessionsOfUser(db, reset.user_id);

      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }

    res.redirect('/login?msg=password-reset');
  });
  
return router;
}
