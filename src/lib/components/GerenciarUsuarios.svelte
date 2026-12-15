<script lang="ts">
  import { tick } from 'svelte';
  import ChecklistSenha from '$lib/components/ChecklistSenha.svelte';
  import { emailValido, mensagemSenha, rolarAte, type Problema } from '$lib/validacao';
  import { collection, getDocs } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import { chamarApi } from '$lib/api';
  import { authStore, type Papel } from '$lib/auth.svelte';
  import Icone from '$lib/components/Icone.svelte';

  type Usuario = {
    uid: string;
    nome: string;
    email: string;
    role: Papel;
    condominioId: string | null;
    especialidade?: string | null;
  };

  const papeis: { id: Papel; nome: string }[] = [
    { id: 'cliente', nome: 'Cliente' },
    { id: 'gerente', nome: 'Gerente' },
    { id: 'funcionario', nome: 'Funcionário' },
    { id: 'admin', nome: 'Administrador' }
  ];
  const nomePapel = (p: string) => papeis.find((x) => x.id === p)?.nome ?? p;

  let usuarios = $state<Usuario[]>([]);
  let carregando = $state(true);
  let erroLista = $state('');

  let formAberto = $state(false);
  let nome = $state('');
  let email = $state('');
  let senha = $state('');
  let role = $state<Papel>('cliente');
  let especialidade = $state(''); // só funcionário: '' ou 'insulfilm'
  let condominioId = $state('');
  let salvando = $state(false);
  let erroForm = $state('');

  // vínculo com condomínio (só cliente e gerente), feito pela API (as regras só deixam o próprio usuário definir uma vez)
  let vinculando = $state<Usuario | null>(null);
  let opcoesCondominio = $state<{ id: string; nome: string }[]>([]);
  let escolhido = $state('');
  let vinculandoSalvando = $state(false);
  let erroVinculo = $state('');
  const nomeCondominio = (id: string | null) =>
    id ? (opcoesCondominio.find((c) => c.id === id)?.nome ?? id) : '';

  let removendo = $state<Usuario | null>(null);
  let apagando = $state(false);
  let erroRemover = $state('');
  let avisoRemocao = $state(''); // reembolso manual de agendamentos pagos cancelados na remoção

  const precisaCondominio = $derived(role === 'cliente' || role === 'gerente');

  let erroEl = $state<HTMLParagraphElement>();
  let tentou = $state(false); // depois da 1ª tentativa, o checklist da senha mostra o que falta em vermelho
  let sucesso = $state('');
  type Campo = 'nome' | 'email' | 'senha' | 'condominio';
  let campoInvalido = $state<Campo | ''>('');
  const refs: Partial<Record<Campo, HTMLElement>> = {};

  // Cada validação que falha diz exatamente o que falta e qual campo marcar; nunca um retorno mudo
  function validar(): Problema<Campo> | null {
    if (!nome.trim()) return { campo: 'nome', mensagem: 'Informe o nome.' };
    if (nome.trim().length > 100) return { campo: 'nome', mensagem: 'O nome pode ter no máximo 100 caracteres.' };
    if (!email.trim()) return { campo: 'email', mensagem: 'Informe o e-mail.' };
    if (!emailValido(email)) return { campo: 'email', mensagem: 'O e-mail parece inválido. Confira e tente de novo.' };
    if (!senha) return { campo: 'senha', mensagem: 'Informe uma senha temporária.' };
    const fraca = mensagemSenha(senha);
    if (fraca) return { campo: 'senha', mensagem: fraca + '.' };
    if (precisaCondominio && condominioId.trim() && !/^[A-Za-z0-9_-]{1,100}$/.test(condominioId.trim())) {
      return { campo: 'condominio', mensagem: 'O id do condomínio só pode ter letras, números, hífen e sublinhado.' };
    }
    return null;
  }

  async function carregar() {
    carregando = true;
    erroLista = '';
    try {
      const snap = await getDocs(collection(db, 'users'));
      usuarios = snap.docs
        .map((d) => ({ uid: d.id, ...(d.data() as Omit<Usuario, 'uid'>) }))
        .sort((a, b) => (a.nome ?? '').localeCompare(b.nome ?? ''));
    } catch {
      erroLista = 'Não foi possível carregar os usuários.';
    } finally {
      carregando = false;
    }
  }

  $effect(() => {
    carregar();
    carregarCondominios();
  });

  function abrirForm() {
    nome = '';
    email = '';
    senha = '';
    role = 'cliente';
    condominioId = '';
    especialidade = '';
    erroForm = '';
    campoInvalido = '';
    tentou = false;
    sucesso = '';
    formAberto = true;
  }

  const mensagem = (e: any, padrao: string) => e?.message || padrao;

  async function criar() {
    if (salvando) return;
    // O estado de carregando vem ANTES de qualquer outro passo
    salvando = true;
    erroForm = '';
    campoInvalido = '';
    sucesso = '';
    tentou = true;
    try {
      const problema = validar();
      if (problema) {
        erroForm = problema.mensagem;
        campoInvalido = problema.campo;
        rolarAte(refs[problema.campo]);
        return;
      }
      await chamarApi('criar', {
        nome: nome.trim(),
        email: email.trim(),
        senha,
        role,
        condominioId: precisaCondominio ? condominioId.trim() || null : null,
        especialidade: role === 'funcionario' && especialidade ? especialidade : null
      });
      formAberto = false;
      sucesso = `Usuário ${nome.trim()} criado com sucesso.`;
      await carregar();
    } catch (e) {
      erroForm = mensagem(e, 'Não foi possível criar o usuário.');
    } finally {
      salvando = false;
      // O erro pode ficar fora da tela num formulário longo no iPhone: traz para a vista
      if (erroForm) tick().then(() => erroEl?.scrollIntoView?.({ block: 'nearest' }));
    }
  }

  async function carregarCondominios() {
    try {
      const snap = await getDocs(collection(db, 'condominios'));
      opcoesCondominio = snap.docs
        .map((d) => ({ id: d.id, nome: (d.data() as { nome?: string }).nome ?? d.id }))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    } catch {
      opcoesCondominio = [];
    }
  }

  async function abrirVinculo(u: Usuario) {
    erroVinculo = '';
    escolhido = u.condominioId ?? '';
    vinculando = u;
    await carregarCondominios();
  }

  async function salvarVinculo() {
    if (!vinculando) return;
    vinculandoSalvando = true;
    erroVinculo = '';
    try {
      await chamarApi('condominio', { uid: vinculando.uid, condominioId: escolhido || null });
      vinculando = null;
      await carregar();
    } catch (e) {
      erroVinculo = mensagem(e, 'Não foi possível alterar o condomínio.');
    } finally {
      vinculandoSalvando = false;
    }
  }

  async function remover() {
    if (!removendo) return;
    apagando = true;
    erroRemover = '';
    try {
      const r = await chamarApi('remover', { uid: removendo.uid });
      removendo = null;
      avisoRemocao = typeof r?.aviso === 'string' ? r.aviso : '';
      await carregar();
    } catch (e) {
      erroRemover = mensagem(e, 'Não foi possível remover o usuário.');
    } finally {
      apagando = false;
    }
  }
