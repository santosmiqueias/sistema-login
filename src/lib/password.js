import { scrypt, randomBytes , timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);

const PARAMS = { N: 2 ** 15, r: 8, p: 1};
const MAXMEM = 64 * 1024 * 1024;
const KEY_LENGTH = 64;

export async function hashPassword(password) {
    const salt = randomBytes(16);
    const key = await scryptAsync(password, salt, KEY_LENGTH, {...PARAMS, maxmem: MAXMEM});
    return [
        'scrypt',
        PARAMS.N,
        PARAMS.r,
        PARAMS.p,
        salt.toString('base64'),
        key.toString('base64')
    ].join('$');
}

export async function verifyPassword(password, storedhash) {
    const [algorithm, N, r, p, saltB64, keyB64] = storedhash.split('$');
    if (algorithm !== 'scrypt') 
        return false;

        const salt = Buffer.from(saltB64, 'base64');
        const expectedKey = Buffer.from(keyB64, 'base64');

        const key = await scryptAsync(password, salt, expectedKey.length, { 
            N: parseInt(N), 
            r: parseInt(r), 
            p: parseInt(p), 
            maxmem: MAXMEM 
        });

        return timingSafeEqual(key, expectedKey);
    }
    export const DUMMY_HASH = await hashPassword('senha-falsa-so-para-iguaarar-tempo-de-execucao');