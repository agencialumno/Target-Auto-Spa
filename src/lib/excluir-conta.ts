// Exclusão da própria conta: reautentica (senha, Google ou Apple), pede a exclusão ao servidor e sai.
import { chamarApi } from './api';
import { authStore } from './auth.svelte';

export const PALAVRA = 'EXCLUIR';

export async function excluirMinhaConta(senha?: string) {
  const { appleCode } = await authStore.reautenticar(senha);
  await chamarApi('excluir', { confirmacao: PALAVRA, ...(appleCode ? { appleCode } : {}) }, 'conta');
  // O servidor já apagou o usuário: sair só limpa o aparelho
  await authStore.sair().catch(() => {});
}
