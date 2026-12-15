// Vagas órfãs em `ocupacao`: o agendamento não existe, está cancelado, não lista a vaga ou é de usuário removido.
// Uso (na sua máquina), com Application Default Credentials, sem arquivo de chave:
//   gcloud auth application-default login
//   node scripts/vagas-orfas.js            (SIMULAÇÃO: só lista; nada é gravado)
//   node scripts/vagas-orfas.js --aplicar  (apaga as vagas listadas)
// Rode a simulação primeiro e confira a lista. Só imprime ids de vaga e o motivo (nunca dados de pessoas).
// O projeto pode ser trocado com GCLOUD_PROJECT.
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { limparVagasOrfas } from '../_lib/vagas.js';

const projectId = process.env.GCLOUD_PROJECT || 'target-auto-spa-33842';
const aplicar = process.argv.includes('--aplicar');

initializeApp({ credential: applicationDefault(), projectId });

try {
  const r = await limparVagasOrfas(getFirestore(), { aplicar });
  console.log(`Projeto ${projectId}: ${r.total} vaga(s) verificada(s), ${r.orfas.length} órfã(s).`);
  for (const o of r.orfas) console.log(` - ocupacao/${o.id}  (${o.motivo})`);
  console.log(aplicar ? `${r.apagadas} vaga(s) apagada(s).` : 'SIMULAÇÃO: nada foi gravado. Use --aplicar para apagar.');
} catch (e) {
  if (/Could not load the default credentials|invalid_grant|reauth/i.test(String(e?.message))) {
    console.error('Sem credenciais. Rode: gcloud auth application-default login');
    process.exit(2);
  }
  throw e;
}