</script>

<div class="topo">
  <h2>Usuários ({usuarios.length})</h2>
  <button class="btn-primario novo" onclick={abrirForm}>Novo usuário</button>
</div>

{#if sucesso}
  <p class="ok-form" role="status">{sucesso}</p>
{/if}
{#if avisoRemocao}
  <p class="erro" role="alert">{avisoRemocao}</p>
{/if}

{#if carregando}
  <p class="aviso">Carregando...</p>
{:else if erroLista}
  <p class="erro">{erroLista}</p>
{:else}
  <div class="lista">
    {#each usuarios as u (u.uid)}
      <div class="linha card">
        <a class="dados" href={`/admin/usuarios/${u.uid}`} aria-label={`Abrir ${u.nome || u.email}`}>
          <strong>{u.nome || '(sem nome)'}</strong>
          <small>{u.email}</small>
          <small>
            <span class="papel">{nomePapel(u.role)}{#if u.especialidade === 'insulfilm'} · Insulfilm{/if}</span>
            {#if u.condominioId}· {nomeCondominio(u.condominioId)}{/if}
          </small>
        </a>
        {#if u.uid !== authStore.usuario?.uid}
          {#if u.role === 'cliente' || u.role === 'gerente'}
            <button class="sec" aria-label={`Condomínio de ${u.nome || u.email}`} onclick={() => abrirVinculo(u)}>
              Condomínio
            </button>
          {/if}
          <button
            class="remover"
            aria-label={`Remover ${u.nome || u.email}`}
            onclick={() => ((erroRemover = ''), (removendo = u))}
          >
            Remover
          </button>
        {:else}
          <span class="voce">Você</span>
        {/if}
      </div>
    {/each}
  </div>
{/if}

{#if formAberto}
  <div class="camada" role="dialog" aria-modal="true" aria-label="Novo usuário">
    <!-- novalidate: a validação nativa (required/email) não mostra nada no WKWebView e travaria o envio em silêncio -->
    <form class="caixa" novalidate onsubmit={(e) => (e.preventDefault(), criar())}>
      <h2>Novo usuário</h2>

      <label class="campo">
        <span>Nome</span>
        <input type="text" bind:value={nome} bind:this={refs.nome} aria-invalid={campoInvalido === 'nome'} />
      </label>
      <label class="campo">
        <span>E-mail</span>
        <input type="email" bind:value={email} bind:this={refs.email} aria-invalid={campoInvalido === 'email'} autocapitalize="none" />
      </label>
      <label class="campo">
        <span>Senha temporária</span>
        <input type="text" bind:value={senha} bind:this={refs.senha} aria-invalid={campoInvalido === 'senha'} autocomplete="off" autocapitalize="none" />
      </label>
      <ChecklistSenha {senha} {tentou} />
      <label class="campo">
        <span>Papel</span>
        <select bind:value={role}>
          {#each papeis as p}<option value={p.id}>{p.nome}</option>{/each}
        </select>
      </label>
      {#if role === 'funcionario'}
        <label class="campo">
          <span>Especialidade</span>
          <select bind:value={especialidade} aria-label="Especialidade">
            <option value="">Nenhuma (lavagem e estética)</option>
            <option value="insulfilm">Insulfilm (profissional externo)</option>
          </select>
        </label>
      {/if}
      {#if precisaCondominio}
        <label class="campo">
          <span>Condomínio (id)</span>
          <input type="text" bind:value={condominioId} bind:this={refs.condominio} aria-invalid={campoInvalido === 'condominio'} placeholder="Ex: condominio-teste" autocapitalize="none" />
        </label>
      {/if}

      {#if erroForm}<p class="erro-form" role="alert" bind:this={erroEl}>{erroForm}</p>{/if}

      <!-- Nunca desabilitado por validação (um botão desabilitado não responde ao toque nem explica nada) -->
      <button class="btn-primario" type="submit" disabled={salvando} aria-busy={salvando}>
        {salvando ? 'Criando...' : 'Criar usuário'}
      </button>
      <button class="btn-secundario" type="button" onclick={() => (formAberto = false)}>
        Cancelar
      </button>
    </form>
  </div>
{/if}

{#if vinculando}
  <div class="camada" role="dialog" aria-modal="true" aria-label="Condomínio do usuário">
    <form class="caixa" onsubmit={(e) => (e.preventDefault(), salvarVinculo())}>
      <h2>Condomínio</h2>
      <p>{vinculando.nome || vinculando.email} ({nomePapel(vinculando.role)})</p>
      <label class="campo">
        <span>Condomínio</span>
        <select bind:value={escolhido}>
          <option value="">Sem condomínio</option>
          {#each opcoesCondominio as c}<option value={c.id}>{c.nome}</option>{/each}
        </select>
        {#if opcoesCondominio.length === 0}<small>Cadastre um condomínio na aba Condomínios.</small>{/if}
      </label>
      {#if erroVinculo}<p class="erro">{erroVinculo}</p>{/if}
      <button class="btn-primario" type="submit" disabled={vinculandoSalvando}>
        {vinculandoSalvando ? 'Salvando...' : 'Salvar'}
      </button>
      <button class="btn-secundario" type="button" onclick={() => (vinculando = null)}>Cancelar</button>
    </form>
  </div>
{/if}

{#if removendo}
  <div class="camada" role="dialog" aria-modal="true" aria-label="Confirmar remoção">
    <div class="caixa">
      <h2>Remover usuário?</h2>
      <p>
        {removendo.nome || removendo.email} ({nomePapel(removendo.role)}) perde o acesso e o perfil é
        apagado. Os agendamentos futuros em aberto são cancelados e os horários liberados. Isso não pode ser desfeito.
      </p>
      {#if erroRemover}<p class="erro">{erroRemover}</p>{/if}
      <button class="btn-primario perigo" onclick={remover} disabled={apagando}>
        {apagando ? 'Removendo...' : 'Remover'}
      </button>
      <button class="btn-secundario" onclick={() => (removendo = null)} disabled={apagando}>
        Cancelar
      </button>
    </div>
  </div>
{/if}

<style>
  .topo {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 12px;
  }

  .topo h2 {
    font-size: 1.05rem;
  }

  .novo {
    width: auto;
    padding: 10px 14px;
    font-size: 0.85rem;
  }

  .lista {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .linha {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 12px 14px;
  }

  .dados {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
    min-height: 44px;
    justify-content: center;
    color: inherit;
    text-decoration: none;
  }

  .dados small {
    color: var(--texto-suave);
    font-size: 0.78rem;
    overflow-wrap: anywhere;
  }

  .papel {
    font-weight: 700;
    color: var(--teal-700);
  }

  .remover {
    flex: none;
    padding: 8px 12px;
    border-radius: 999px;
    background: transparent;
    border: 1px solid var(--erro);
    color: var(--erro);
    font-size: 0.8rem;
    font-weight: 600;
  }

  .sec {
    flex: none;
    padding: 8px 12px;
    border-radius: 999px;
    background: transparent;
    border: 1px solid var(--card-borda);
    color: var(--texto);
    font-size: 0.8rem;
    font-weight: 600;
  }

  .voce {
    font-size: 0.78rem;
    color: var(--texto-suave);
  }

  .aviso {
    color: var(--texto-suave);
  }

  .erro {
    color: var(--erro);
    font-size: 0.85rem;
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

  .campo input,
  .campo select {
    padding: 13px 14px;
    border-radius: var(--raio);
    border: 1px solid var(--card-borda);
    background: var(--card);
    color: var(--texto);
    font: inherit;
  }

  .campo small {
    font-size: 0.75rem;
    color: var(--texto-suave);
  }

  .campo small.ok {
    color: var(--ok-texto);
  }

  .perigo {
    background: var(--erro);
    color: var(--white);
  }
</style>
