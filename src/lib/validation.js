const PASSWORD_MIN = 8;
const PASSWORD_MAX = 128;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(value){
    return String(value ?? '').trim().toLowerCase();
}

export function validateRegistration({ name, email, password, passwordConfirm }) {
    const errors = [];

    if(name.length < 2 || name.length > 100) {
        errors.push('O nome precisa ter entre 2 e 100 caracteres.');
    }
    if(!EMAIL_REGEX.test(email) || email.length > 254) {
        errors.push('Digite um e-mail válido.');
    }
    errors.push(...validateNewPassword(password, passwordConfirm));
    return errors;
}

export function validateNewPassword(password, passwordConfirm) {
    const errors = [];

    if(password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) {
        errors.push('A senha precisa ter entre ' + PASSWORD_MIN + ' e ' + PASSWORD_MAX + ' caracteres.');
        }
        if(password !== passwordConfirm) {
            errors.push('As senhas não conferem.');
        }
        return errors;
    }