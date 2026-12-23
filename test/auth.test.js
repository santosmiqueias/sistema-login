import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../src/db.js';
import { createApp } from '../src/app.js';

const config = {
  env: 'test',
  isProduction: false,
  appUrl: 'http://localhost',
  sessionTtlMs: 60_000,
  resetTokenTtlMs: 60_000,
  trustProxy: false,
};

const sentEmails = [];
const fakeMailer = {
  async sendPasswordReset(to, link) {
    sentEmails.push({ to, link });
  },
};

let server;
let baseUrl;

before(async () => {
  const db = openDatabase(':memory:');
  const app = createApp({ db, config, mailer: fakeMailer });
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = 'http://127.0.0.1:' + server.address().port;
});

after(() => server.close());

function postForm(path, fields, { cookie, origin } = {}) {
  const headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
  if (cookie) headers.Cookie = cookie;
  if (origin) headers.Origin = origin;
  return fetch(baseUrl + path, {
    method: 'POST',
    headers,
    body: new URLSearchParams(fields),
    redirect: 'manual',
  });
}

function get(path, { cookie } = {}) {
  return fetch(baseUrl + path, {
    headers: cookie ? { Cookie: cookie } : {},
    redirect: 'manual',
  });
}

function sessionCookie(response) {
  const setCookie = response.headers.get('set-cookie') ?? '';
  const match = setCookie.match(/sid=[^;]+/);
  return match ? match[0] : null;
}

test('cadastro cria a conta e já deixa logado', async () => {
  const response = await postForm('/register', {
    name: 'Maria',
    email: 'Maria@Exemplo.com',
    password: 'senhaSegura123',
    passwordConfirm: 'senhaSegura123',
  });
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), '/dashboard');

  const setCookie = response.headers.get('set-cookie');
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Lax/i);

  const dashboard = await get('/dashboard', { cookie: sessionCookie(response) });
  assert.equal(dashboard.status, 200);
  assert.match(await dashboard.text(), /Maria/);
});

test('cadastro recusa e-mail repetido e senha curta', async () => {
  const duplicate = await postForm('/register', {
    name: 'Outra Maria',
    email: 'maria@exemplo.com',
    password: 'outraSenha123',
    passwordConfirm: 'outraSenha123',
  });
  assert.equal(duplicate.status, 409);

  const shortPassword = await postForm('/register', {
    name: 'João',
    email: 'joao@exemplo.com',
    password: '123',
    passwordConfirm: '123',
  });
  assert.equal(shortPassword.status, 400);
});

test('nome com HTML aparece escapado (proteção contra XSS)', async () => {
  const response = await postForm('/register', {
    name: '<script>alert(1)</script>',
    email: 'xss@exemplo.com',
    password: 'senhaSegura123',
    passwordConfirm: 'senhaSegura123',
  });
  const page = await (await get('/dashboard', { cookie: sessionCookie(response) })).text();
  assert.ok(!page.includes('<script>alert(1)</script>'));
  assert.ok(page.includes('&lt;script&gt;'));
});

test('dashboard sem login redireciona para /login', async () => {
  const response = await get('/dashboard');
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), '/login');
});

test('senha errada e e-mail inexistente dão a MESMA mensagem', async () => {
  const wrongPassword = await postForm('/login', { email: 'maria@exemplo.com', password: 'errada123' });
  const unknownEmail = await postForm('/login', { email: 'ninguem@exemplo.com', password: 'errada123' });

  assert.equal(wrongPassword.status, 401);
  assert.equal(unknownEmail.status, 401);
  assert.match(await wrongPassword.text(), /Email ou senha incorretos/);
  assert.match(await unknownEmail.text(), /Email ou senha incorretos/);
});

test('logout invalida a sessão no servidor', async () => {
  const login = await postForm('/login', { email: 'maria@exemplo.com', password: 'senhaSegura123' });
  const cookie = sessionCookie(login);

  await postForm('/logout', {}, { cookie });

  const dashboard = await get('/dashboard', { cookie });
  assert.equal(dashboard.status, 302);
});

test('recuperação de senha: fluxo completo', async () => {
  const oldLogin = await postForm('/login', { email: 'maria@exemplo.com', password: 'senhaSegura123' });
  const oldCookie = sessionCookie(oldLogin);

  sentEmails.length = 0;
  const forgot = await postForm('/forgot-password', { email: 'maria@exemplo.com' });
  assert.equal(forgot.status, 200);
  assert.equal(sentEmails.length, 1);
  const token = new URL(sentEmails[0].link).searchParams.get('token');

  const form = await get('/reset-password?token=' + encodeURIComponent(token));
  assert.equal(form.status, 200);

  const reset = await postForm('/reset-password', {
    token,
    password: 'novaSenha456',
    passwordConfirm: 'novaSenha456',
  });
  assert.equal(reset.status, 302);
  assert.equal(reset.headers.get('location'), '/login?msg=password-reset');

  assert.equal((await get('/dashboard', { cookie: oldCookie })).status, 302);

  assert.equal((await postForm('/login', { email: 'maria@exemplo.com', password: 'senhaSegura123' })).status, 401);
  assert.equal((await postForm('/login', { email: 'maria@exemplo.com', password: 'novaSenha456' })).status, 302);

  const reuse = await postForm('/reset-password', {
    token,
    password: 'outraSenha789',
    passwordConfirm: 'outraSenha789',
  });
  assert.equal(reuse.status, 400);
});

test('recuperação com e-mail inexistente responde igual e não envia nada', async () => {
  sentEmails.length = 0;
  const response = await postForm('/forgot-password', { email: 'ninguem@exemplo.com' });
  assert.equal(response.status, 200);
  assert.match(await response.text(), /Se este e-mail estiver cadastrado/);
  assert.equal(sentEmails.length, 0);
});

test('POST vindo de outro site é bloqueado (CSRF)', async () => {
  const response = await postForm(
    '/login',
    { email: 'maria@exemplo.com', password: 'novaSenha456' },
    { origin: 'https://site-malicioso.com' },
  );
  assert.equal(response.status, 403);
});

test('POST vindo do próprio site é aceito', async () => {
  const response = await postForm(
    '/login',
    { email: 'maria@exemplo.com', password: 'novaSenha456' },
    { origin: 'http://localhost' },
  );
  assert.equal(response.status, 302);
});

test('Referrer-Policy não esconde a origem do próprio site', async () => {
  const response = await get('/login');
  assert.equal(response.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
});

test('mensagem da URL não aceita texto arbitrário', async () => {
  const page = await (await get('/login?msg=Ligue+para+o+golpista')).text();
  assert.ok(!page.includes('golpista'));
});