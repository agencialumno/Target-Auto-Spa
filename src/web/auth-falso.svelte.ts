// Só para testes: authStore reativo, como o real, para reproduzir a ordem usuário → perfil
export const falso = $state({
  carregando: false,
  usuario: null as unknown,
  perfil: null as unknown,
  entrar: (_email: string, _senha: string): Promise<unknown> => Promise.resolve()
});
