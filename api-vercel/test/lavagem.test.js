import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarAgendamento } from '../_lib/agendamento.js';
import { incluiLavagem, IDS_COM_LAVAGEM, MSG_LAVAGEM_DUPLICADA } from '../_lib/lavagem.js';
import { criarAuth, criarBanco, bearer } from './_falso.js';

const AGORA = new Date('2030-01-01T12:00:00Z');
const sv = (extra = {}) => ({ nome: 'X', precoCentavos: 10000, duracaoMin: 60, ativo: true, categoria: 'lavagem', ...extra });

function montar(catalogo) {
  const docs = { 'condominios/c1': { nome: 'Sol', capacidade: 3 }, 'users/ana': { role: 'cliente', condominioId: 'c1', nome: 'Ana' }, ...catalogo };
  const db = criarBanco(docs);
  const deps = { auth: criarAuth({ t: 'ana' }), db, agora: () => AGORA };
  return (servicos) => criarAgendamento(deps, bearer('t'), { servicos, data: '2030-01-02', hora: '09:00', veiculo: { modelo: 'Gol', placa: 'ABC1D23' } });
}

const catalogo = {
  'servicos/eco03': sv({ nome: 'Banho Geral', precoCentavos: 15000, duracaoMin: 60, incluiLavagem: true }),
  'servicos/eco04': sv({ nome: 'Enceramento + Lavagem Geral', precoCentavos: 19000, duracaoMin: 90, incluiLavagem: true }),
  'servicos/eco06': sv({ nome: 'Polimento + Lavagem Geral', precoCentavos: 30000, duracaoMin: 180, incluiLavagem: true }),
  'servicos/eco08': sv({ nome: 'Faróis', precoCentavos: 8000, duracaoMin: 60, incluiLavagem: false })
};

test('rejeita pedido com 2 itens que incluem lavagem (400, mensagem em português)', async () => {
  const criar = montar(catalogo);
  await assert.rejects(criar(['eco03', 'eco04']), (e) => e.status === 400 && e.message === MSG_LAVAGEM_DUPLICADA);
  await assert.rejects(criar(['eco04', 'eco06', 'eco08']), (e) => e.status === 400);
});

test('aceita 1 item com lavagem; o total confere com o catálogo', async () => {
  const criar = montar(catalogo);
  const r = await criar(['eco04', 'eco08']);
  assert.equal(r.total, 27000);
});

test('aceita sem nenhuma lavagem', async () => {
  const r = await montar(catalogo)(['eco08']);
  assert.equal(r.total, 8000);
});

test('documento sem o campo (catálogo antigo): usa a lista padrão', async () => {
  const antigo = {
    'servicos/eco03': sv({ precoCentavos: 15000 }),
    'servicos/eco04': sv({ precoCentavos: 19000 }),
    'servicos/eco08': sv({ precoCentavos: 8000 })
  };
  await assert.rejects(montar(antigo)(['eco03', 'eco04']), (e) => e.status === 400);
  assert.equal((await montar(antigo)(['eco04', 'eco08'])).total, 27000);
});

test('o campo do Firestore tem prioridade sobre a lista padrão', () => {
  assert.equal(incluiLavagem('eco03', { incluiLavagem: false }), false);
  assert.equal(incluiLavagem('qualquer', { incluiLavagem: true }), true);
  assert.equal(incluiLavagem('eco08', {}), false);
  assert.deepEqual(IDS_COM_LAVAGEM, ['eco01', 'eco02', 'eco03', 'eco04', 'eco05', 'eco06', 'eco07', 'eco09', 'eco10']);
});

import { analisarDuplicada } from '../_lib/lavagem.js';

test('analisarDuplicada: lista 2+ lavagens e calcula o valor correto (fica a mais cara)', () => {
  const ag = {
    total: 34000,
    itens: [
      { servicoId: 'eco03', nome: 'Banho Geral', precoCentavos: 15000 },
      { servicoId: 'eco04', nome: 'Enceramento + Lavagem Geral', precoCentavos: 19000 }
    ]
  };
  const r = analisarDuplicada(ag);
  assert.equal(r.corretoCentavos, 19000);
  assert.equal(r.mantem, 'eco04');
  assert.equal(analisarDuplicada({ total: 19000, itens: [ag.itens[1]] }), null);
  assert.equal(analisarDuplicada({ total: 1, itens: [ag.itens[0], { servicoId: 'eco08', nome: 'F', precoCentavos: 1 }] }), null);
});
