<script lang="ts">
  // Cancelamento de agendamento por admin, gerente (e cliente): botão + confirmação com motivo opcional.
  // A API decide a permissão pelo papel gravado no banco; aqui só se mostra o botão quando o status permite.
  import { app } from '$lib/app.svelte';
  import { authStore } from '$lib/auth.svelte';
  import { AVISO_PAGO, MOTIVO_MAX, podeCancelar, type Agendamento } from '$lib/agendamentos';

  let {
    ag,
    mostrarBotao = true,
    aberto = $bindable(false),
    aoConcluir
  }: { ag: Agendamento; mostrarBotao?: boolean; aberto?: boolean; aoConcluir?: (aviso: string) => void } = $props();

  const papel = $derived(authStore.perfil?.role);
  const pago = $derived(ag.pagamento?.status === 'pago');
  let motivo = $state('');
  let cancelando = $state(false);
  let erro = $state('');
  let aviso = $state('');

  function abrir() {
    erro = '';
    motivo = '';
    aberto = true;
  }

  async function confirmar() {
    if (cancelando) return;
    cancelando = true;
    erro = '';
    try {
      const r = await app.cancelar(ag.id, motivo);
      aberto = false;
      aviso = r.aviso ?? '';
      aoConcluir?.(aviso);
    } catch (e) {
      erro = e instanceof Error && e.message ? e.message : 'Não foi possível cancelar. Tente novamente.';
    } finally {
      cancelando = false;
    }
  }
</script>

{#if mostrarBotao && podeCancelar(ag, papel)}
  <button type="button" class="btn-secundario cancelar" onclick={abrir}>Cancelar agendamento</button>
{/if}
{#if aviso}<p class="aviso-pago" role="status">{aviso}</p>{/if}

{#if aberto}
  <div class="camada" role="dialog" aria-modal="true" aria-label="Cancelar agendamento">
    <div class="caixa">
      <h2>Cancelar agendamento?</h2>
      <p>O horário será liberado e a cobrança em aberto, se houver, será encerrada. Isso não pode ser desfeito.</p>
      {#if pago}<p class="aviso-pago" role="alert">{AVISO_PAGO}</p>{/if}
      <label class="campo">
        <span>Motivo (opcional)</span>
        <textarea bind:value={motivo} maxlength={MOTIVO_MAX} rows="3"></textarea>
        <small>{motivo.length}/{MOTIVO_MAX}</small>
      </label>
      {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
      <button type="button" class="btn-primario perigo" onclick={confirmar} disabled={cancelando}>
        {cancelando ? 'Cancelando...' : 'Cancelar agendamento'}
      </button>
      <button type="button" class="btn-secundario" onclick={() => (aberto = false)} disabled={cancelando}>Voltar</button>
    </div>
  </div>
{/if}

<style>
  .cancelar {
    width: 100%;
    margin-top: 16px;
  }

  .camada {
    position: fixed;
    inset: 0;
    z-index: 60;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    background: var(--veu);
  }

  .caixa {
    width: 100%;
    max-width: 380px;
    max-height: 90dvh;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 20px;
    background: var(--folha);
    color: var(--texto);
    border-radius: var(--raio-grande);
  }

  .caixa h2 {
    margin: 0;
  }

  .campo {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .campo span {
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--texto-suave);
  }

  textarea {
    padding: 10px;
    border-radius: 12px;
    border: 1px solid var(--card-borda);
    font: inherit;
    resize: vertical;
  }

  small {
    align-self: flex-end;
    color: var(--texto-suave);
  }

  .aviso-pago {
    padding: 10px 12px;
    border-radius: 12px;
    border: 1px solid var(--erro);
    color: var(--erro);
    font-weight: 600;
    font-size: 0.9rem;
  }

  .erro {
    color: var(--erro);
    font-size: 0.9rem;
  }

  .perigo {
    background: var(--erro);
    color: var(--white);
  }
</style>
