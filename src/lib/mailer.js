import nodemailer from 'nodemailer';

export function createMailer(smtp) {
    // MODO DESENVOLVIMENTO: SEM SMTP, SÓ MOSTRA O E-MAIL NO TERMINAL
    if( !smtp.host){
        return {
            async sendPasswordReset(to, link) {
                console.log('\n========== E-MAIL (modo desenvolvimento) ==========');
                console.log('Para: ' + to);
                console.log('Assunto: Redefinição de senha');
                console.log('Link: ' + link);
                console.log('====================================================\n');
            },
        };
    }

    // MODO REAL: CONECTA NUM SERVIDOR SMTP
    const transporter = nodemailer.createTransport({
        host: smtp.host,
        port: smtp.port,
        secure: smtp.port === 465,
        auth: { user: smtp.user, pass: smtp.pass },
    });

    return {
        async sendPasswordReset(to, link) {
            await transporter.sendMail({
                from: smtp.from,
                to,
                subject: 'Redefinação de senha',
                text:
                'Recebemos um pedido para redefinir sua senha.\n\n' + 
                'Abra este link para criar uma nova senha (vale por 30 minutos):\n' + link + '\n\n' + 
                'Se não foi você, ignore este e-mail. Sua senha continua a mesma.',
                html:
                '<p>Recebemos um pedido para redefinir sua senha.</p>' + 
                '<p><a href="'+ link + '">Clique aqui para criar uma nova senha</a> (vale por 30 minutos).</p>' +
                '<p>Se não foi você, ignore este e-mail. Sua senha continua a mesma.</p>',
            });
        },
    };
}