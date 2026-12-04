import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import { excluirConta, NOME_ANONIMO, MENSAGEM_PAGO } from '../_lib/conta.js';
import { clientSecretApple, configApple } from '../_lib/apple.js';
import { configAsaasSandbox } from '../_lib/asaas.js';
import { bearer, criarBanco, status } from './_falso.js';

const AGORA = new Date('2026-12-01T12:00:00Z');
const FUTURO = new Date('2026-12-10T12:00:00Z');
const PASSADO = new Date('2026-11-01T12:00:00Z');
const ENV = { ASAAS_API_KEY: 'chave-sandbox' };

function cenario({ perfil = { role: 'cliente', nome: 'Ana', email: 'ana@x.com' }, provedores = ['password'], authTime = AGORA.getTime() / 1000 - 30, env = ENV, falhaFotos = 0, falhaAsaas = false } = {}) {
  const base = (extra) => ({ clienteId: 'ana', clienteNome: 'Ana', veiculo: { modelo: 'Gol', placa: 'ABC1D23' }, observacoes: 'portão 2', checklist: { fotos: { antes_frente: { path: 'x' } } }, total: 5000, data: '2026-12-10', ...extra });
  const db = criarBanco({
    ...(perfil ? { 'users/ana': perfil } : {}),
    'users/bia': { role: 'cliente', nome: 'Bia' },
    'agendamentos/fut': base({ status: 'agendado', inicio: FUTURO, vagaId: 'c_1', vagasIds: ['c_1', 'c_2', 'c_3'], pagamento: { status: 'pendente', checkoutId: 'chk1', link: 'https://asaas.com/x', venceEm: FUTURO } }),
    'agendamentos/old': base({ status: 'finalizado', inicio: PASSADO, vagaId: 'v_old', pagamento: { status: 'pago', pagoEm: PASSADO, link: 'https://asaas.com/y' }, avaliacao: { nota: 5, comentario: 'sou a Ana' } }),
    'agendamentos/daBia': { clienteId: 'bia', clienteNome: 'Bia', status: 'agendado', inicio: FUTURO, vagaId: 'c_9' },
    'ocupacao/c_1': { agendamentoId: 'fut' },
    'ocupacao/c_2': { agendamentoId: 'fut' },
    'ocupacao/c_3': { agendamentoId: 'fut' },
    'ocupacao/c_9': { agendamentoId: 'daBia' },
    'chats/ana': { clienteNome: 'Ana' },
    'chats/ana/mensagens/m1': { texto: 'oi' },
    'chats/bia': { clienteNome: 'Bia' },
    'clientesAsaas/ana': { asaasCustomerId: 'cus_1' }
  });
  const apagados = [];
  const fotos = [];
  const chamadas = [];
  let falhas = falhaFotos;
  const deps = {
    db,
    env,
    agora: () => AGORA,
    auth: {
      async verifyIdToken(t) {
        if (t !== 'tok-ana') throw new Error('ruim');
        return { uid: 'ana', auth_time: authTime };
      },
      async getUser() {
        return { providerData: provedores.map((providerId) => ({ providerId })) };
      },
      async deleteUser(uid) {
        apagados.push(uid);
      }
    },
    bucket: () => ({
      async deleteFiles({ prefix }) {
        if (falhas-- > 0) throw new Error('storage fora');
        fotos.push(prefix);
      }
    }),
    async fetch(url, o) {
      chamadas.push({ url, corpo: o?.body });
      if (falhaAsaas) return { ok: false, status: 500 };
      return { ok: true, status: 200, json: async () => ({ refresh_token: 'rt' }) };
    }
  };
  return { db, deps, apagados, fotos, chamadas };
}
const pedir = (c, corpo = { confirmacao: 'EXCLUIR' }, token = 'tok-ana') => excluirConta(c.deps, bearer(token), corpo);

