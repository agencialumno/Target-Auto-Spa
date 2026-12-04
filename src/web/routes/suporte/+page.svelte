<script lang="ts">
  import PaginaPublica from '../../PaginaPublica.svelte';
  import * as e from '$lib/empresa';
</script>

<PaginaPublica titulo="Suporte" descricao="Como falar com o Target Auto Spa e resolver dúvidas sobre o aplicativo.">
  <h2>Fale com a gente</h2>
  <p>E-mail: <a href={`mailto:${e.EMPRESA_EMAIL_CONTATO}`}>{e.EMPRESA_EMAIL_CONTATO}</a></p>
  <p>Endereço: {e.EMPRESA_ENDERECO}</p>
  <p>Clientes com conta também podem usar o chat com o gerente dentro do aplicativo.</p>
  <h2>Dúvidas comuns</h2>
  <p><strong>Esqueci minha senha.</strong> Escreva para o e-mail acima a partir do endereço cadastrado.</p>
  <p><strong>Paguei e o agendamento não atualizou.</strong> Abra o aplicativo de novo e toque no agendamento. Se continuar, escreva informando data e horário.</p>
  <p><strong>Quero excluir minha conta.</strong> No aplicativo: Perfil → Conta → “Excluir minha conta”. Veja <a href="/privacidade#excluir">como funciona</a>.</p>
</PaginaPublica>
