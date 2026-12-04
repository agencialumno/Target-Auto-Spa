# Publicação nas lojas (Apple App Store e Google Play)

Rascunhos para preencher os formulários. Revise com quem responde juridicamente pela empresa.

## 1. Antes de enviar

1. Preencher `src/lib/empresa.ts` (todos os `[PREENCHER]`). Conferir: `CI_RELEASE=true npx vitest run src/lib/empresa.test.ts` (no PowerShell: `$env:CI_RELEASE='true'; npx vitest run src/lib/empresa.test.ts`). Os workflows ainda não definem `CI_RELEASE`: ligar depois de preencher.
2. Publicar o projeto web na Vercel com o domínio `admin.targetautospa.com.br` e abrir `/privacidade`, `/termos` e `/suporte` sem login. O domínio é uma constante só: `URL_SITE_PUBLICO`.
3. API (Vercel): confirmar o deploy de `/api/conta/excluir`. Variáveis:
   - `FIREBASE_STORAGE_BUCKET` (opcional; padrão `target-auto-spa-33842.firebasestorage.app`);
   - `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY_BASE64` (chave "Sign in with Apple" `.p8` em base64) e, opcional, `APPLE_CLIENT_ID` (padrão: o bundle id). Sem elas a exclusão funciona, mas **não revoga** o token da Apple (exigência da Apple);
   - `ASAAS_SANDBOX_API_KEY`: obrigatória para a conta demo se a API estiver em produção no Asaas.
4. Publicar `firestore.rules` (bloqueia agendamento direto de conta em exclusão).

## 2. Exclusão de conta (como funciona)

No app: Perfil → Conta → **Excluir minha conta** (também na tela de escolha do condomínio). Duas etapas: aviso, depois digitar `EXCLUIR` e confirmar a identidade (senha, Google ou Apple). A API exige login feito nos últimos 10 minutos e usa só o uid do token.

| Dado | O que acontece |
|---|---|
| Agendamentos futuros em aberto | cancelados; todas as vagas liberadas |
| Cobranças pendentes | Checkout cancelado no Asaas; **sem reembolso automático** (inclusive de agendamento já pago) |
| Fotos do checklist | apagadas do Storage |
| Chat | **apagado por inteiro** (decisão: a conversa é do cliente com o gerente e o texto livre pode ter dado pessoal; nada ali é obrigação fiscal) |
| Agendamentos (todos) | mantidos com valores, datas e status; nome vira "Usuário excluído"; placa, modelo, observações, comentário da avaliação, fotos e link de pagamento saem |
| `clientesAsaas`, `users/{uid}`, login | apagados (login por último) |
| Registro | `atividades`: `conta_excluida`, só o uid |

Se algo falhar no meio, o login continua e basta repetir. Nesse intervalo a conta não consegue agendar. Contas gerente, admin e funcionário são recusadas.

Não é apagado: o cadastro que o **Asaas** mantém (tratar com o Asaas se pedirem) e e-mails que a empresa tenha recebido.

## 3. Conta demo para a revisão

1. `gcloud auth application-default login`
2. Em `api-vercel/` (PowerShell): `$env:DEMO_EMAIL='demo@SEUDOMINIO'; $env:DEMO_SENHA='<senha forte>'; node scripts/criar-demo-revisao.js` (simula) e depois com `--aplicar`.
3. Cria o condomínio "Condomínio Demo" (capacidade 5) e o cliente marcado com `demo: true`. Serviço de demonstração só se o catálogo não tiver nenhum ativo (o catálogo é de todos).
4. A conta demo paga **sempre no sandbox** do Asaas e não agenda insulfilm (agenda compartilhada). Confirmação do pagamento: ao voltar ao app, ele consulta o servidor.
5. Cartão de teste do sandbox (documentação pública do Asaas, "Testando pagamento com cartão de crédito"): `4444 4444 4444 4444`, validade futura e CVV de 3 dígitos. Faça um pagamento você antes de enviar.
6. Se o revisor excluir a conta, os agendamentos dela são apagados (não anonimizados). Rode o passo 2 de novo para recriar.
7. Enquanto existirem, pagamentos da demo **aparecem no faturamento** do painel. Limpar: `node scripts/criar-demo-revisao.js --limpar --aplicar`.

## 4. Apple: App Privacy (rascunho)

**Rastreamento: Não.** No código não há SDK de anúncios nem de analytics.

| Dado (categoria Apple) | Ligado à identidade | Finalidade |
|---|---|---|
| Nome, e-mail (Contact Info) | Sim | funcionamento do app |
| Telefone, endereço, CPF (se pedidos pelo Asaas na página externa) | Sim | pagamento. Confirmar no checkout se precisa declarar |
| Fotos (User Content) | Sim | funcionamento (checklist) |
| Mensagens do chat (User Content) | Sim | funcionamento / suporte |
| Placa, modelo, observações, avaliações (Other User Content) | Sim | funcionamento |
| Histórico de compras (Purchases) | Sim | funcionamento |
| ID do usuário (Identifiers) | Sim | funcionamento |
| Informações de pagamento (cartão) | não coletado pelo app (digitado no Asaas) | |
| Localização, contatos, ID de publicidade, diagnóstico | não coletado | |

