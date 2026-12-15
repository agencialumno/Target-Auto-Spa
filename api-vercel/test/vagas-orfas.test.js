import { test } from 'node:test';
import assert from 'node:assert/strict';
import { limparVagasOrfas, motivoOrfa } from '../_lib/vagas.js';

// Firestore falso mínimo para a varredura (orderBy/limit/startAfter/getAll/batch)
function banco(docs) {
  const mapa = new Map(Object.entries(docs));
  const ref = (c) => ({ path: c, async get() { return { exists: mapa.has(c), id: c.split('/').pop(), data: () => mapa.get(c) }; } });
  return {
    mapa,
    doc: ref,
    getAll: async (...refs) => Promise.all(refs.map((r) => r.get())),
    batch: () => { const f = []; return { delete: (r) => f.push(r.path), commit: async () => f.forEach((p) => mapa.delete(p)) }; },
    collection: (nome) => {
      let depois = null; let max = Infinity;
      const q = {
        orderBy: () => q, limit: (n) => ((max = n), q), startAfter: (d) => ((depois = d.id), q),
        async get() {
          const ids = [...mapa.keys()].filter((k) => k.startsWith(nome + '/')).map((k) => k.split('/').pop()).sort().filter((i) => depois === null || i > depois).slice(0, max);
          return { docs: ids.map((i) => ({ id: i, data: () => mapa.get(`${nome}/${i}`) })) };
        }
      };
      return q;
    }
  };
}

const cenario = () => ({
  'users/cli': { role: 'cliente' },
  'agendamentos/ok': { clienteId: 'cli', status: 'agendado', vagasIds: ['v1', 'v2'] },
  'agendamentos/cancelado': { clienteId: 'cli', status: 'cancelado', vagasIds: ['c1'] },
  'agendamentos/semUsuario': { clienteId: 'removido', status: 'agendado', vagasIds: ['u1'] },
  'agendamentos/fim': { clienteId: 'removido', status: 'finalizado', vagasIds: ['f1'] },
  'agendamentos/lista': { clienteId: 'cli', status: 'agendado', vagasIds: ['outra'] },
  'ocupacao/v1': { agendamentoId: 'ok' }, 'ocupacao/v2': { agendamentoId: 'ok' },
  'ocupacao/c1': { agendamentoId: 'cancelado' },
  'ocupacao/u1': { agendamentoId: 'semUsuario' },
  'ocupacao/f1': { agendamentoId: 'fim' },
  'ocupacao/sem': { agendamentoId: 'nao-existe' },
  'ocupacao/estranha': { agendamentoId: '../x' },
  'ocupacao/fora': { agendamentoId: 'lista' }
});

test('simulação lista as órfãs e não grava nada', async () => {
  const db = banco(cenario());
  const r = await limparVagasOrfas(db, { tamanhoPagina: 3 }); // várias páginas
  assert.equal(r.total, 8);
  assert.deepEqual(Object.fromEntries(r.orfas.map((o) => [o.id, o.motivo])), {
    c1: 'agendamento-cancelado',
    u1: 'usuario-removido',
    sem: 'agendamento-inexistente',
    estranha: 'agendamento-inexistente',
    fora: 'fora-da-lista-do-agendamento'
  });
  assert.equal(r.apagadas, 0);
  assert.equal(db.mapa.size, Object.keys(cenario()).length);
});

test('--aplicar apaga só as órfãs; vaga de agendamento ativo e concluído fica', async () => {
  const db = banco(cenario());
  const r = await limparVagasOrfas(db, { aplicar: true });
  assert.equal(r.apagadas, 5);
  for (const v of ['v1', 'v2', 'f1']) assert.equal(db.mapa.has(`ocupacao/${v}`), true, v);
  for (const v of ['c1', 'u1', 'sem', 'estranha', 'fora']) assert.equal(db.mapa.has(`ocupacao/${v}`), false, v);
  assert.equal(db.mapa.get('agendamentos/ok').status, 'agendado'); // agendamentos nunca são tocados
});

test('motivoOrfa: concluído de usuário removido não é órfã (registro histórico)', () => {
  assert.equal(motivoOrfa({ id: 'f1' }, { status: 'finalizado', vagasIds: ['f1'] }, false), null);
});
