<script lang="ts">
  // "Excluir minha conta": aviso do que acontece e depois confirmação (EXCLUIR + identidade)
  import { goto } from '$app/navigation';
  import { app } from '$lib/app.svelte';
  import { nomesItens, resumoExclusao } from '$lib/agendamentos';
  import { authStore } from '$lib/auth.svelte';
  import { reserva } from '$lib/reserva.svelte';
  import { excluirMinhaConta, MENSAGEM_PAGO, PALAVRA } from '$lib/excluir-conta';

  let etapa = $state<'fechado' | 'aviso' | 'confirmar'>('fechado');
  let palavra = $state('');
  let senha = $state('');
  let ocupado = $state(false);
  let erro = $state('');

  const metodo = $derived(etapa === 'confirmar' ? authStore.metodoReautenticacao() : 'senha');
  const resumo = $derived(resumoExclusao(app.agendamentos));
  const bloqueado = $derived(resumo.pagos.length > 0);
  const pronto = $derived(!bloqueado && palavra.trim().toUpperCase() === PALAVRA && (metodo !== 'senha' || !!senha));
  const dia = (d: string) => d.split('-').reverse().join('/');

  function fechar() {
    etapa = 'fechado';
    palavra = senha = erro = '';
  }

  async function excluir(e: Event) {
    e.preventDefault();
    if (ocupado || !pronto) return;
    ocupado = true;
    erro = '';
    try {
      await excluirMinhaConta(metodo === 'senha' ? senha : undefined);
      reserva.reiniciar();
      await goto('/', { replaceState: true });
    } catch (e) {
      erro = (e as Error)?.message || 'Não foi possível excluir a conta. Tente novamente.';
    } finally {
      ocupado = false;
    }
  }
</script>

{#snippet futuros()}
  {#if bloqueado}
    <p class="erro" role="alert">{MENSAGEM_PAGO}</p>
    <ul aria-label="Serviços pagos agendados">
      {#each resumo.pagos as a (a.id)}<li><a href={`/cliente/agendamentos/${a.id}`}>{dia(a.data)} às {a.hora} · {nomesItens(a.itens)}</a></li>{/each}
    </ul>
  {:else if !app.carregado}
    <p>Conferindo seus agendamentos...</p>
  {:else if resumo.cancelados.length === 0}
    <p>Nenhum agendamento futuro será cancelado.</p>
  {:else}
    <p><strong>{resumo.cancelados.length === 1 ? '1 agendamento futuro será cancelado' : `${resumo.cancelados.length} agendamentos futuros serão cancelados`}:</strong></p>
    <ul aria-label="Agendamentos que serão cancelados">
      {#each resumo.cancelados as a (a.id)}<li>{dia(a.data)} às {a.hora} · {nomesItens(a.itens)}</li>{/each}
    </ul>
  {/if}
{/snippet}

{#if etapa === 'fechado'}
  <button type="button" class="abrir card" onclick={() => (etapa = 'aviso')}>Excluir minha conta</button>
{:else if etapa === 'aviso'}
  <div class="caixa card">
    <h3>O que acontece ao excluir</h3>
    <ul>
      <li>Seu acesso, seu perfil, suas conversas e as fotos dos seus atendimentos são apagados.</li>
      <li>Agendamentos futuros não pagos e cobranças em aberto são cancelados.</li>
      <li>Com serviço pago ainda por fazer, a conta não pode ser excluída.</li>
      <li>Registros de serviços e pagamentos são mantidos sem os seus dados pessoais, por obrigação fiscal e legal.</li>
      <li>Não é possível desfazer.</li>
    </ul>
    {@render futuros()}
    <div class="botoes">
      <button type="button" class="btn-secundario" onclick={fechar}>Cancelar</button>
      <button type="button" class="btn-secundario perigo" disabled={bloqueado} onclick={() => (etapa = 'confirmar')}>Continuar</button>
    </div>
  </div>
{:else}
  <form class="caixa card" onsubmit={excluir}>
    {@render futuros()}
    <label>
      <span>Digite {PALAVRA} para confirmar</span>
      <input bind:value={palavra} autocapitalize="characters" autocomplete="off" />
    </label>
    {#if metodo === 'senha'}
      <label>
        <span>Sua senha</span>
        <input type="password" bind:value={senha} autocomplete="current-password" />
      </label>
    {:else}
      <p>Ao confirmar, você entra de novo com {metodo === 'apple' ? 'a Apple' : 'o Google'} para provar que é você.</p>
    {/if}
    {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
    <div class="botoes">
      <button type="button" class="btn-secundario" disabled={ocupado} onclick={fechar}>Cancelar</button>
      <button type="submit" class="btn-secundario perigo" disabled={ocupado || !pronto}>
        {ocupado ? 'Excluindo...' : 'Excluir definitivamente'}
      </button>
    </div>
  </form>
{/if}

<style>
  .abrir { width: 100%; padding: 14px; font: inherit; font-weight: 600; color: var(--erro); text-align: left; }
  .caixa { display: flex; flex-direction: column; gap: 12px; padding: 16px; color: var(--texto); }
  h3 { font-size: 1rem; }
  ul { padding-left: 18px; font-size: 0.9rem; display: flex; flex-direction: column; gap: 6px; }
  label { display: flex; flex-direction: column; gap: 6px; font-size: 0.85rem; font-weight: 600; }
  input { padding: 12px 14px; font: inherit; color: var(--texto); background: var(--folha); border: 1px solid var(--card-borda); border-radius: var(--raio); }
  .botoes { display: flex; gap: 10px; }
  .perigo { color: var(--erro); border-color: var(--erro); }
  button:disabled { opacity: 0.5; }
  .erro { color: var(--erro); font-size: 0.88rem; font-weight: 600; }
</style>
