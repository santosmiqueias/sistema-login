// --------------- VERIFICAÇÃO DE ORIGEM (CONTRA CSRF) ---------------

export function checkOrigin(req, res, next) {
    if (req.method === 'GET' || req.method === 'HEAD') return next();

    const origin = req.get('Origin');
    const expected = new URL(req.app.locals.config.appUrl).origin;

    if(origin && origin !== expected) {
        return res.status(403).render('message', {
            title: 'Requisição bloqueada',
            message: 'Esta requisição veio de outro site e foi bloqueada por segurança.',
        });
    }

    next();
}

// --------------- LIMITE DE TENTATIVAS (CONTRA FORÇA BRUTA) ---------------

export function rateLimit({ windowMs, max}) {
    const hits = new Map();

    setInterval(() => {
        const now = Date.now();
        for (const [key, entry] of hits) {
            if (entry.resetAt <= now) hits.delete(key);
        }
    }, 60_000).unref();

    return function rateLimitMiddleware(req, res, next) {
        const now = Date.now();
        const key = req.ip;
        let entry = hits.get(key);

        if (!entry || entry.resetAt <= now) {
            entry = { count: 0, resetAt: now + windowMs };
            hits.set(key, entry);
        }

        entry.count += 1;

        if (entry.count > max) {
            res.set('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
            return res.status(429).render('message', {
                title: 'Muitas tentativas',
                message: 'Você fez muitas tentativas. Aguarde alguns minutos e tente de novo.',
            });
        }
        next();
    };
}