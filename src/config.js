const env = process.env.NODE_ENV ?? 'development';

export const config = {
    env,
    isProduction: env == 'production',
    port: Number(process.env.PORT ?? 3000),
    appUrl: process.env.APP_URL ?? 'http://localhost:3000',
    databaseFile: process.env.DATABASE_FILE ?? 'data.db',
    sessionTtlMs: 7 * 24 * 30 * 60 * 1000, // 7 dias
    resetTokenTtlMs: 30 * 60 * 1000, // 30 minutos
    smtp: {
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT ?? 587),
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
        from: process.env.SMTP_MAIL_FROM ?? 'Sistema de Login <no-reply@localhost>',
    },
    trustProxy: process.env.TRUST_PROXY === 'true',
};