import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepararDemo, CONDOMINIO_ID } from '../scripts/criar-demo-revisao.js';
import { criarBanco } from './_falso.js';

const SENHA = 'Abc123!xyz';
function auth(existente = null) {
  let u = existente;
  return {
    async getUserByEmail() {
      if (!u) throw Object.assign(new Error('x'), { code: 'auth/user-not-found' });
      return u;
    },
    async createUser() {
      return (u = { uid: 'demo1' });
    },
    async updateUser() {
      return u;
    }
  };
}

test('cria condomínio e cliente marcado como demo, sem devolver a senha', async () => {
  const db = criarBanco({ 'servicos/a': { ativo: true } });
  const passos = await prepararDemo({ auth: auth(), db }, { email: 'demo@x.com', senha: SENHA, aplicar: true });
  assert.equal(db.docs.get('users/demo1').demo, true);
  assert.ok(db.docs.has(`condominios/${CONDOMINIO_ID}`));
  assert.equal(db.docs.has('servicos/demo-lavagem'), false);
  assert.doesNotMatch(passos.join(' '), /Abc123/);
});

test('simulação não grava; conta comum e e-mail fora do padrão são recusados', async () => {
  const db = criarBanco({ 'users/u9': { role: 'cliente' } });
  await prepararDemo({ auth: auth(), db }, { email: 'demo@x.com', senha: SENHA });
  assert.equal(db.docs.size, 1);
  await assert.rejects(prepararDemo({ auth: auth({ uid: 'u9' }), db }, { email: 'demo@x.com', senha: SENHA, aplicar: true }));
  await assert.rejects(prepararDemo({ auth: auth(), db }, { email: 'ana@x.com', senha: SENHA }));
});
