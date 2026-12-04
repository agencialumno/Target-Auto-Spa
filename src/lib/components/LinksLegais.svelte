<script lang="ts">
  // Política de Privacidade e Termos: abrem no navegador do sistema
  import { openUrl } from '@tauri-apps/plugin-opener';
  import { URL_PRIVACIDADE, URL_TERMOS } from '$lib/empresa';

  const abrir = (url: string) => (e: Event) => {
    e.preventDefault();
    openUrl(url).catch(() => window.open(url, '_blank', 'noopener'));
  };
</script>

<p class="legais">
  <a href={URL_PRIVACIDADE} onclick={abrir(URL_PRIVACIDADE)}>Política de Privacidade</a>
  <span aria-hidden="true">·</span>
  <a href={URL_TERMOS} onclick={abrir(URL_TERMOS)}>Termos de Uso</a>
</p>

<style>
  .legais { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 20px; font-size: 0.85rem; }
  a { color: var(--teal-700); font-weight: 600; text-decoration: underline; padding: 6px 0; }
</style>
