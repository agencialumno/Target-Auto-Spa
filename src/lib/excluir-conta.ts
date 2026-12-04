// Exclusão da própria conta: reautentica (senha, Google ou Apple), pede a exclusão ao servidor e sai.
import { chamarApi } from './api';
import { authStore } from './auth.svelte';

export const PALAVRA = 'EXCLUIR';
// A mesma do servidor (api-vercel/_lib/conta.js)
export const MENSAGEM_PAGO = 'Você tem serviço pago agendado. Cancele pelo app ou fale com o gerente antes de excluir a conta.';

export async function excluirMinhaConta(senha?: string) {
  const { appleCode } = await authStore.reautenticar(senha);
  await chamarApi('excluir', { confirmacao: PALAVRA, ...(appleCode ? { appleCode } : {}) }, 'conta');
  // O servidor já apagou o usuário: sair só limpa o aparelho
  await authStore.sair().catch(() => {});
}
