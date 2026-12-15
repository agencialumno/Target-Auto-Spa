// POST /api/agendamentos/cancelar { agendamentoId, motivo? }
// O papel vem SEMPRE de users/{uid}.role (nunca do corpo). A vaga de `ocupacao` só é liberada aqui (Admin SDK):
// as regras não deixam o cliente apagá-la sem cancelar o agendamento no mesmo batch.
import { ErroHttp } from './usuarios.js';
import { configAsaas, configAsaasSandbox, cancelarCheckoutAsaas } from './asaas.js';
import { registrarNaTransacao } from './atividades.js';
import { vagasParaLiberar } from './vagas.js';

export const AVISO_PAGO = 'Agendamento pago: faça o reembolso manualmente no Asaas.';
export const MOTIVO_MAX = 200;
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

// Status em aberto: cliente só cancela "agendado" (como as regras); gerente e admin também "em_andamento".
// "finalizado" e "cancelado" nunca são cancelados (cancelado repetido é idempotente).
export const STATUS_CANCELAVEIS = { cliente: ['agendado'], gerente: ['agendado', 'em_andamento'], admin: ['agendado', 'em_andamento'] };

const paraData = (v) => (v?.toDate ? v.toDate() : v instanceof Date ? v : null);

async function identificar({ auth, db }, authorization) {
  const m = /^Bearer (.+)$/.exec(authorization ?? '');
  if (!m) throw new ErroHttp(401, 'Faça login para continuar.');
  let t;
  try {
    t = await auth.verifyIdToken(m[1], true);
  } catch {
    throw new ErroHttp(401, 'Sessão inválida ou expirada. Entre novamente.');
  }
  const perfil = await db.doc(`users/${t.uid}`).get();
  if (!perfil.exists) throw new ErroHttp(403, 'Você não tem permissão para cancelar agendamentos.');
  const { role, condominioId = null } = perfil.data();
  if (!STATUS_CANCELAVEIS[role]) throw new ErroHttp(403, 'Você não tem permissão para cancelar agendamentos.');
  return { uid: t.uid, role, condominioId };
}

// Mesmo texto para "não existe" e "é de outro condomínio/cliente": nada vaza
const NAO_ENCONTRADO = () => new ErroHttp(404, 'Agendamento não encontrado.');

function podeVer(ator, ag) {
  if (ator.role === 'admin') return true;
  if (ator.role === 'gerente') return !!ator.condominioId && ag.condominioId === ator.condominioId;
  return ag.clienteId === ator.uid;
}

// Núcleo, também usado pela remoção de usuário: não confere permissão, só estado.
// Devolve { jaCancelado, pago, liberadas }.
export async function cancelarNoServidor(deps, id, { ator, motivo = null, agora }) {
  const { db, env = process.env } = deps;
  const ref = db.doc(`agendamentos/${id}`);
  const antes = (await ref.get()).data();
  if (!antes) throw NAO_ENCONTRADO();

  // Cobrança em aberto: encerra no Asaas (sem reembolso) antes de mudar o agendamento; se falhar, nada muda
  const p = antes.pagamento;
  const vence = paraData(p?.venceEm);
  const abertoParaCancelar = (STATUS_CANCELAVEIS[ator.role] ?? []).includes(antes.status);
  if (abertoParaCancelar && p?.status === 'pendente' && typeof p.checkoutId === 'string' && (!vence || vence > agora)) {
    const dono = await db.doc(`users/${antes.clienteId}`).get();
    const demo = dono.exists && dono.data().demo === true;
    await cancelarCheckoutAsaas(demo ? configAsaasSandbox(env) : configAsaas(env), p.checkoutId, deps.fetch ?? fetch);
  }

  return db.runTransaction(async (tx) => {
    const atual = (await tx.get(ref)).data();
    if (!atual) throw NAO_ENCONTRADO();
    const jaCancelado = atual.status === 'cancelado';
    if (!jaCancelado && !(STATUS_CANCELAVEIS[ator.role] ?? []).includes(atual.status)) {
      throw new ErroHttp(409, atual.status === 'finalizado' ? 'Este agendamento já foi concluído e não pode ser cancelado.' : 'Este agendamento não pode mais ser cancelado.');
    }
    const pago = atual.pagamento?.status === 'pago';
    // Repetir é seguro: só apaga a vaga que ainda aponta para este agendamento (sobra de cancelamento antigo)
    const vagas = await vagasParaLiberar(tx, db, id, atual);
    if (jaCancelado) {
      for (const v of vagas) tx.delete(v);
      return { jaCancelado: true, pago, liberadas: vagas.length };
    }
    const mudanca = {
      status: 'cancelado',
      atualizadoEm: agora,
      canceladoPor: { uid: ator.uid, papel: ator.role },
      canceladoEm: agora,
      ...(motivo ? { motivoCancelamento: motivo } : {})
    };
    if (atual.pagamento?.status === 'pendente') mudanca.pagamento = { ...atual.pagamento, status: 'cancelado', encerradoEm: agora };
    tx.update(ref, mudanca);
    for (const v of vagas) tx.delete(v);
    registrarNaTransacao(tx, db, {
      em: agora,
      atorUid: ator.uid,
      atorPapel: ator.role,
      acao: 'agendamento_cancelado',
      alvoId: id,
      antes: { status: atual.status },
      depois: { status: 'cancelado' },
      detalhe: { motivo, reembolsoManual: pago }
    });
    return { jaCancelado: false, pago, liberadas: vagas.length };
  });
}

export async function cancelarAgendamento(deps, authorization, corpo) {
  const { db } = deps;
  const agora = (deps.agora ?? (() => new Date()))();
  const ator = await identificar(deps, authorization);

  if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) throw new ErroHttp(400, 'Corpo inválido.');
  const id = corpo.agendamentoId;
  if (typeof id !== 'string' || !ID_RE.test(id)) throw new ErroHttp(400, 'Agendamento inválido.');
  let motivo = null;
  if (corpo.motivo !== undefined && corpo.motivo !== null) {
    if (typeof corpo.motivo !== 'string') throw new ErroHttp(400, 'Motivo inválido.');
    motivo = corpo.motivo.trim();
    if (motivo.length > MOTIVO_MAX) throw new ErroHttp(400, `O motivo pode ter no máximo ${MOTIVO_MAX} caracteres.`);
    motivo = motivo || null;
  }

  const ag = (await db.doc(`agendamentos/${id}`).get()).data();
  if (!ag || !podeVer(ator, ag)) throw NAO_ENCONTRADO();

  const r = await cancelarNoServidor(deps, id, { ator, motivo, agora });
  return { ok: true, jaCancelado: r.jaCancelado, pago: r.pago, ...(r.pago ? { aviso: AVISO_PAGO } : {}) };
}
