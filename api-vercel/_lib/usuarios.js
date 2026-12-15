// Lógica de criar/remover usuários, sem dependência de Vercel ou do SDK real:
// recebe `auth` (firebase-admin/auth) e `db` (firebase-admin/firestore) por parâmetro,
// o que permite testar com objetos falsos.

import { registrarAtividade } from './atividades.js';
import { cancelarNoServidor } from './cancelamento.js';

export const PAPEIS = ['cliente', 'gerente', 'funcionario', 'admin'];

// O insulfilm não é um papel: é um funcionário com especialidade (gravada só por aqui, nunca pelo cliente)
export const ESPECIALIDADES = ['insulfilm'];

const MOTIVO_REMOCAO = 'Conta removida pelo administrador';

export class ErroHttp extends Error {
  constructor(status, mensagem) {
    super(mensagem);
    this.status = status;
  }
}

const texto = (v) => (typeof v === 'string' ? v.trim() : '');

const LIMITES = { nome: 100, email: 254, senha: 128, condominioId: 100, uid: 128 };
// uid do Firebase Auth: alfanumérico; condomínio: id de documento simples
const UID_RE = /^[A-Za-z0-9]{1,128}$/;
const CONDOMINIO_RE = /^[A-Za-z0-9_-]{1,100}$/;

function exigirObjeto(corpo) {
  if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) {
    throw new ErroHttp(400, 'Corpo inválido.');
  }
}

export const senhaForte = (s) =>
  typeof s === 'string' &&
  s.length >= 8 &&
  /[A-Z]/.test(s) &&
  /[a-z]/.test(s) &&
  /[0-9]/.test(s) &&
  /[^A-Za-z0-9]/.test(s);

// Valida o ID token do Firebase e confirma, no Firestore, que quem chama é admin.
// O papel vem sempre do banco, nunca do corpo da requisição nem do token.
export async function exigirAdmin({ auth, db }, authorization) {
  const m = /^Bearer (.+)$/.exec(authorization ?? '');
  if (!m) throw new ErroHttp(401, 'Faça login para continuar.');

  let decodificado;
  try {
    decodificado = await auth.verifyIdToken(m[1], true);
  } catch {
    throw new ErroHttp(401, 'Sessão inválida ou expirada. Entre novamente.');
  }

  const snap = await db.doc(`users/${decodificado.uid}`).get();
  if (!snap.exists || snap.data().role !== 'admin') {
    throw new ErroHttp(403, 'Apenas administradores podem fazer isso.');
  }
  return decodificado.uid;
}

