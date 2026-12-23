// Grava o campo `incluiLavagem` (true/false) nos documentos de /servicos que já estão publicados.
// Simula por padrão; só grava com --aplicar. Só toca esse campo (merge) e só em documentos existentes.
// Uso: gcloud auth application-default login && node scripts/catalogo-incluilavagem.js [--aplicar]
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { IDS_COM_LAVAGEM } from '../_lib/lavagem.js';

const aplicar = process.argv.includes('--aplicar');
const projectId = process.env.GCLOUD_PROJECT || 'target-auto-spa-33842';
initializeApp({ credential: applicationDefault(), projectId });
const db = getFirestore();

const snap = await db.collection('servicos').get();
let mudar = 0;
let lote = db.batch();
for (const d of snap.docs) {
  const valor = IDS_COM_LAVAGEM.includes(d.id);
  if (d.data().incluiLavagem === valor) continue;
  mudar++;
  console.log(`${d.id}: incluiLavagem ${String(d.data().incluiLavagem)} -> ${valor}`);
  if (aplicar) lote.set(d.ref, { incluiLavagem: valor }, { merge: true });
}
if (aplicar && mudar) await lote.commit();
console.log(aplicar ? `Gravado em ${mudar} documento(s).` : `${mudar} documento(s) seriam alterados. Rode com --aplicar para gravar.`);
