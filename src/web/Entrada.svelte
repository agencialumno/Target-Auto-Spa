<script lang="ts">
  // Porta do painel web: sem login mostra a tela de entrada; admin passa; qualquer outro é desconectado.
  // Google e e-mail/senha passam pelo mesmo portão.
  import type { Snippet } from 'svelte';
  import { authStore } from '$lib/auth.svelte';
  import { decidirAcesso, listaDeEmails, MENSAGEM_NEGADO } from '$lib/web/acesso-admin';
  import { entrarComGoogleWeb, sairWeb } from '$lib/web/auth-web';
  import { traduzErro } from '$lib/auth-erros';
  import { emailValido } from '$lib/validacao';
  import { enviarRecuperacao, temPerfil } from './login-web';
  import CartaoLogin from './CartaoLogin.svelte';

  let { children }: { children: Snippet } = $props();

  const permitidos = listaDeEmails(import.meta.env.VITE_ADMIN_EMAILS);
  const CREDENCIAL = ['auth/invalid-credential', 'auth/user-not-found', 'auth/wrong-password', 'auth/user-disabled'];
  const RECUPERACAO = 'Se o e-mail estiver cadastrado, enviamos as instruções.';

  let ocupado = $state<'' | 'google' | 'senha' | 'recuperar'>('');
  let erro = $state('');
  let aviso = $state('');
  let semPerfil = $state(''); // uid confirmado sem documento de perfil

  // Logo após o login o usuário aparece antes do perfil: sem perfil ainda não é "negado"
  const decisao = $derived.by(() => {
    const u = authStore.usuario;
    if (authStore.carregando || !u) return null;
    if (authStore.perfil) return decidirAcesso(authStore.perfil, u.email, permitidos);
    return semPerfil === u.uid ? 'negado' : null;
  });
  const conferindo = $derived(!!authStore.usuario && decisao === null);

  function negar(mensagem: string) {
    erro = mensagem;
    void sairWeb();
  }

  // Usuário sem perfil carregado: confirma no banco se o documento existe
  $effect(() => {
    const u = authStore.usuario;
    if (authStore.carregando || !u || authStore.perfil) return;
    temPerfil(u.uid).then(
      (existe) => {
        if (!existe && authStore.usuario?.uid === u.uid) semPerfil = u.uid;
      },
      (e) => {
        if (authStore.usuario?.uid === u.uid && !authStore.perfil) negar(traduzErro(e?.code));
      }
    );
  });

  // Logado sem ser admin: mensagem e desconexão imediata
  $effect(() => {
    if (decisao === 'negado') negar(MENSAGEM_NEGADO);
  });

  async function tentar(metodo: 'google' | 'senha', entrar: () => Promise<unknown>) {
    if (ocupado) return;
    ocupado = metodo;
    erro = '';
    aviso = '';
    semPerfil = '';
    try {
      await entrar();
    } catch (e: any) {
      erro = traduzErro(CREDENCIAL.includes(e?.code) ? 'auth/invalid-credential' : e?.code);
    } finally {
      ocupado = '';
    }
  }

  function validarEmail(email: string) {
    aviso = '';
    erro = !email ? 'Informe o e-mail.' : emailValido(email) ? '' : traduzErro('auth/invalid-email');
    return !erro;
  }

  function comSenha(email: string, senha: string) {
    if (ocupado || !validarEmail(email.trim())) return;
    if (!senha) {
      erro = 'Informe a senha.';
      return;
    }
    void tentar('senha', () => authStore.entrar(email.trim(), senha));
  }

  async function recuperar(email: string) {
    if (ocupado || !validarEmail(email.trim())) return;
    ocupado = 'recuperar';
    try {
      await enviarRecuperacao(email.trim());
      aviso = RECUPERACAO;
    } catch (e: any) {
      // Resposta igual para qualquer e-mail; só a falta de rede é dita
      if (e?.code === 'auth/network-request-failed') erro = traduzErro(e.code);
      else aviso = RECUPERACAO;
    } finally {
      ocupado = '';
    }
  }
</script>

{#if decisao === 'permitido'}
  {@render children()}
{:else if !authStore.carregando}
  <CartaoLogin
    ocupado={ocupado || (conferindo ? 'senha' : '')}
    {erro}
    {aviso}
    aoGoogle={() => tentar('google', entrarComGoogleWeb)}
    aoEntrar={comSenha}
    aoRecuperar={recuperar}
  />
{/if}
