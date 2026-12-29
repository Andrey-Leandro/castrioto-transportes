# Castrioto Transportes 3.4.0

Atualização solicitada pelo proprietário: tabela de tarifas apenas no painel autenticado, CPF obrigatório no pedido e consulta privada, acesso de motorista separado, número de embarque e destino, marca maior e ícone aprovado com novos caminhos. O valor final é apresentado ao passageiro apenas pelo link privado após o aceite para preservar a confirmação e o Pix.

## Publicação

1. Execute o SQL 012 no projeto Supabase correto. Não repita SQLs anteriores que já foram aplicados. Não apaga pedidos existentes; CPF de pedidos antigos pode ficar vazio.
2. Publique o repositório completo (não apenas dist), mantendo as variáveis de ambiente. Node 22.12 ou superior.
3. Rode npm ci, npm test, npm run build.
4. A área do motorista continua em /#motorista, sem link público. Login e RLS exigem conta do motorista cadastrada. O painel Tarifas permite consultar e editar os valores.
5. O número digitado é registrado junto ao endereço. Se a geocodificação só encontrar a rua, o ponto fica aproximado; ajuste-o no mapa.
6. Feche e reabra o PWA. O Android pode manter o ícone antigo até a atualização ou reinstalação pelo navegador. Não limpe dados do app do motorista sem considerar as notificações cadastradas.
7. Restrinja o CPF ao administrador autorizado; informe sua finalidade e defina retenção adequada, evitando compartilhamento de dados pessoais.

## Alertas de Mateus

1. Reabra o app em HTTPS no celular do motorista. Entre em /#motorista → Corrida. Se já aparecer “Alertas ativos”, o registro foi reconhecido. Ao ligar ON, toque em Permitir quando o celular pedir. Se já estiver online e ainda faltar a permissão, toque em Ativar alertas. O toque vem integrado ao painel. O cadastro é por aparelho, navegador e domínio. Limpar os dados ou revogar a permissão pode exigir nova ativação.
2. Em Som e notificações, toque em “Testar em 10 s” e bloqueie a tela. Espere 20 segundos, reabra e confira “Último teste recebido pelo app”. Compare o horário com o do teste. O horário registra que o navegador aceitou exibir o aviso. Ele não comprova que o som tocou.
3. Se o horário mudou sem som, confira no Android a categoria da notificação do Castrioto ou Chrome. Escolha Alertar, permita notificações na tela bloqueada e confira o volume de notificações e o modo Não perturbe. Na tela bloqueada vale o som do sistema. O PWA não altera o volume do sistema. Com o painel visível, o toque usa o volume de mídia e pode exigir um toque na tela após reabrir. Use “Testar som e vibração”.
4. Se não mudou, confira se o Chrome ou o app está autorizado a rodar em segundo plano, a conexão e as permissões do site. Confira no Netlify a função api e as três variáveis VAPID no ambiente de produção, com escopo das funções. O par de chaves deve corresponder e o assunto deve ser mailto: ou HTTPS. Não divulgue chaves. Confira a assinatura em push_links pelo painel do Supabase. Evite cadastrar o passageiro no mesmo navegador do motorista.
5. Combine uma solicitação imediata de teste em outro celular com o motorista ON. O primeiro alerta sai pela função api. A função reminder-background tenta mais três avisos em 15, 31 e 46 segundos após o agendamento da tarefa. Ela consulta a corrida antes de cada envio e para quando o pedido deixa de estar pendente ou o prazo termina. Pode haver atraso ou um aviso já em trânsito. Agendamentos não recebem essa sequência. Confira os logs das duas funções e o consumo do Netlify. A função adicional usa tempo de execução por solicitação imediata. Se o deploy estiver protegido ou o enfileiramento falhar, apenas o envio inicial será tentado.
6. Para desligar push neste aparelho, entre em Som e notificações → Desativar alertas deste aparelho. O botão OFF controla disponibilidade para novas corridas imediatas. O ajuste em Som, voz e fila controla o toque do painel em primeiro plano.

## Como usar