export async function criarUsuario(deps, authorization, corpo) {
  const { auth, db } = deps;
  const adminUid = await exigirAdmin(deps, authorization);

  exigirObjeto(corpo);
  const nome = texto(corpo.nome);
  const email = texto(corpo.email).toLowerCase();
  const senha = corpo.senha;
  const role = corpo.role;
  const condominioId = texto(corpo.condominioId) || null;
  const especialidade = texto(corpo.especialidade) || null;

  if (!nome) throw new ErroHttp(400, 'Informe o nome.');
  if (nome.length > LIMITES.nome) throw new ErroHttp(400, 'Nome grande demais.');
  if (email.length > LIMITES.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ErroHttp(400, 'E-mail inválido.');
  }
  if (typeof senha === 'string' && senha.length > LIMITES.senha) {
    throw new ErroHttp(400, 'Senha grande demais.');
  }
  if (condominioId && !CONDOMINIO_RE.test(condominioId)) {
    throw new ErroHttp(400, 'Condomínio inválido.');
  }
  if (!PAPEIS.includes(role)) throw new ErroHttp(400, 'Papel inválido.');
  if (especialidade !== null && (role !== 'funcionario' || !ESPECIALIDADES.includes(especialidade))) {
    throw new ErroHttp(400, 'Especialidade inválida (só funcionário pode ter, e só "insulfilm").');
  }
  if (!senhaForte(senha)) {
    throw new ErroHttp(
      400,
      'A senha precisa de 8+ caracteres, maiúscula, minúscula, número e caractere especial.'
    );
  }

  // Condomínio informado precisa existir (cliente e gerente)
  const vinculado = role === 'cliente' || role === 'gerente' ? condominioId : null;
  if (vinculado && !(await db.doc(`condominios/${vinculado}`).get()).exists) {
    throw new ErroHttp(404, 'Condomínio não encontrado.');
  }

  let usuario;
  try {
    usuario = await auth.createUser({ email, password: senha, displayName: nome });
  } catch (e) {
    if (e?.code === 'auth/email-already-exists') {
      throw new ErroHttp(409, 'Já existe uma conta com esse e-mail.');
    }
    throw new ErroHttp(500, 'Não foi possível criar a conta.');
  }

  try {
    await db.doc(`users/${usuario.uid}`).set({
      nome,
      email,
      role,
      // Só cliente e gerente pertencem a um condomínio
      condominioId: role === 'cliente' || role === 'gerente' ? condominioId : null,
      ...(especialidade ? { especialidade } : {})
    });
  } catch {
    // Não deixa conta sem perfil: desfaz a criação no Authentication
    await auth.deleteUser(usuario.uid).catch(() => {});
    throw new ErroHttp(500, 'Não foi possível gravar o perfil.');
  }

  await registrarAtividade(db, {
    em: new Date(),
    atorUid: adminUid,
    atorPapel: 'admin',
    acao: 'usuario_criado',
    alvoId: usuario.uid,
    depois: { papel: role, condominioId: vinculado }
  });
  return { uid: usuario.uid };
}

export async function removerUsuario(deps, authorization, corpo) {
  const { auth, db } = deps;
  const adminUid = await exigirAdmin(deps, authorization);

  exigirObjeto(corpo);
  const uid = texto(corpo.uid);
  if (!UID_RE.test(uid)) throw new ErroHttp(400, 'Usuário inválido.');
  if (uid === adminUid) throw new ErroHttp(400, 'Você não pode remover a própria conta.');

  const alvo = await db.doc(`users/${uid}`).get();
  // Lido antes de apagar: o log guarda só papel e condomínio do removido
  const perfilAntes = alvo.exists ? { papel: alvo.data().role, condominioId: alvo.data().condominioId ?? null } : null;
  if (alvo.exists && alvo.data().role === 'admin') {
    const admins = await db.collection('users').where('role', '==', 'admin').count().get();
    if (admins.data().count <= 1) {
      throw new ErroHttp(400, 'Não é possível remover o último administrador.');
    }
  }

  // Antes de apagar o acesso: cancela os agendamentos futuros em aberto e libera as vagas (mesma lógica do
  // cancelamento). Cada passo pode ser repetido: se algo falhar, o usuário continua cadastrado e o admin tenta de novo.
  const agora = (deps.agora ?? (() => new Date()))();
  if (alvo.exists) await db.doc(`users/${uid}`).update({ excluindo: true }); // não agenda mais enquanto isso
  const lista = (await db.collection('agendamentos').where('clienteId', '==', uid).get()).docs;
  let canceladas = 0;
  let pagos = 0;
  for (const d of lista) {
    const ag = d.data();
    const inicio = ag.inicio?.toDate ? ag.inicio.toDate() : ag.inicio;
    const futuroAberto = ag.status === 'agendado' && inicio instanceof Date && inicio > agora;
    // Cancelados também passam: limpa vaga que tenha sobrado
    if (!futuroAberto && ag.status !== 'cancelado') continue;
    const r = await cancelarNoServidor(deps, d.id, { ator: { uid: adminUid, role: 'admin' }, motivo: MOTIVO_REMOCAO, agora });
    // Numa nova tentativa, os já cancelados por esta remoção continuam contando (o aviso não se perde)
    if (!r.jaCancelado || ag.motivoCancelamento === MOTIVO_REMOCAO) {
      canceladas++;
      if (r.pago) pagos++;
    }
  }

  try {
    await auth.deleteUser(uid);
  } catch (e) {
    // Conta já inexistente no Authentication: segue e limpa o perfil
    if (e?.code !== 'auth/user-not-found') {
      throw new ErroHttp(500, 'Não foi possível remover a conta.');
    }
  }
  await db.doc(`users/${uid}`).delete();

  // Só papel e uid do removido (nunca e-mail ou nome)
  await registrarAtividade(db, {
    em: new Date(),
    atorUid: adminUid,
    atorPapel: 'admin',
    acao: 'usuario_removido',
    alvoId: uid,
    antes: perfilAntes
  });

  return {
    ok: true,
    canceladas,
    pagosParaReembolso: pagos,
    ...(pagos
      ? { aviso: `${pagos === 1 ? '1 agendamento pago foi cancelado' : `${pagos} agendamentos pagos foram cancelados`}: faça o reembolso manualmente no Asaas.` }
      : {})
  };
}

