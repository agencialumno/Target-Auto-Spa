// POST /api/conta/excluir { confirmacao: "EXCLUIR", appleCode? }: o cliente exclui a PRÓPRIA conta.
// O uid vem só do ID token. Cada etapa pode ser repetida; o usuário do Authentication é apagado por
// último, então qualquer falha no meio deixa a conta acessível para tentar de novo.
import { createHash } from 'node:crypto';
import { ErroHttp } from './usuarios.js';
import { configAsaas, configAsaasSandbox, cancelarCheckoutAsaas } from './asaas.js';
import { configApple, revogarApple } from './apple.js';
import { montarAtividade } from './atividades.js';
import { vagasDoAgendamento } from './webhook-asaas.js';

export const NOME_ANONIMO = 'Usuário excluído';
export const LOGIN_RECENTE_S = 10 * 60;
const LOTE_MENSAGENS = 300;

const paraData = (v) => (v?.toDate ? v.toDate() : v instanceof Date ? v : null);

export const MENSAGEM_PAGO = 'Você tem serviço pago agendado. Cancele pelo app ou fale com o gerente antes de excluir a conta.';

// Serviço futuro, ainda em aberto e já pago: a exclusão é recusada
function futuroPago(ag, agora) {
  const inicio = paraData(ag.inicio);
  return ag.status !== 'cancelado' && ag.status !== 'finalizado' && ag.pagamento?.status === 'pago' && !!inicio && inicio > agora;
}

async function exigirDono({ auth }, authorization, agora) {
  const m = /^Bearer (.+)$/.exec(authorization ?? '');
  if (!m) throw new ErroHttp(401, 'Faça login para continuar.');
  let t;
  try {
    t = await auth.verifyIdToken(m[1], true);
  } catch {
    throw new ErroHttp(401, 'Sessão inválida ou expirada. Entre novamente.');
  }
  if (!Number.isFinite(t.auth_time) || agora.getTime() / 1000 - t.auth_time > LOGIN_RECENTE_S) {
    throw new ErroHttp(401, 'Por segurança, confirme sua identidade de novo antes de excluir a conta.');
  }
  return t.uid;
}

// Cancela a cobrança no Asaas (sem reembolso) e, se o atendimento é futuro e está aberto, cancela o
// agendamento e libera todas as vagas dele
async function encerrarAgendamento(deps, id, ag, { demo, agora }) {
  const { db, env = process.env } = deps;
  const p = ag.pagamento;
  const vence = paraData(p?.venceEm);
  if (p?.status === 'pendente' && typeof p.checkoutId === 'string' && (!vence || vence > agora)) {
    await cancelarCheckoutAsaas(demo ? configAsaasSandbox(env) : configAsaas(env), p.checkoutId, deps.fetch ?? fetch);
  }
  const ref = db.doc(`agendamentos/${id}`);
  await db.runTransaction(async (tx) => {
    const atual = (await tx.get(ref)).data();
    if (!atual) return;
    // O pagamento pode ter sido confirmado depois da primeira conferência
    if (futuroPago(atual, agora)) throw new ErroHttp(409, MENSAGEM_PAGO);
    const inicio = paraData(atual.inicio);
    const cancelar = atual.status === 'agendado' && !!inicio && inicio > agora;
    // Também limpa vaga que tenha sobrado de um cancelamento anterior
    const liberar = [];
    if (cancelar || atual.status === 'cancelado') {
      for (const v of vagasDoAgendamento(atual)) {
        const vref = db.doc(`ocupacao/${v}`);
        const s = await tx.get(vref);
        if (s.exists && s.data().agendamentoId === id) liberar.push(vref);
      }
    }
    const mudanca = {};
    if (cancelar) Object.assign(mudanca, { status: 'cancelado', atualizadoEm: agora });
    if (atual.pagamento?.status === 'pendente') mudanca.pagamento = { ...atual.pagamento, status: 'cancelado', encerradoEm: agora };
    if (Object.keys(mudanca).length) tx.update(ref, mudanca);
    for (const vref of liberar) tx.delete(vref);
  });
}

// Mantém valores, datas e status (obrigação fiscal); tira tudo o que identifica a pessoa
async function anonimizarAgendamento(db, id) {
  const ref = db.doc(`agendamentos/${id}`);
  await db.runTransaction(async (tx) => {
    const ag = (await tx.get(ref)).data();
    if (!ag) return;
    const mudanca = {
      clienteNome: NOME_ANONIMO,
      veiculo: { modelo: '', placa: '' },
      observacoes: '',
      checklist: { fotos: {} },
      anonimizado: true
    };
    if (ag.avaliacao) mudanca.avaliacao = { ...ag.avaliacao, comentario: '' };
    if (ag.pagamento) {
      const { link: _link, ...resto } = ag.pagamento;
      mudanca.pagamento = resto;
    }
    tx.update(ref, mudanca);
  });
}

