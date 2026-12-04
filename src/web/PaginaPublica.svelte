<script lang="ts">
  // Moldura das páginas públicas (sem login): legível no celular, com links entre elas e contato
  import type { Snippet } from 'svelte';
  import { page } from '$app/state';
  import logo from '$lib/assets/logo.png';
  import { DATA_ATUALIZACAO, EMPRESA_EMAIL_CONTATO, EMPRESA_RAZAO_SOCIAL } from '$lib/empresa';

  let { titulo, descricao, children }: { titulo: string; descricao: string; children: Snippet } = $props();

  const LINKS = [
    { href: '/privacidade', rotulo: 'Privacidade' },
    { href: '/termos', rotulo: 'Termos de Uso' },
    { href: '/suporte', rotulo: 'Suporte' }
  ];
</script>

<svelte:head>
  <title>{titulo} · Target Auto Spa</title>
  <meta name="description" content={descricao} />
</svelte:head>

<div class="publica">
  <header>
    <img src={logo} alt="Grupo Target Auto Spa" width="756" height="197" />
    <nav aria-label="Páginas">
      {#each LINKS as l (l.href)}
        <a href={l.href} aria-current={page.url?.pathname === l.href ? 'page' : undefined}>{l.rotulo}</a>
      {/each}
    </nav>
  </header>
  <main>
    <h1>{titulo}</h1>
    <p class="data">Atualizado em {DATA_ATUALIZACAO}.</p>
    {@render children()}
  </main>
  <footer>
    <p>{EMPRESA_RAZAO_SOCIAL} · Contato: <a href={`mailto:${EMPRESA_EMAIL_CONTATO}`}>{EMPRESA_EMAIL_CONTATO}</a></p>
  </footer>
</div>

<style>
  :global(html) { touch-action: auto; }
  .publica { min-height: 100dvh; background: linear-gradient(160deg, var(--navy-900) 0%, var(--navy-700) 100%); padding: 20px 12px; }
  header, main, footer { max-width: 760px; margin: 0 auto; }
  header { display: flex; flex-direction: column; align-items: center; gap: 12px; margin-bottom: 16px; }
  header img { width: auto; height: auto; max-width: 220px; max-height: 64px; }
  nav { display: flex; flex-wrap: wrap; justify-content: center; gap: 16px; }
  nav a, footer { color: var(--texto-claro); }
  nav a { padding: 6px 0; font-weight: 600; text-decoration: underline; }
  nav a[aria-current='page'] { border-bottom: 2px solid var(--gold-500); text-decoration: none; }
  main { background: var(--folha); color: var(--texto); border-radius: var(--raio-grande); padding: 24px 20px; overflow-wrap: anywhere; }
  h1 { font-size: 1.5rem; }
  .data { margin: 6px 0 8px; color: var(--texto-suave-aa); font-size: 0.85rem; }
  main :global(h2) { font-size: 1.1rem; margin: 22px 0 8px; }
  main :global(p), main :global(li) { margin-bottom: 8px; }
  main :global(ul), main :global(ol) { padding-left: 20px; }
  main :global(a) { color: var(--teal-700); text-decoration: underline; }
  footer { margin-top: 16px; text-align: center; font-size: 0.85rem; }
  footer a { text-decoration: underline; }
</style>