// Troca (ou remove) o condomínio de um cliente ou gerente. O próprio usuário só define o condomínio
// uma vez (firestore.rules); mudanças posteriores passam por aqui, com o Admin SDK.
export async function definirCondominio(deps, authorization, corpo) {
  const { db } = deps;
  const adminUid = await exigirAdmin(deps, authorization);

  exigirObjeto(corpo);
  const uid = texto(corpo.uid);
  if (!UID_RE.test(uid)) throw new ErroHttp(400, 'Usuário inválido.');

  const pedido = corpo.condominioId;
  if (pedido !== null && typeof pedido !== 'string') throw new ErroHttp(400, 'Condomínio inválido.');
  const condominioId = pedido === null ? null : texto(pedido);
  if (condominioId !== null && !CONDOMINIO_RE.test(condominioId)) {
    throw new ErroHttp(400, 'Condomínio inválido.');
  }

  const alvo = await db.doc(`users/${uid}`).get();
  if (!alvo.exists) throw new ErroHttp(404, 'Usuário não encontrado.');
  const role = alvo.data().role;
  if (role !== 'cliente' && role !== 'gerente') {
    throw new ErroHttp(400, 'Só clientes e gerentes pertencem a um condomínio.');
  }

  if (condominioId !== null) {
    const condo = await db.doc(`condominios/${condominioId}`).get();
    if (!condo.exists) throw new ErroHttp(404, 'Condomínio não encontrado.');
  }

  const condominioAntes = alvo.data().condominioId ?? null;
  await db.doc(`users/${uid}`).update({ condominioId });
  await registrarAtividade(db, {
    em: new Date(),
    atorUid: adminUid,
    atorPapel: 'admin',
    acao: 'condominio_vinculado',
    alvoId: uid,
    antes: { condominioId: condominioAntes },
    depois: { condominioId }
  });
  return { ok: true, uid, condominioId };
}

// Dados que só o Authentication tem (data de cadastro e último acesso), lidos pelo Admin SDK.
// Só admin; devolve apenas as duas datas (nada de e-mail, telefone ou provedores).
export async function detalharUsuario(deps, authorization, corpo) {
  const { auth } = deps;
  await exigirAdmin(deps, authorization);

  exigirObjeto(corpo);
  const uid = texto(corpo.uid);
  if (!UID_RE.test(uid)) throw new ErroHttp(400, 'Usuário inválido.');

  try {
    const { metadata } = await auth.getUser(uid);
    const data = (v) => {
      const t = v ? new Date(v) : null;
      return t && !Number.isNaN(t.getTime()) ? t.toISOString() : null;
    };
    return { criadoEm: data(metadata?.creationTime), ultimoAcesso: data(metadata?.lastSignInTime) };
  } catch (e) {
    if (e?.code === 'auth/user-not-found') throw new ErroHttp(404, 'Usuário não encontrado.');
    throw new ErroHttp(502, 'Não foi possível consultar o usuário.');
  }
}
