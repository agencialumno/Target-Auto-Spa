<script lang="ts">
  import PaginaPublica from '../../PaginaPublica.svelte';
  import * as e from '$lib/empresa';
</script>

<PaginaPublica titulo="Política de Privacidade" descricao="Como o Target Auto Spa trata dados pessoais, conforme a LGPD, e como excluir a conta.">
  <p>Esta política explica como o aplicativo e o site Target Auto Spa tratam dados pessoais, conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018, LGPD).</p>

  <h2>1. Controlador</h2>
  <p>{e.EMPRESA_RAZAO_SOCIAL}, CNPJ {e.EMPRESA_CNPJ}, {e.EMPRESA_ENDERECO}. Contato: <a href={`mailto:${e.EMPRESA_EMAIL_CONTATO}`}>{e.EMPRESA_EMAIL_CONTATO}</a>.</p>

  <h2>2. Dados coletados</h2>
  <ul>
    <li><strong>Cadastro:</strong> nome, e-mail e senha (guardada pelo Firebase Authentication; não temos acesso a ela). No login com Google ou Apple, recebemos o nome e o e-mail que o provedor informar.</li>
    <li><strong>Condomínio</strong> ao qual a conta é vinculada.</li>
    <li><strong>Agendamentos:</strong> serviços, data, horário, modelo e placa do veículo, observações e avaliações.</li>
    <li><strong>Pagamentos:</strong> valor, situação e datas. Os dados de pagamento (cartão, PIX e os dados pedidos na página de pagamento, como CPF, telefone e endereço) são informados diretamente ao Asaas; o aplicativo não recebe nem guarda dados de cartão.</li>
    <li><strong>Fotos do veículo</strong> registradas no checklist do atendimento.</li>
    <li><strong>Mensagens</strong> trocadas no chat com o gerente.</li>
  </ul>
  <p>O aplicativo não pede localização nem acesso aos seus contatos.</p>

  <h2>3. Finalidades e bases legais</h2>
  <ul>
    <li>Criar a conta, agendar, executar e cobrar os serviços e conversar sobre o atendimento: execução de contrato (art. 7º, V).</li>
    <li>Guardar registros de serviços e pagamentos: cumprimento de obrigação legal ou regulatória (art. 7º, II).</li>
    <li>Fotos de antes e depois, segurança do sistema, registro de atividades e defesa de direitos: legítimo interesse e exercício regular de direitos (art. 7º, VI e IX).</li>
  </ul>

  <h2>4. Compartilhamento</h2>
  <ul>
    <li><strong>Google (Firebase e Google Cloud):</strong> autenticação, banco de dados e armazenamento de fotos.</li>
    <li><strong>Vercel:</strong> hospedagem do servidor e das páginas.</li>
    <li><strong>Asaas:</strong> processamento dos pagamentos.</li>
    <li><strong>Apple e Google:</strong> distribuição do aplicativo nas lojas e, se você escolher, login.</li>
    <li><strong>Equipe autorizada</strong> (administração, gerente do condomínio e funcionário responsável), no limite do necessário.</li>
  </ul>
  <p>Esses fornecedores podem tratar dados fora do Brasil. Não vendemos dados pessoais.</p>

  <h2>5. Cookies, armazenamento e rastreamento</h2>
  <p>O aplicativo não usa ferramentas de publicidade, de análise de uso (analytics) nem de rastreamento. Usa o armazenamento do próprio aparelho ou navegador para manter a sessão iniciada e guardar notificações internas.</p>

  <h2>6. Retenção</h2>
  <p>Os dados ficam enquanto a conta existir. Na exclusão, perfil, acesso e fotos são apagados, e o chat é apagado por inteiro (todas as mensagens, suas e do gerente). Registros de serviços e pagamentos são mantidos sem os dados que identificam você, pelo prazo exigido pela legislação fiscal e civil. O cadastro de cliente no Asaas, com os dados informados na página de pagamento, é mantido por obrigação fiscal, pelo prazo legal.</p>

  <h2>7. Seus direitos</h2>
  <p>Você pode pedir confirmação e acesso, correção, anonimização, bloqueio ou eliminação, portabilidade, informações sobre compartilhamento, revisão e revogação de consentimento, além de reclamar à Autoridade Nacional de Proteção de Dados (ANPD).</p>

  <h2 id="excluir">8. Como excluir a conta</h2>
  <ul>
    <li><strong>No aplicativo:</strong> Perfil → Conta → “Excluir minha conta”.</li>
    <li><strong>Por e-mail:</strong> escreva para <a href={`mailto:${e.EMPRESA_EMAIL_CONTATO}?subject=Excluir%20minha%20conta`}>{e.EMPRESA_EMAIL_CONTATO}</a> a partir do e-mail cadastrado.</li>
  </ul>
  <p>Agendamentos futuros não pagos são cancelados. Com serviço pago ainda por fazer, a conta só pode ser excluída depois de cancelá-lo no aplicativo ou falar com o gerente; não há reembolso automático. Ao excluir, o chat é apagado por inteiro e o cadastro de cliente no Asaas é mantido por obrigação fiscal. Contas da equipe são excluídas pela administração.</p>

  <h2>9. Segurança</h2>
  <p>A comunicação é criptografada (HTTPS) e o acesso aos dados é restrito por regras de permissão.</p>

  <h2>10. Encarregado (DPO)</h2>
  <p>{e.ENCARREGADO_NOME}: <a href={`mailto:${e.ENCARREGADO_EMAIL}`}>{e.ENCARREGADO_EMAIL}</a>.</p>
</PaginaPublica>
