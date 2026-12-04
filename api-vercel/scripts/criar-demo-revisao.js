// Conta de demonstração para a revisão da Apple e do Google. Rodar manualmente (ver LOJAS.md):
//   DEMO_EMAIL=demo@seudominio DEMO_SENHA='...' node scripts/criar-demo-revisao.js            (só mostra)
//   ... node scripts/criar-demo-revisao.js --aplicar                                          (grava)
//   ... node scripts/criar-demo-revisao.js --limpar --aplicar     (apaga os agendamentos da demo)
// Credenciais do Firebase: gcloud auth application-default login (nenhuma chave em arquivo).
// A senha só vem do ambiente e nunca é impressa.
import { pathToFileURL } from 'node:url';
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { senhaForte } from '../_lib/usuarios.js';
import { vagasDoAgendamento } from '../_lib/webhook-asaas.js';

export const CONDOMINIO_ID = 'condominio-demo';
const SERVICO = { id: 'demo-lavagem', nome: 'Lavagem de demonstração', precoCentavos: 1000, duracaoMin: 60, categoria: 'lavagem', ativo: true, publicado: true };

export async function prepararDemo({ auth, db }, { email, senha, aplicar = false, limpar = false }) {
  if (!/^demo[^@\s]*@[^@\s]+\.[^@\s]+$/.test(email ?? '')) throw new Error('DEMO_EMAIL precisa começar com "demo" (ex.: demo@seudominio.com.br).');
  const passos = [];
  let usuario = null;
  try {
    usuario = await auth.getUserByEmail(email);
  } catch (e) {
    if (e?.code !== 'auth/user-not-found') throw e;
  }
  if (usuario) {
    const p = await db.doc(`users/${usuario.uid}`).get();
    // Nunca assume uma conta de verdade
    if (p.exists && p.data().demo !== true) throw new Error('Já existe uma conta comum com esse e-mail: use outro.');
  }

  if (limpar) {
    if (!usuario) return ['Conta demo não existe: nada a limpar.'];
    const { docs } = await db.collection('agendamentos').where('clienteId', '==', usuario.uid).get();
    for (const d of docs) {
      if (!aplicar) continue;
      for (const v of vagasDoAgendamento(d.data())) {
        const s = await db.doc(`ocupacao/${v}`).get();
        if (s.exists && s.data().agendamentoId === d.id) await db.doc(`ocupacao/${v}`).delete();
      }
      await db.doc(`agendamentos/${d.id}`).delete();
    }
    return [`${docs.length} agendamento(s) da demo ${aplicar ? 'apagado(s)' : 'seriam apagados'}.`];
  }

  if (!senhaForte(senha)) throw new Error('DEMO_SENHA fraca: 8+ caracteres, maiúscula, minúscula, número e símbolo.');

  passos.push('condomínio "Condomínio Demo" (capacidade 5)');
  if (aplicar) await db.doc(`condominios/${CONDOMINIO_ID}`).set({ nome: 'Condomínio Demo', nomeNormalizado: 'condominio demo', capacidade: 5 }, { merge: true });

  passos.push(usuario ? 'usuário demo: senha redefinida' : 'usuário demo criado');
  if (aplicar) {
    usuario = usuario
      ? await auth.updateUser(usuario.uid, { password: senha })
      : await auth.createUser({ email, password: senha, displayName: 'Revisão', emailVerified: true });
    // demo: true só o servidor grava; é o que força o sandbox do Asaas
    await db.doc(`users/${usuario.uid}`).set({ nome: 'Revisão das Lojas', email, role: 'cliente', condominioId: CONDOMINIO_ID, demo: true });
  }

  // O catálogo é o mesmo de todos os clientes: só cria um serviço se não houver nenhum ativo
  const ativos = await db.collection('servicos').where('ativo', '==', true).limit(1).get();
  if (ativos.docs.length) passos.push('catálogo já tem serviço ativo: nada criado');
  else {
    passos.push('catálogo vazio: serviço de demonstração criado (visível a todos os clientes)');
    const { id, ...dados } = SERVICO;
    if (aplicar) await db.doc(`servicos/${id}`).set(dados);
  }
  passos.push('horários: todos livres no condomínio demo (08:00 às 18:00, próximos 14 dias)');
  return passos;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  initializeApp({ credential: applicationDefault(), projectId: process.env.GCLOUD_PROJECT || 'target-auto-spa-33842' });
  const aplicar = process.argv.includes('--aplicar');
  try {
    const passos = await prepararDemo({ auth: getAuth(), db: getFirestore() }, { email: process.env.DEMO_EMAIL, senha: process.env.DEMO_SENHA, aplicar, limpar: process.argv.includes('--limpar') });
    for (const p of passos) console.log(` - ${p}`);
    if (!aplicar) console.log('Simulação: nada foi gravado. Use --aplicar.');
  } catch (e) {
    console.error(String(e?.message ?? e));
    process.exit(1);
  }
}