test('cancela o futuro, libera todas as vagas e cancela a cobrança no Asaas', async () => {
  const c = cenario();
  await pedir(c);
  for (const v of ['c_1', 'c_2', 'c_3']) assert.equal(c.db.docs.has(`ocupacao/${v}`), false);
  const fut = c.db.docs.get('agendamentos/fut');
  assert.equal(fut.status, 'cancelado');
  assert.equal(fut.pagamento.status, 'cancelado');
  assert.match(c.chamadas[0].url, /api-sandbox\.asaas\.com\/v3\/checkouts\/chk1\/cancel$/);
});

test('anonimiza sem apagar valores, datas e status; apaga fotos, chat, perfil e login', async () => {
  const c = cenario();
  await pedir(c);
  const old = c.db.docs.get('agendamentos/old');
  assert.equal(old.clienteNome, NOME_ANONIMO);
  assert.deepEqual(old.veiculo, { modelo: '', placa: '' });
  assert.equal(old.observacoes, '');
  assert.deepEqual(old.checklist, { fotos: {} });
  assert.deepEqual(old.avaliacao, { nota: 5, comentario: '' });
  assert.deepEqual(old.pagamento, { status: 'pago', pagoEm: PASSADO });
  assert.equal(old.total, 5000);
  assert.equal(old.status, 'finalizado');
  assert.deepEqual(c.fotos.sort(), ['agendamentos/fut/', 'agendamentos/old/']);
  for (const k of ['users/ana', 'chats/ana', 'chats/ana/mensagens/m1', 'clientesAsaas/ana']) assert.equal(c.db.docs.has(k), false, k);
  assert.deepEqual(c.apagados, ['ana']);
  const log = [...c.db.docs].find(([k]) => k.startsWith('atividades/'))[1];
  assert.equal(log.acao, 'conta_excluida');
  assert.doesNotMatch(JSON.stringify(log), /Ana|@/);
});

test('uid do corpo é ignorado: nada de outra pessoa muda', async () => {
  const c = cenario();
  await pedir(c, { confirmacao: 'EXCLUIR', uid: 'bia' });
  assert.deepEqual(c.apagados, ['ana']);
  assert.ok(c.db.docs.has('users/bia'));
  assert.ok(c.db.docs.has('chats/bia'));
  assert.ok(c.db.docs.has('ocupacao/c_9'));
  assert.equal(c.db.docs.get('agendamentos/daBia').clienteNome, 'Bia');
});

for (const role of ['gerente', 'funcionario', 'admin']) {
  test(`papel ${role} não é excluído por aqui`, async () => {
    const c = cenario({ perfil: { role } });
    await assert.rejects(pedir(c), (e) => e.status === 403 && /administração/.test(e.message));
    assert.deepEqual(c.apagados, []);
    assert.ok(c.db.docs.has('ocupacao/c_1'));
  });
}

test('exige token válido, login recente e a palavra de confirmação', async () => {
  assert.equal(await status(pedir(cenario(), undefined, 'outro')), 401);
  assert.equal(await status(pedir(cenario({ authTime: AGORA.getTime() / 1000 - 3600 }))), 401);
  const c = cenario();
  assert.equal(await status(pedir(c, { confirmacao: 'sim' })), 400);
  assert.equal(c.db.docs.get('users/ana').excluindo, undefined);
});

test('falha no meio mantém o login e a repetição conclui, sem duplicar o registro', async () => {
  const c = cenario({ falhaFotos: 1 });
  await assert.rejects(pedir(c));
  assert.deepEqual(c.apagados, []);
  assert.equal(c.db.docs.get('users/ana').excluindo, true);
  await pedir(c);
  await pedir(c); // repetir depois de concluído também não quebra
  assert.equal(c.db.docs.has('users/ana'), false);
  assert.equal([...c.db.docs.keys()].filter((k) => k.startsWith('atividades/')).length, 1);
});

test('Asaas fora do ar: para antes de cancelar ou apagar', async () => {
  const c = cenario({ falhaAsaas: true });
  assert.equal(await status(pedir(c)), 502);
  assert.equal(c.db.docs.get('agendamentos/fut').status, 'agendado');
  assert.deepEqual(c.apagados, []);
});

