import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cancelarAgendamento, AVISO_PAGO } from '../_lib/cancelamento.js';
import { removerUsuario } from '../_lib/usuarios.js';
import { bearer, criarBanco, status } from './_falso.js';

const AGORA = new Date('2026-12-01T12:00:00Z');
const FUTURO = new Date('2026-12-10T12:00:00Z');
const ENV = { ASAAS_API_KEY: 'chave' };
const TOKENS = { adm: 'adm', adm2: 'adm2', ger: 'ger', gerB: 'gerB', cli: 'cli', cliB: 'cliB', fun: 'fun', fantasma: 'fantasma' };

function cenario({ asaas = 200, extra = {} } = {}) {
  const ag = (o) => ({ clienteId: 'cli', clienteNome: 'Ana', condominioId: 'c1', status: 'agendado', inicio: FUTURO, total: 5000, vagaId: 'v1', vagasIds: ['v1', 'v2', 'v3'], ...o });
  const db = criarBanco({
    'users/adm': { role: 'admin' },
    'users/adm2': { role: 'admin' },
    'users/ger': { role: 'gerente', condominioId: 'c1' },
    'users/gerB': { role: 'gerente', condominioId: 'c2' },
    'users/cli': { role: 'cliente', condominioId: 'c1', nome: 'Ana' },
    'users/cliB': { role: 'cliente', condominioId: 'c2' },
    'users/fun': { role: 'funcionario' },
    'agendamentos/a1': ag({}),
    'agendamentos/pago': ag({ vagasIds: ['p1'], vagaId: 'p1', pagamento: { status: 'pago', checkoutId: 'chkp' } }),
    'agendamentos/pend': ag({ vagasIds: ['q1'], vagaId: 'q1', pagamento: { status: 'pendente', checkoutId: 'chk1', venceEm: FUTURO } }),
    'agendamentos/andando': ag({ status: 'em_andamento', vagasIds: ['e1'], vagaId: 'e1' }),
    'agendamentos/fim': ag({ status: 'finalizado', vagasIds: ['f1'], vagaId: 'f1' }),
    'agendamentos/velho': ag({ status: 'cancelado', vagasIds: ['o1', 'o2'], vagaId: 'o1' }),
    'agendamentos/deB': ag({ clienteId: 'cliB', condominioId: 'c2', vagasIds: ['b1'], vagaId: 'b1' }),
    'ocupacao/v1': { agendamentoId: 'a1' }, 'ocupacao/v2': { agendamentoId: 'a1' }, 'ocupacao/v3': { agendamentoId: 'a1' },
    'ocupacao/p1': { agendamentoId: 'pago' }, 'ocupacao/q1': { agendamentoId: 'pend' }, 'ocupacao/e1': { agendamentoId: 'andando' },
    'ocupacao/f1': { agendamentoId: 'fim' },
    'ocupacao/o1': { agendamentoId: 'velho' }, 'ocupacao/o2': { agendamentoId: 'OUTRO' }, // o2 já é de outro agendamento
    'ocupacao/b1': { agendamentoId: 'deB' },
    ...extra
  });
  const chamadas = [];
  const deps = {
    db,
    env: ENV,
    agora: () => AGORA,
    auth: { async verifyIdToken(t) { if (!(t in TOKENS)) throw new Error('ruim'); return { uid: TOKENS[t] }; } },
    async fetch(url) {
      chamadas.push(url);
      return { ok: asaas < 300, status: asaas };
    }
  };
  return { db, deps, chamadas, ocupacao: () => [...db.docs.keys()].filter((k) => k.startsWith('ocupacao/')).sort(), atividades: () => [...db.docs.entries()].filter(([k]) => k.startsWith('atividades/')).map(([, v]) => v) };
}
const cancelar = (c, token, corpo) => cancelarAgendamento(c.deps, bearer(token), corpo);

