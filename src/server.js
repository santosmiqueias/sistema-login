import { config } from './config.js';
import { openDatabase } from './db.js';
import { createApp } from './app.js';

const db = openDatabase(config.databaseFile);
const app = createApp({ db, config });

const server = app.listen(config.port, () => {
    console.log('Servidor rodando em: ' + config.appUrl);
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