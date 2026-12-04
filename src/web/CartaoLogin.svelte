<script lang="ts">
  // Tela de login do painel web (só apresentação; a lógica de acesso fica em Entrada.svelte)
  import logo from '$lib/assets/logo.png';

  let {
    ocupado = '',
    erro = '',
    aviso = '',
    aoGoogle,
    aoEntrar,
    aoRecuperar
  }: {
    ocupado?: '' | 'google' | 'senha' | 'recuperar';
    erro?: string;
    aviso?: string;
    aoGoogle: () => void;
    aoEntrar: (email: string, senha: string) => void;
    aoRecuperar: (email: string) => void;
  } = $props();

  // Login com Google desligado: só aparece com VITE_LOGIN_GOOGLE=true no ambiente do build
  const LOGIN_GOOGLE_ATIVO = import.meta.env.VITE_LOGIN_GOOGLE === 'true';

  let email = $state('');
  let senha = $state('');
  let visivel = $state(false);
</script>

<main class="tela">
  <section class="cartao">
    <img class="logo" src={logo} alt="Grupo Target Auto Spa" width="756" height="197" />
    <h1>Painel administrativo</h1>
    <p class="sub">Acesso restrito à administração.</p>

    {#if LOGIN_GOOGLE_ATIVO}
      <button type="button" class="botao google" disabled={!!ocupado} aria-busy={ocupado === 'google'} onclick={aoGoogle}>
        <!-- Logo "G" oficial: as quatro cores são exigência da marca Google -->
        <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        </svg>
        {ocupado === 'google' ? 'Aguarde...' : 'Entrar com Google'}
      </button>

      <p class="separador">ou</p>
    {/if}

    <form novalidate onsubmit={(e) => (e.preventDefault(), aoEntrar(email, senha))}>
      <label for="login-email">E-mail</label>
      <input id="login-email" type="email" inputmode="email" autocomplete="username" autocapitalize="none" placeholder="voce@exemplo.com" bind:value={email} />

      <label for="login-senha">Senha</label>
      <div class="senha">
        <input id="login-senha" type={visivel ? 'text' : 'password'} autocomplete="current-password" placeholder="Sua senha" bind:value={senha} />
        <button type="button" class="olho" aria-label="Mostrar senha" aria-pressed={visivel} onclick={() => (visivel = !visivel)}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
            <circle cx="12" cy="12" r="3" />
            {#if visivel}<path d="M4 4l16 16" />{/if}
          </svg>
        </button>
      </div>

      <button type="submit" class="botao entrar" disabled={!!ocupado} aria-busy={ocupado === 'senha'}>
        {ocupado === 'senha' ? 'Aguarde...' : 'Entrar'}
      </button>
    </form>

    <button type="button" class="esqueci" disabled={!!ocupado} onclick={() => aoRecuperar(email)}>Esqueci minha senha</button>

    {#if erro}<p role="alert" class="erro">{erro}</p>{/if}
    {#if aviso}<p role="status" class="aviso">{aviso}</p>{/if}
  </section>
</main>

<style>
  .tela { min-height: 100dvh; display: grid; place-items: center; padding: 24px; background: linear-gradient(160deg, var(--navy-900) 0%, var(--navy-700) 100%); }
  .cartao { width: 100%; max-width: 400px; display: flex; flex-direction: column; align-items: center; padding: 32px 28px; text-align: center; background: var(--superficie); border: 1px solid var(--superficie-borda); border-radius: var(--raio-grande); }
  .logo { width: auto; height: auto; max-width: 220px; max-height: 72px; margin-bottom: 20px; }
  h1 { font-size: 1.5rem; color: var(--texto-claro); }
  .sub { margin: 6px 0 24px; color: var(--texto-claro-suave); font-size: 0.95rem; }
  .botao { display: flex; align-items: center; justify-content: center; gap: 10px; width: 100%; height: 52px; border-radius: var(--raio); font-size: 1rem; font-weight: 700; }
  /* Só usado com o login Google ligado. Fundo branco: exigência da marca (exceção em tema.test.ts) */
  .google { background: #fff; color: var(--texto); border: 1px solid var(--card-borda); }
  .google:hover:enabled { filter: brightness(0.95); }
  .entrar { margin-top: 18px; background: var(--gold-500); color: var(--navy-900); }
  .entrar:hover:enabled { filter: brightness(1.08); }
  .botao:active:enabled { transform: translateY(1px); filter: brightness(0.9); }
  button:disabled { opacity: 0.6; cursor: progress; }
  button:focus-visible, input:focus-visible { outline: 3px solid var(--gold-100); outline-offset: 2px; }
  .separador { display: flex; align-items: center; gap: 10px; width: 100%; margin: 16px 0; color: var(--texto-claro-suave); font-size: 0.85rem; }
  .separador::before, .separador::after { content: ''; flex: 1; height: 1px; background: var(--superficie-borda); }
  form { display: flex; flex-direction: column; width: 100%; text-align: left; }
  label { margin-bottom: 6px; color: var(--texto-claro-suave); font-size: 0.82rem; font-weight: 600; }
  input { width: 100%; padding: 13px 14px; margin-bottom: 12px; font: inherit; color: var(--texto); background: var(--card); border: 1px solid var(--card-borda); border-radius: var(--raio); }
  input::placeholder { color: var(--texto-suave-aa); opacity: 1; }
  .senha { position: relative; }
  .senha input { padding-right: 52px; margin-bottom: 0; }
  .olho { position: absolute; top: 50%; right: 6px; transform: translateY(-50%); display: grid; place-items: center; width: 40px; height: 40px; border-radius: 10px; background: transparent; color: var(--texto); }
  .esqueci { margin-top: 14px; padding: 4px; background: transparent; color: var(--texto-claro); font-size: 0.9rem; text-decoration: underline; }
  .erro { margin-top: 12px; color: var(--erro-vivo); font-size: 0.9rem; }
  .aviso { margin-top: 12px; color: var(--texto-claro); font-size: 0.9rem; }
</style>