test('admin cancela qualquer agendamento, libera TODAS as vagas e registra a atividade', async () => {
  const c = cenario();
  const r = await cancelar(c, 'adm', { agendamentoId: 'deB', motivo: '  cliente pediu  ' });
  assert.deepEqual(r, { ok: true, jaCancelado: false, pago: false });
  const ag = c.db.docs.get('agendamentos/deB');
  assert.equal(ag.status, 'cancelado');
  assert.equal(ag.motivoCancelamento, 'cliente pediu');
  assert.deepEqual(ag.canceladoPor, { uid: 'adm', papel: 'admin' });
  assert.equal(c.db.docs.has('ocupacao/b1'), false);

  await cancelar(c, 'adm', { agendamentoId: 'a1' });
  for (const v of ['v1', 'v2', 'v3']) assert.equal(c.db.docs.has(`ocupacao/${v}`), false, v);
  const [a, b] = c.atividades();
  assert.equal(a.acao, 'agendamento_cancelado');
  assert.equal(a.atorUid, 'adm');
  assert.equal(a.atorPapel, 'admin');
  assert.equal(a.alvoId, 'deB');
  assert.equal(a.motivo, 'cliente pediu');
  assert.deepEqual(a.antes, { status: 'agendado' });
  assert.deepEqual(a.depois, { status: 'cancelado' });
  assert.equal(b.motivo, undefined);
  assert.equal(JSON.stringify(c.atividades()).includes('Ana'), false);
});

test('gerente só cancela do próprio condomínio; o de outro condomínio responde como inexistente', async () => {
  const c = cenario();
  assert.equal(await status(cancelar(c, 'ger', { agendamentoId: 'deB' })), 404);
  assert.equal(c.db.docs.get('agendamentos/deB').status, 'agendado');
  assert.equal(c.db.docs.has('ocupacao/b1'), true);
  assert.equal(await status(cancelar(c, 'gerB', { agendamentoId: 'a1' })), 404);
  const inexistente = await cancelar(c, 'ger', { agendamentoId: 'nao-existe' }).catch((e) => e.message);
  const outroCondo = await cancelar(c, 'ger', { agendamentoId: 'deB' }).catch((e) => e.message);
  assert.equal(outroCondo, inexistente); // mesma mensagem: nada vaza
  assert.equal(await status(cancelar(c, 'ger', { agendamentoId: 'a1' })), 0);
  assert.equal(c.db.docs.get('agendamentos/a1').status, 'cancelado');
  assert.equal(c.atividades()[0].atorPapel, 'gerente');
});

test('cliente cancela só o próprio; funcionário e quem não tem perfil são negados', async () => {
  const c = cenario();
  assert.equal(await status(cancelar(c, 'cli', { agendamentoId: 'deB' })), 404);
  assert.equal(await status(cancelar(c, 'cliB', { agendamentoId: 'a1' })), 404);
  assert.equal(await status(cancelar(c, 'fun', { agendamentoId: 'a1' })), 403);
  assert.equal(await status(cancelar(c, 'fantasma', { agendamentoId: 'a1' })), 403); // token válido, sem perfil
  assert.equal(await status(cancelar(c, 'token-ruim', { agendamentoId: 'a1' })), 401);
  assert.equal(await status(cancelarAgendamento(c.deps, undefined, { agendamentoId: 'a1' })), 401);
  assert.equal(c.db.docs.get('agendamentos/a1').status, 'agendado');
  assert.equal(await status(cancelar(c, 'cli', { agendamentoId: 'a1' })), 0);
  assert.equal(c.db.docs.get('agendamentos/a1').status, 'cancelado');
});

test('o papel vem do banco: papel no corpo é ignorado', async () => {
  const c = cenario();
  assert.equal(await status(cancelar(c, 'cli', { agendamentoId: 'deB', role: 'admin', papel: 'admin', condominioId: 'c2' })), 404);
  assert.equal(await status(cancelar(c, 'fun', { agendamentoId: 'a1', role: 'admin' })), 403);
});

test('idempotente: repetir não dá erro, não grava outra atividade nem apaga vaga de outro agendamento', async () => {
  const c = cenario();
  await cancelar(c, 'adm', { agendamentoId: 'a1' });
  c.db.docs.set('ocupacao/v1', { agendamentoId: 'novoDono' }); // a vaga foi reaproveitada depois
  const r = await cancelar(c, 'cli', { agendamentoId: 'a1' });
  assert.equal(r.jaCancelado, true);
  assert.equal(c.atividades().length, 1);
  assert.equal(c.db.docs.get('ocupacao/v1').agendamentoId, 'novoDono');
});

