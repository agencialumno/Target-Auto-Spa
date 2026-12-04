<script lang="ts">
  import PaginaPublica from '../../PaginaPublica.svelte';
  import * as e from '$lib/empresa';
</script>

<PaginaPublica titulo="Termos de Uso" descricao="Condições de uso do aplicativo Target Auto Spa.">
  <h2>1. O serviço</h2>
  <p>O Target Auto Spa, de {e.EMPRESA_RAZAO_SOCIAL} (CNPJ {e.EMPRESA_CNPJ}), permite que clientes de condomínios atendidos agendem e paguem serviços de cuidado automotivo, acompanhem o atendimento e conversem com o gerente.</p>
  <h2>2. Conta</h2>
  <p>Informe dados verdadeiros e mantenha sua senha em sigilo. Você responde pelo uso da sua conta.</p>
  <h2>3. Agendamentos e pagamentos</h2>
  <ul>
    <li>Preços, duração e horários disponíveis são os exibidos no aplicativo no momento da contratação.</li>
    <li>O pagamento é processado pelo Asaas, em página externa. Uma cobrança não paga no prazo informado expira e a reserva pode ser cancelada.</li>
    <li>Não há reembolso automático. Pedidos de cancelamento com reembolso são analisados pelo contato abaixo, respeitado o Código de Defesa do Consumidor.</li>
  </ul>
  <h2>4. Uso adequado</h2>
  <p>É proibido tentar acessar dados de outras pessoas, fraudar pagamentos, enviar conteúdo ofensivo ou ilegal ou prejudicar o funcionamento do sistema. Contas que descumprirem estes termos podem ser suspensas.</p>
  <h2>5. Privacidade e exclusão da conta</h2>
  <p>O tratamento de dados segue a <a href="/privacidade">Política de Privacidade</a>. A conta pode ser excluída a qualquer momento no aplicativo.</p>
  <h2>6. Alterações e foro</h2>
  <p>Estes termos podem ser atualizados; a data no topo indica a versão vigente. Aplica-se a lei brasileira, e fica eleito o foro do domicílio do consumidor.</p>
  <h2>7. Contato</h2>
  <p><a href={`mailto:${e.EMPRESA_EMAIL_CONTATO}`}>{e.EMPRESA_EMAIL_CONTATO}</a> · {e.EMPRESA_ENDERECO}</p>
</PaginaPublica>
