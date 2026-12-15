// Única forma de liberar vagas de `ocupacao` pelo servidor (cancelamento, exclusão de conta, remoção de
// usuário). Só entram as vagas que apontam para ESTE agendamento: uma vaga reutilizada por outro nunca é apagada.
import { vagasDoAgendamento } from './webhook-asaas.js';

// Dentro de uma transação: lê (todas as leituras antes de qualquer escrita) e devolve as referências a apagar
export async function vagasParaLiberar(tx, db, agendamentoId, ag) {
  const refs = [];
  for (const v of vagasDoAgendamento(ag)) {
    const ref = db.doc(`ocupacao/${v}`);
    const s = await tx.get(ref);
    if (s.exists && s.data().agendamentoId === agendamentoId) refs.push(ref);
  }
  return refs;
}

// Motivo pelo qual uma vaga de `ocupacao` não tem mais dono, ou null se está tudo certo.
// agendamento: dados do agendamento citado (ou undefined se não existe); usuarioExiste: o cliente ainda tem perfil.
export function motivoOrfa(vaga, agendamento, usuarioExiste) {
  if (!agendamento) return 'agendamento-inexistente';
  if (agendamento.status === 'cancelado') return 'agendamento-cancelado';
  // Vaga fora da lista do agendamento (ele aponta para outras vagas): ninguém a usa
  if (!vagasDoAgendamento(agendamento).includes(vaga.id)) return 'fora-da-lista-do-agendamento';
  if (!usuarioExiste && agendamento.status === 'agendado') return 'usuario-removido';
  return null;
}

// Varre `ocupacao` em páginas (nunca carrega tudo de uma vez). Só lê; com aplicar=true apaga as órfãs.
// Devolve { total, orfas: [{ id, motivo }], apagadas }.
export async function limparVagasOrfas(db, { aplicar = false, tamanhoPagina = 400 } = {}) {
  const orfas = [];
  let total = 0;
  const usuarios = new Map();
  let ultimo = null;
  for (;;) {
    let q = db.collection('ocupacao').orderBy('__name__').limit(tamanhoPagina);
    if (ultimo) q = q.startAfter(ultimo);
    const { docs } = await q.get();
    if (!docs.length) break;
    ultimo = docs[docs.length - 1];
    const ids = [...new Set(docs.map((d) => d.data().agendamentoId).filter((x) => typeof x === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(x)))];
    const ags = new Map();
    if (ids.length) for (const s of await db.getAll(...ids.map((i) => db.doc(`agendamentos/${i}`)))) if (s.exists) ags.set(s.id, s.data());
    for (const d of docs) {
      total++;
      const ag = ags.get(d.data().agendamentoId);
      let existe = true;
      if (ag?.clienteId) {
        if (!usuarios.has(ag.clienteId)) usuarios.set(ag.clienteId, (await db.doc(`users/${ag.clienteId}`).get()).exists);
        existe = usuarios.get(ag.clienteId);
      }
      const motivo = motivoOrfa({ id: d.id }, ag, existe);
      if (motivo) orfas.push({ id: d.id, motivo });
    }
  }
  let apagadas = 0;
  if (aplicar) {
    for (let i = 0; i < orfas.length; i += 400) {
      const lote = db.batch();
      for (const o of orfas.slice(i, i + 400)) lote.delete(db.doc(`ocupacao/${o.id}`));
      await lote.commit();
      apagadas += Math.min(400, orfas.length - i);
    }
  }
  return { total, orfas, apagadas };
}