test('cancelado antigo: repetir limpa só a vaga que ainda é dele', async () => {
  const c = cenario();
  const r = await cancelar(c, 'adm', { agendamentoId: 'velho' });
  assert.equal(r.jaCancelado, true);
  assert.equal(c.db.docs.has('ocupacao/o1'), false);
  assert.equal(c.db.docs.get('ocupacao/o2').agendamentoId, 'OUTRO');
  assert.equal(c.atividades().length, 0);
});

test('concluído é recusado (409); em andamento só gerente e admin', async () => {
  const c = cenario();
  assert.equal(await status(cancelar(c, 'adm', { agendamentoId: 'fim' })), 409);
  assert.equal(c.db.docs.get('agendamentos/fim').status, 'finalizado');
  assert.equal(c.db.docs.has('ocupacao/f1'), true);
  assert.equal(await status(cancelar(c, 'cli', { agendamentoId: 'andando' })), 409);
  assert.equal(await status(cancelar(c, 'ger', { agendamentoId: 'andando' })), 0);
  assert.equal(c.db.docs.get('agendamentos/andando').status, 'cancelado');
});

test('pago: cancela mesmo assim, avisa o reembolso manual e registra na atividade', async () => {
  const c = cenario();
  const r = await cancelar(c, 'adm', { agendamentoId: 'pago' });
  assert.deepEqual(r, { ok: true, jaCancelado: false, pago: true, aviso: AVISO_PAGO });
  assert.equal(AVISO_PAGO, 'Agendamento pago: faça o reembolso manualmente no Asaas.');
  assert.equal(c.db.docs.get('agendamentos/pago').status, 'cancelado');
  assert.equal(c.db.docs.get('agendamentos/pago').pagamento.status, 'pago'); // sem reembolso automático
  assert.equal(c.db.docs.has('ocupacao/p1'), false);
  assert.equal(c.atividades()[0].reembolsoManual, true);
  assert.deepEqual(c.chamadas, []); // nada é chamado no Asaas
});

test('cobrança pendente: o checkout é cancelado no Asaas; 400/404 contam como já encerrado', async () => {
  for (const codigo of [200, 400, 404]) {
    const c = cenario({ asaas: codigo });
    const r = await cancelar(c, 'cli', { agendamentoId: 'pend' });
    assert.equal(r.pago, false);
    assert.match(c.chamadas[0], /\/checkouts\/chk1\/cancel$/);
    assert.equal(c.db.docs.get('agendamentos/pend').status, 'cancelado');
    assert.equal(c.db.docs.get('agendamentos/pend').pagamento.status, 'cancelado');
    assert.equal(c.db.docs.has('ocupacao/q1'), false);
  }
});

test('falha do Asaas (500): nada muda e a pessoa pode tentar de novo', async () => {
  const c = cenario({ asaas: 500 });
  assert.equal(await status(cancelar(c, 'adm', { agendamentoId: 'pend' })), 502);
  assert.equal(c.db.docs.get('agendamentos/pend').status, 'agendado');
  assert.equal(c.db.docs.has('ocupacao/q1'), true);
});

test('entrada inválida: id, motivo (tipo e 200 caracteres), corpo', async () => {
  const c = cenario();
  for (const corpo of [undefined, null, [], {}, { agendamentoId: 5 }, { agendamentoId: '../x' }, { agendamentoId: 'a'.repeat(129) }, { agendamentoId: 'a1', motivo: 5 }, { agendamentoId: 'a1', motivo: 'x'.repeat(201) }]) {
    assert.equal(await status(cancelar(c, 'adm', corpo)), 400, JSON.stringify(corpo)?.slice(0, 40));
  }
  assert.equal(await status(cancelar(c, 'adm', { agendamentoId: 'a1', motivo: 'x'.repeat(200) })), 0);
});