async function apagarConversa(db, uid) {
  for (;;) {
    const { docs } = await db.collection(`chats/${uid}/mensagens`).limit(LOTE_MENSAGENS).get();
    if (!docs.length) break;
    await Promise.all(docs.map((d) => db.doc(`chats/${uid}/mensagens/${d.id}`).delete()));
  }
  await db.doc(`chats/${uid}`).delete();
}

export async function excluirConta(deps, authorization, corpo) {
  const { auth, db, env = process.env } = deps;
  const agora = (deps.agora ?? (() => new Date()))();
  const uid = await exigirDono(deps, authorization, agora);
  if (corpo?.confirmacao !== 'EXCLUIR') throw new ErroHttp(400, 'Digite EXCLUIR para confirmar.');

  const perfilRef = db.doc(`users/${uid}`);
  const perfil = await perfilRef.get();
  // Sem perfil: cadastro incompleto ou uma exclusão anterior que parou antes do fim
  if (perfil.exists && perfil.data().role !== 'cliente') {
    throw new ErroHttp(403, 'Contas da equipe não podem ser excluídas pelo aplicativo. Procure a administração.');
  }
  const demo = perfil.exists && perfil.data().demo === true;

  const doCliente = async () => (await db.collection('agendamentos').where('clienteId', '==', uid).get()).docs.map((d) => ({ id: d.id, ag: d.data() }));
  // Antes de mudar qualquer coisa: com serviço pago por fazer, a conta não é excluída
  if ((await doCliente()).some(({ ag }) => futuroPago(ag, agora))) throw new ErroHttp(409, MENSAGEM_PAGO);

  // Apple: antes de qualquer mudança, porque o código vale poucos minutos
  let appleRevogado = null;
  const usuario = await auth.getUser(uid);
  if (usuario.providerData?.some((p) => p.providerId === 'apple.com')) {
    const cfg = configApple(env);
    if (!cfg) {
      console.error('exclusao sem revogacao apple: configuracao ausente');
      appleRevogado = false;
    } else {
      const codigo = typeof corpo.appleCode === 'string' ? corpo.appleCode : '';
      if (!codigo || codigo.length > 2048) throw new ErroHttp(400, 'Confirme com a Apple para excluir esta conta.');
      await revogarApple(cfg, codigo, { fetchImpl: deps.fetch ?? fetch, agora });
      appleRevogado = true;
    }
  }

  // A partir daqui a conta não agenda mais (a API e as regras conferem esta marca)
  if (perfil.exists) await perfilRef.update({ excluindo: true });

  const lista = await doCliente();
  try {
    for (const { id, ag } of lista) await encerrarAgendamento(deps, id, ag, { demo, agora });
  } catch (e) {
    // Recusa por pagamento: devolve a conta ao normal, para a pessoa poder cancelar ou continuar usando
    if (e?.message === MENSAGEM_PAGO && perfil.exists) await perfilRef.update({ excluindo: false });
    throw e;
  }

  for (const { id } of lista) await deps.bucket().deleteFiles({ prefix: `agendamentos/${id}/` });

  await apagarConversa(db, uid);

  // Conta de demonstração (pagamentos só de teste): apaga os agendamentos em vez de guardar
  for (const { id } of lista) {
    if (demo) await db.doc(`agendamentos/${id}`).delete();
    else await anonimizarAgendamento(db, id);
  }
  await db.doc(`clientesAsaas/${uid}`).delete();

  // Id fixo: repetir a exclusão não duplica o registro. Sem dado pessoal.
  const marca = createHash('sha256').update(uid).digest('hex').slice(0, 32);
  await db.doc(`atividades/exclusao_${marca}`).set(
    montarAtividade({ em: agora, atorUid: uid, atorPapel: 'cliente', acao: 'conta_excluida', alvoId: uid })
  );

  await perfilRef.delete();
  try {
    await auth.deleteUser(uid);
  } catch (e) {
    if (e?.code !== 'auth/user-not-found') throw new ErroHttp(500, 'Não foi possível concluir a exclusão. Tente novamente.');
  }
  return { ok: true, ...(appleRevogado === null ? {} : { appleRevogado }) };
}
