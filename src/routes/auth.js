import { Router } from 'express';
import { hashPassword } from '../lib/password.js';
import { normalizeEmail, validateRegistration } from '../lib/validation.js';

export function authRouter() {
    const router = Router();
    
    router.get('/', (req, res) => {
        res.redirect('/register');
});

router.get('/register', (req, res) => {
    res.render('register', { errors: [], values: {}});
});

router.post('/register', async (req, res) => {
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
        db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)').run(name, email, passwordHash);
} catch (error) {
    if (String(error).includes('UNIQUE')) {
        return res.status(409).render('register', 
            { errors: ['Este e-mail já está cadastrado. Tente entrar ou recuperar sua senha.'], 
            values: { name, email },
        });
    }
    throw error;
}
    res.render('message', { 
        title: 'Conta criada com sucesso!', 
        message: 'Bem-vindo(a), ' + name + '! Sua conta foi criada com sucesso!',
    });
});
return router;
}