# 🔐 Sistema de Login

![Testes](https://github.com/santosmiqueias/sistema-login/actions/workflows/test.yml/badge.svg)

Sistema de autenticação completo em **Node.js**, com cadastro, login, sessão e recuperação de senha por e-mail. Construído do zero para estudo, com foco em **segurança**.

## Funcionalidades

- **Cadastro** com validação no servidor e e-mail único garantido pelo banco
- **Login** com mensagem genérica, sem revelar se o e-mail existe
- **Sessão** com cookie `HttpOnly` + `SameSite`, guardada no banco, expirando em 7 dias
- **Logout** que invalida a sessão no servidor, e não só no navegador
- **Recuperação de senha** por e-mail, com link de uso único que expira em 30 minutos
- Troca de senha **derruba todas as sessões** abertas da conta
- **Limite de tentativas** no login, no cadastro e na recuperação
- **12 testes automáticos** rodando no GitHub Actions

## Decisões de segurança

| Ameaça | Defesa |
|---|---|
| Vazamento do banco expõe senhas | Hash **scrypt** com sal por usuário |
| Vazamento do banco expõe sessões e links | Só o **hash SHA-256** dos tokens é salvo |
| Descobrir quais e-mails têm conta | Mensagens genéricas e tempo de resposta igualado |
| Força bruta de senha | Limite de tentativas por IP |
| Roubo de cookie via XSS | Cookie `HttpOnly` e escape automático do EJS |
| CSRF | Cookie `SameSite=Lax` + verificação do cabeçalho `Origin` |
| SQL Injection | Consultas parametrizadas (`?`) |
| Link de recuperação reutilizado | Marcado como usado dentro de uma transação |
| Host Header Injection no e-mail | Link montado com `APP_URL` fixo |

## Tecnologias

- **Node.js 22**, com os módulos nativos `node:sqlite`, `node:crypto` e `node:test`
- **Express 5**, **EJS**, **Nodemailer** e **Helmet**

## Como rodar

Requer **Node.js 22.13 ou mais novo**.

```bash
git clone https://github.com/santosmiqueias/sistema-login.git
cd sistema-login
npm install
cp .env.example .env
npm run dev
```

Abra http://localhost:3000. Sem SMTP configurado, o e-mail de recuperação aparece **no terminal**.

```bash
npm test   # roda os testes automáticos
```

## O que aprendi

Construí este projeto do zero, etapa por etapa, digitando cada linha para entender
o que ela faz. Os principais aprendizados:

- **Senha nunca é salva em texto puro.** Uso o scrypt com um sal aleatório por
  usuário. O hash é lento de propósito: nos testes, as rotas que mexem com senha
  levam cerca de 100 ms, enquanto as outras levam menos de 10 ms. Para o usuário,
  isso não faz diferença; para quem tenta adivinhar bilhões de senhas, faz toda.

- **Mensagens de erro também são uma questão de segurança.** "E-mail não
  encontrado" parece mais amigável, mas revela quem tem conta no site. Por isso o
  login e a recuperação de senha respondem sempre igual, e até o tempo de resposta
  é igualado. Para provar o valor dos testes, troquei a mensagem de propósito e
  vi o teste falhar na hora.

- **Um token é como uma chave: guardo só o hash dele.** Sessões e links de
  recuperação usam tokens aleatórios de 256 bits, e o banco guarda apenas o hash
  SHA-256. Se o banco vazar, os tokens não servem para nada.

- **Transações evitam estados pela metade.** Na troca de senha, marcar o link
  como usado, salvar a senha nova e derrubar as sessões acontecem juntos, ou
  nada acontece. Também aprendi a tratar a condição de corrida de dois cliques
  simultâneos no mesmo link.

- **Nunca confiar no que vem da requisição.** O link do e-mail é montado com o
  APP_URL da configuração, e não com o cabeçalho Host, que pode ser forjado.
  O POST valida o token de novo, mesmo que o GET já tenha validado.

- **Ler mensagens de erro é uma habilidade.** Aprendi a ler o stack trace de
  baixo para cima e a ir direto ao arquivo e à linha. Vários bugs reais deste
  projeto foram detalhes: um `name` de formulário diferente do `req.body`, um
  middleware de sessão que não foi registrado, e uma variável usada numa página
  onde ela podia ser `null`.

- **Testes automáticos dão segurança para mudar o código.** Os 12 testes
  substituem cerca de 10 minutos de cliques no navegador e rodam em 2 segundos,
  aqui e no GitHub Actions, a cada push.

## Licença

MIT