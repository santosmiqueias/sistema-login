import express from 'express';
import helmet from 'helmet';
import path from 'path';
import { fileURLToPath } from 'node:url';
import { authRouter } from './routes/auth.js';
import { loadSession } from './middleware/session.js';
import { checkOrigin } from './middleware/security.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

export function createApp({ db, config, mailer }) {
    const app = express();

    app.locals.db = db;
    app.locals.config = config;
    app.locals.mailer = mailer;

    app.set('trust proxy', config.trustProxy);
    app.set('view engine', 'ejs');
    app.set('views', path.join(ROOT, 'views'));
    app.disable('x-powered-by');

    app.use(helmet({ referrerPolicy: { policy: 'strict-origin-when-cross-origin' } }));
    app.use(express.static(path.join(ROOT, 'public')));
    app.use(express.urlencoded({ extended: true, limit: '10kb' }));

    app.use(loadSession);

    app.use(checkOrigin);

    app.use(authRouter());
    
    app.use((req, res, next) => {
        res.status(404).render('message', {
            title: 'Página não encontrada',
            message: 'O endereço que você está procurando não existe.',
        });
    });

    app.use((error, req, res, next) => {
        console.error(error);
        res.status(500).render('message', {
            title: 'Erro inesperado',
            message: 'Algo deu errado do nosso lado. Tente novamente em instantes.',
        });
    });

    return app;
}