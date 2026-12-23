import { Router } from 'express';
import { hashPassword, verifyPassword, DUMMY_HASH } from '../lib/password.js';
import { normalizeEmail, validateRegistration } from '../lib/validation.js';
import { createSession, destroySession, requireAuth, requireGuest } from '../middleware/session.js';
import { rateLimit } from '../middleware/security.js';

const LOGIN_MESSAGES = {
    'logged-out': 'Você saiu da conta.',
};

export function authRouter() {
    const router = Router();

    const loginLimiter = rateLimit({ windowMs: 15 * 60_000, max: 10 });
    const registerLimiter = rateLimit({ windowMs: 15 * 60_000, max: 5});
    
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

return router;
}
