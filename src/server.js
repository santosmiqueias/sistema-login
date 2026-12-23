import { config } from './config.js';
import { openDatabase } from './db.js';
import { createApp } from './app.js';
import { createMailer } from './lib/mailer.js';
import { cleanupExpired } from './middleware/session.js';

const db = openDatabase(config.databaseFile);
const mailer = createMailer(config.smtp);
const app = createApp({ db, config, mailer });

cleanupExpired(db);
setInterval(() => cleanupExpired(db), 60 * 60 * 1000).unref();

const server = app.listen(config.port, () => {
    console.log('Servidor rodando em: ' + config.appUrl);
    if (!config.smtp.host) {
        console.log('SMTP não configurado: os e-mails serão exibidos aqui no terminal');
    }
});

function shutdown() {
    console.log('Encerrando...');
    server.close(() => {
        db.close();
        process.exit(0);
    });
    server.closeIdleConnections();
    setTimeout(() => process.exit(1), 50000).unref();
}