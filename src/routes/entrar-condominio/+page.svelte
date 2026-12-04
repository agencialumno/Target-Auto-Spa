<script lang="ts">
    import { goto } from "$app/navigation";
    import ExcluirConta from "$lib/components/ExcluirConta.svelte";
    import Icone from "$lib/components/Icone.svelte";
    import { authStore } from "$lib/auth.svelte";
    import { rolarAte } from "$lib/validacao";

    let nome = $state("");
    let carregando = $state(false);
    let erro = $state("");
    let invalido = $state(false);
    let campo = $state<HTMLInputElement>();

    async function confirmar() {
        if (carregando) return;
        // O estado de carregando vem ANTES de qualquer outro passo
        carregando = true;
        erro = "";
        invalido = false;
        try {
            if (!nome.trim()) {
                erro = "Informe o nome do condomínio.";
                invalido = true;
                rolarAte(campo);
                return;
            }
            const resultado = await authStore.entrarNoCondominio(nome);
            if (resultado === "ok") {
                goto("/cliente");
            } else {
                // Hoje não acontece (validação temporariamente desligada em auth.svelte.ts)
                erro =
                    "Condomínio não encontrado. Confira o nome ou fale com a administração.";
            }
        } catch (e) {
            erro =
                (e as Error)?.message ||
                "Não foi possível confirmar o condomínio. Tente novamente.";
        } finally {
            carregando = false;
        }
    }
</script>

<div class="pagina">
    <header class="cab">
        <div class="cab-topo">
            <button
                type="button"
                class="btn-voltar"
                aria-label="Voltar para o login"
                onclick={async () => {
                    await authStore.sair();
                    goto("/");
                }}
            >
                <Icone nome="back" />
            </button>
        </div>
        <h1>Qual é o seu <em>condomínio?</em></h1>
        <p>Assim conseguimos direcionar o atendimento certo até você.</p>
    </header>

    <section class="folha">
        <div class="folha-alca"></div>

        <label class="campo">
            <span>Nome do condomínio</span>
            <input
                type="text"
                bind:value={nome}
                bind:this={campo}
                aria-invalid={invalido}
                placeholder="Ex: Residencial Exemplo"
            />
        </label>

        {#if erro}<p class="erro-form" role="alert">{erro}</p>{/if}

        <button
            class="btn-primario"
            disabled={carregando}
            aria-busy={carregando}
            onclick={confirmar}
        >
            {carregando ? "Buscando..." : "Confirmar"}
        </button>
        <!-- Quem criou a conta e ainda não tem condomínio também precisa poder excluí-la -->
        <div style="margin-top: 24px"><ExcluirConta /></div>
    </section>
</div>

<style>
    .cab p {
        margin-top: 6px;
        color: var(--silver);
        font-size: 0.9rem;
    }

    .campo {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin-bottom: 14px;
    }

    .campo span {
        font-size: 0.82rem;
        font-weight: 600;
        color: var(--texto-suave);
    }

    .campo input {
        padding: 13px 14px;
        border-radius: var(--raio);
        border: 1px solid var(--card-borda);
        background: var(--card);
        font: inherit;
        color: var(--texto);
        outline: none;
    }

    .erro {
        margin-bottom: 12px;
        font-size: 0.85rem;
        color: var(--erro);
    }
</style>
