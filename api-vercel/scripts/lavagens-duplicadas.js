// SOMENTE LEITURA. Lista agendamentos NÃO cancelados com 2 ou mais itens que incluem lavagem
// (ex.: Banho Geral + "Enceramento + Lavagem Geral") e quanto seria o valor correto.
// Não corrige nem reembolsa nada: o reembolso, se houver, é manual no Asaas.
// Uso (na sua máquina), com Application Default Credentials, sem arquivo de chave:
//   gcloud auth application-default login
//   node scripts/lavagens-duplicadas.js
// O projeto pode ser trocado com GCLOUD_PROJECT.
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { analisarDuplicada } from '../_lib/lavagem.js';

const projectId = process.env.GCLOUD_PROJECT || 'target-auto-spa-33842';
initializeApp({ credential: applicationDefault(), projectId });
const db = getFirestore();

const brl = (c) => (typeof c === 'number' ? (c / 100).toFixed(2).replace('.', ',') : '-');
const dia = (v) => (typeof v === 'string' ? v : '-');

const servicos = new Map((await db.collection('servicos').get()).docs.map((d) => [d.id, d.data()]));

let lidos = 0;
const achados = [];
let ultimo = null;
for (;;) {
  let q = db.collection('agendamentos').orderBy('__name__').limit(300);
  if (ultimo) q = q.startAfter(ultimo);
  const snap = await q.get();
  if (snap.empty) break;
  for (const d of snap.docs) {
    lidos++;
    const ag = d.data();
    if (ag.status === 'cancelado') continue;
    const r = analisarDuplicada(ag, servicos);
    if (r) achados.push({ id: d.id, ag, r });
  }
  ultimo = snap.docs[snap.docs.length - 1];
}

console.log(`Agendamentos lidos: ${lidos}. Com lavagem duplicada: ${achados.length}.`);
let somaDif = 0;
for (const { id, ag, r } of achados) {
  const dif = r.totalCentavos - r.corretoCentavos;
  somaDif += dif;
  console.log('---');
  console.log(`agendamento: ${id}`);
  console.log(`cliente: ${ag.clienteId} (${String(ag.clienteNome ?? '-').slice(0, 60)})`);
  console.log(`data: ${dia(ag.data)} ${dia(ag.hora)}  status: ${ag.status}`);
  console.log(`itens: ${r.itens.join(' + ')}`);
  console.log(`total gravado: R$ ${brl(r.totalCentavos)}  valor correto: R$ ${brl(r.corretoCentavos)}  diferença: R$ ${brl(dif)}`);
  console.log(`pagamento: ${ag.pagamento?.status ?? 'sem pagamento'}`);
}
console.log('---');
console.log(`Diferença total (cobrada a mais, se pagos): R$ ${brl(somaDif)}. Nada foi alterado.`);