- Em Serviços, escolha uma modalidade. O pedido abre no agendamento. Para corrida comum, Agora também aparece quando o motorista está disponível. Confira os endereços, o horário de Brasília e o CPF. O servidor calcula de novo antes de gravar.
- As tarifas fixas exigem saída de Alphaville identificada no texto do embarque. Se o GPS omitir o bairro, confira e complete o endereço. Para outras origens e destinos sem tarifa fixa, o sistema multiplica a distância calculada pelo valor por km cadastrado. Mateus confirma o valor final. Diárias têm adicional de deslocamento fora de Alphaville. A viagem por km considera ida e volta mais pedágios.
- Com permissão previamente concedida e boa precisão, o GPS preenche o embarque. Também é possível tocar em GPS. Digite pelo menos três caracteres e escolha uma sugestão. Enter seleciona a opção destacada ou a primeira. O mapa é opcional. Agora precisa dos dois pontos confirmados. Reservas podem usar texto e nesse caso o navegador externo pesquisa o endereço. A praça de Aldeia da Serra é uma referência aproximada, confirme o ponto desejado.
- O botão ON/OFF aceita toque ou deslize. O estado é lido do Supabase. Fechar o painel não envia OFF. Com ON e sem GPS recente, um pedido imediato pode entrar em espera por até 60 segundos. O motorista precisa abrir o painel, atualizar o GPS e estar no raio para aceitar. O modo de fila continua exigindo GPS recente. Agendamentos permanecem disponíveis com OFF.
- O link de acompanhamento é privado. A página visível verifica a viagem a cada 5 segundos. Uma posição com 45 segundos ou mais não aparece como atual. O mapa interno não reproduz a rota escolhida pelo aplicativo externo.

## Pix e confirmação

Para novas solicitações Pix, Mateus primeiro aceita e informa o valor. O cliente pode então copiar o Pix ou exibir o QR Code. A chave é teteucastrioto@gmail.com. O QR usa MATEUS CASTRIOTO e BARUERI como nome e cidade de referência. Antes de oferecer o serviço, valide no banco o titular, a chave, o município e o valor exibido sem concluir a transferência. Ajustes ficam em src/trip.mjs. Não há consulta automática ao banco.

Já paguei comunica o motorista. Esse aviso não prova a liquidação. Mateus deve conferir o extrato e só então usar Conferir recebimento. O SQL 010 bloqueia o início da viagem Pix até essa confirmação. Na conclusão, a viagem vai para o financeiro como paga. Reservas anteriores ao SQL conservam a regra antiga. Dinheiro e cartões continuam no fluxo anterior. Em caso de cancelamento com Pix recebido, o motorista deve conferir o extrato e tratar a devolução manualmente. Não há estorno automático.

## Teste parado em dois aparelhos

- No Android do motorista, permita Localização e Notificações no site e no sistema. Abra Corrida, ligue ON e abra Som e notificações → Testar em 10 s. Bloqueie a tela imediatamente. Reabra e teste som e vibração. O serviço aceitar o envio não garante entrega. Verifique modo silencioso, Não perturbe, permissões do Chrome e economia de bateria. Não use o mesmo navegador para testar as assinaturas do motorista e do passageiro.
- Faça um pedido imediato de teste combinado com o motorista. Confira o cartão com preço, tempo, embarque e destino. Se um pedido antigo ou agendamento sem rota continuar com preço em branco, preencha o valor antes de aceitar. Uma oferta com quilometragem e tarifa válidas recebe sugestão automática. O prazo de 60 segundos começa no servidor. Enquanto o painel está visível, a cada 2,5 segundos há uma tentativa de som e vibração até a resposta ou o fim do prazo. Para cancelar ou recusar, informe o motivo.
- Após o aceite imediato sem fila, toque em Waze ou Google Maps. Confira o embarque e volte para registrar Cheguei. Depois de iniciar, confirme que ambos os links apontam para o destino. O último navegador escolhido fica em primeiro lugar neste aparelho. As reservas usam Ir ao embarque. A fila aguarda o término da corrida anterior.
- O mapa interno tenta obter instruções e, se elas falharem, busca o traçado simples. A voz e os alertas são independentes. Confira Som, voz e fila. Três leituras de desvio com boa precisão acionam o recálculo após o intervalo mínimo de 15 segundos. O Waze realiza sua própria navegação. Não opere o aparelho ao dirigir.
- Teste com a tela bloqueada e com o navegador de trânsito aberto. O sistema operacional pode suspender a localização ou atrasar alertas. Volte ao painel e confirme que a posição volta a aparecer no aparelho do passageiro. Teste depois de 90 segundos em segundo plano. Compare o modo ON com o modo OFF. Sem recepção de push, o motorista pode perder o prazo.
- Teste também o agendamento com o motorista indisponível, a fila, a recusa, o cancelamento e o registro de pagamentos. Confira os logs de api e agenda sem divulgar dados pessoais ou chaves.

## Manutenção

As variáveis existentes são VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY, ORS_API_KEY, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY e VAPID_SUBJECT. Mantenha os segredos apenas nas funções. Nunca publique chaves privadas. A agenda depende das chaves VAPID e de assinaturas válidas. Não há WhatsApp automático. Endereços e coordenadas são tratados por Supabase, HeiGIT e o serviço de mapas. O navegador externo escolhido recebe o endereço ou as coordenadas da etapa. Reveja permissões, retenção de dados e limites de uso antes de operar.

Referências técnicas
- https://developers.google.com/waze/deeplinks
- https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf
- QRCode for JavaScript incluído localmente. Consulte src/vendor/QR-LICENSE.txt.