## 5. Google Play: Data Safety (rascunho)

- Coleta dados: sim. Compartilha com terceiros: o Asaas recebe os itens da compra; Firebase/Google e Vercel atuam como prestadores de serviço.
- Tipos: nome, e-mail, ID do usuário; histórico de compras; fotos; mensagens no app; outro conteúdo (placa, observações, avaliações). Todos para funcionamento do app e gestão da conta, obrigatórios para usar o serviço.
- Criptografia em trânsito: **sim** (HTTPS; `usesCleartextTraffic=false` na release).
- Exclusão: **sim**, no app e por pedido em `https://admin.targetautospa.com.br/privacidade#excluir` (usar como "URL de exclusão de conta").

## 6. Textos da loja

**Notas para a revisão** (preencher e-mail; informar a senha só no campo próprio da loja):
> O app é para clientes de condomínios atendidos. Entre com e-mail e senha: demo@SEUDOMINIO (senha no campo de login). A conta já está no "Condomínio Demo". Para testar: Agendar → escolher serviço, data e horário → pagar no navegador com o cartão de teste 4444 4444 4444 4444 (ambiente de testes, sem cobrança) → voltar ao app. Exclusão de conta: aba Perfil → Conta → "Excluir minha conta". O pagamento é de serviço presencial no veículo, por isso não usa compra dentro do app.

**Descrição curta** (até 80): Agende lavagem e cuidados com seu carro no seu condomínio.

**Subtítulo Apple** (até 30): Seu carro cuidado no condomínio

**Descrição longa:**
> O Target Auto Spa leva o cuidado automotivo até o seu condomínio. Escolha o serviço, o dia e o horário, pague com PIX ou cartão e acompanhe o atendimento pelo celular.
> • Agendamento com horários disponíveis em tempo real
> • Fotos do veículo antes e depois do serviço
> • Conversa direta com o gerente
> • Histórico de serviços e níveis de cliente
> Disponível para moradores de condomínios atendidos.

**Palavras-chave** (Apple, até 100): lavagem,carro,estética automotiva,condomínio,agendamento,polimento,insulfilm,auto spa

**Categoria:** Apple: Estilo de vida (secundária: Utilidades). Google: Automóveis e veículos.

**Classificação etária:** Apple 4+; Google "Livre", respondendo o questionário com a verdade (há chat só com a equipe, sem conteúdo público).

## 7. Checklist fora do código

- [ ] Conta de desenvolvedor Google Play (taxa única; verificação de identidade/empresa; conta de organização pede D-U-N-S). Conta pessoal nova exige teste fechado antes da produção.
- [ ] Programa Apple Developer ativo; contratos aceitos.
- [ ] Capturas de tela: iPhone 6,9" (e 6,5" se pedido); iPad se o app for oferecido para iPad. Google: ao menos 2 de celular, ícone 512x512 e imagem de destaque 1024x500.
- [ ] Ícone 1024x1024 sem transparência (Apple).
- [ ] URLs de privacidade e suporte no ar.
- [ ] Questionários: classificação etária, público-alvo, anúncios (não), criptografia (isenta), Data Safety, App Privacy.
- [ ] Manifesto de privacidade do iOS (`PrivacyInfo.xcprivacy`): **não há no repositório**; verificar o aviso do App Store Connect no próximo envio.
- [ ] Login com Google no Android (SHA-1; ver abaixo).
- [ ] Asaas em produção e testado com valor real.
- [ ] Teste da exclusão de conta num aparelho (senha, Google e Apple).

## 8. Login social e permissões (estado do código em 04/12/2026)

- O app oferece **Google e Apple** (e e-mail/senha). No iOS os dois são nativos, o que atende à diretriz 4.8. No Android o botão da Apple também aparece e só responde com a mensagem de que é do iPhone: recomenda-se escondê-lo antes da loja.
- **Google no Android**, no console:
  1. Play Console → Configuração → Integridade do app → Assinatura: copiar o SHA-1 da **chave de assinatura do app** e o da **chave de upload**.
  2. Google Cloud (projeto 922031193937) → APIs e serviços → Credenciais → criar **ID do cliente OAuth → Android**, pacote `br.com.lumno.targetautospa`, um para cada SHA-1.
  3. Firebase → Configurações do projeto → app Android → adicionar as duas impressões digitais (criar o app Android se não existir).
  4. Tela de consentimento OAuth: em produção, com a URL da política de privacidade.
  5. Não trocar `GOOGLE_WEB_CLIENT_ID` (o código usa o ID "Aplicativo da Web").
  6. Instalar pela faixa de teste interno e testar o login.
- **Permissões:**

| Plataforma | Declarado | Texto de justificativa |
|---|---|---|
| iOS | Câmera | sim (`NSCameraUsageDescription`) |
| iOS | Fotos | sim (`NSPhotoLibraryUsageDescription`) |
| iOS | Notificações, localização | não usa (avisos são internos do app) |
| Android | `INTERNET` | não exige texto |
| Android | Câmera, fotos, notificações | não declaradas; a foto usa o seletor do sistema |

  O manifesto final do Android (com o que os plugins acrescentam) não foi inspecionado: conferir no Play Console após o upload. A foto no Android precisa ser testada em aparelho.