// ---------- remoção de usuário ----------
function comContagem(c) {
  const colecao = c.db.collection;
  c.db.collection = (nome) => {
    const q = colecao(nome);
    return { ...q, where: (campo, op, valor) => ({ ...q.where(campo, op, valor), count: () => ({ get: async () => ({ data: () => ({ count: [...c.db.docs.values()].filter((d) => d?.[campo] === valor).length }) }) }) }) };
  };
  c.deps.auth.deleteUser = async () => {};
  return c;
}

test('remover usuário cancela os agendamentos futuros, libera as vagas e avisa dos pagos', async () => {
  const c = comContagem(cenario());
  c.db.docs.set('agendamentos/passado', { clienteId: 'cli', status: 'agendado', inicio: new Date('2026-11-01T12:00:00Z'), vagasIds: ['x1'] });
  c.db.docs.set('ocupacao/x1', { agendamentoId: 'passado' });
  const r = await removerUsuario(c.deps, bearer('adm'), { uid: 'cli' });
  assert.equal(r.ok, true);
  assert.equal(r.pagosParaReembolso, 1);
  assert.equal(r.canceladas, 3); // a1, pago, pend
  assert.equal(r.aviso, '1 agendamento pago foi cancelado: faça o reembolso manualmente no Asaas.');
  for (const id of ['a1', 'pago', 'pend']) assert.equal(c.db.docs.get(`agendamentos/${id}`).status, 'cancelado', id);
  for (const v of ['v1', 'v2', 'v3', 'p1', 'q1']) assert.equal(c.db.docs.has(`ocupacao/${v}`), false, v);
  assert.equal(c.db.docs.get('agendamentos/passado').status, 'agendado'); // já aconteceu: fica como está
  assert.equal(c.db.docs.get('agendamentos/deB').status, 'agendado'); // de outro usuário
  assert.equal(c.db.docs.has('users/cli'), false);
  assert.equal(c.atividades().filter((a) => a.acao === 'agendamento_cancelado').length, 3);
  assert.equal(c.atividades().some((a) => a.acao === 'usuario_removido'), true);
});

test('remover usuário é retomável: se falhar no meio, o usuário continua e a repetição termina o serviço', async () => {
  const c = comContagem(cenario({ asaas: 500 })); // a cobrança pendente falha
  assert.equal(await status(removerUsuario(c.deps, bearer('adm'), { uid: 'cli' })), 502);
  assert.equal(c.db.docs.has('users/cli'), true);
  assert.equal(c.db.docs.get('users/cli').excluindo, true);
  const falhou = ['a1', 'pago', 'pend'].map((id) => c.db.docs.get(`agendamentos/${id}`).status);
  assert.ok(falhou.includes('agendado')); // pend ficou
  c.deps.fetch = async () => ({ ok: true, status: 200 });
  const r = await removerUsuario(c.deps, bearer('adm'), { uid: 'cli' });
  assert.equal(r.ok, true);
  assert.equal(r.pagosParaReembolso, 1); // o pago cancelado na 1ª tentativa continua no aviso
  for (const v of ['v1', 'v2', 'v3', 'p1', 'q1']) assert.equal(c.db.docs.has(`ocupacao/${v}`), false, v);
  assert.equal(c.db.docs.has('users/cli'), false);
});

test('remover usuário: não remove a si mesmo nem o último admin, e nada é cancelado', async () => {
  const c = comContagem(cenario());
  assert.equal(await status(removerUsuario(c.deps, bearer('adm'), { uid: 'adm' })), 400);
  c.db.collection = () => ({ where: () => ({ count: () => ({ get: async () => ({ data: () => ({ count: 1 }) }) }), get: async () => ({ docs: [] }) }) });
  assert.equal(await status(removerUsuario(c.deps, bearer('adm'), { uid: 'adm2' })), 400);
  assert.equal(c.db.docs.has('users/adm2'), true);
  assert.equal(c.db.docs.get('agendamentos/a1').status, 'agendado');
  assert.equal(c.db.docs.has('ocupacao/v1'), true);
});