test('conta de demonstração: apaga os próprios agendamentos', async () => {
  const c = cenario({ perfil: { role: 'cliente', demo: true } });
  await pedir(c);
  assert.equal(c.db.docs.has('agendamentos/old'), false);
  assert.ok(c.db.docs.has('agendamentos/daBia'));
});

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const ENV_APPLE = { ...ENV, APPLE_TEAM_ID: 'T', APPLE_KEY_ID: 'K', APPLE_PRIVATE_KEY_BASE64: Buffer.from(privateKey.export({ type: 'pkcs8', format: 'pem' })).toString('base64') };

test('Apple: client secret assinado e token revogado', async () => {
  const [h, p, a] = clientSecretApple(configApple(ENV_APPLE), AGORA).split('.');
  assert.ok(verify('sha256', Buffer.from(`${h}.${p}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(a, 'base64url')));
  const c = cenario({ provedores: ['apple.com'], env: ENV_APPLE });
  assert.equal(await status(pedir(c)), 400);
  assert.deepEqual(await pedir(c, { confirmacao: 'EXCLUIR', appleCode: 'abc' }), { ok: true, appleRevogado: true });
  assert.deepEqual(c.chamadas.slice(0, 2).map((x) => x.url.split('.com')[1]), ['/auth/token', '/auth/revoke']);
});

test('Apple sem configuração: exclui e avisa que não revogou', async () => {
  assert.deepEqual(await pedir(cenario({ provedores: ['apple.com'] })), { ok: true, appleRevogado: false });
});

test('sandbox da demonstração nunca usa a chave de produção', () => {
  const prod = { ASAAS_API_KEY: '$aact_prod_x', ASAAS_BASE_URL: 'https://api.asaas.com/v3', ASAAS_PERMITIR_PRODUCAO: 'sim' };
  assert.throws(() => configAsaasSandbox(prod));
  assert.match(configAsaasSandbox({ ...prod, ASAAS_SANDBOX_API_KEY: 's' }).base, /sandbox/);
});

const pago = (extra = {}) => ({ clienteId: 'ana', clienteNome: 'Ana', status: 'agendado', inicio: FUTURO, vagaId: 'p_1', total: 5000, pagamento: { status: 'pago' }, ...extra });

for (const st of ['agendado', 'em_andamento']) {
  test(`futuro pago (${st}): recusa sem mudar nada`, async () => {
    const c = cenario();
    await c.db.doc('agendamentos/pg').set(pago({ status: st }));
    await assert.rejects(pedir(c), (e) => e.status === 409 && e.message === MENSAGEM_PAGO);
    assert.equal(c.db.docs.get('users/ana').excluindo, undefined);
    assert.equal(c.db.docs.get('agendamentos/fut').status, 'agendado');
    assert.deepEqual([c.apagados, c.fotos, c.chamadas], [[], [], []]);
  });
}

test('pago já cancelado ou já passado não bloqueia', async () => {
  const c = cenario();
  await c.db.doc('agendamentos/pg').set(pago({ status: 'cancelado' }));
  await c.db.doc('agendamentos/pp').set(pago({ status: 'finalizado', inicio: PASSADO }));
  assert.equal((await pedir(c)).ok, true);
});

test('pagamento confirmado no meio da exclusão: recusa e libera a conta', async () => {
  const c = cenario();
  const original = c.deps.fetch;
  c.deps.fetch = async (...a) => {
    await c.db.doc('agendamentos/fut').update({ pagamento: { status: 'pago' } });
    return original(...a);
  };
  assert.equal(await status(pedir(c)), 409);
  assert.equal(c.db.docs.get('users/ana').excluindo, false);
  assert.equal(c.db.docs.get('agendamentos/fut').status, 'agendado');
  assert.ok(c.db.docs.has('ocupacao/c_1'));
  assert.deepEqual(c.apagados, []);
});
