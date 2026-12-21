# Castrioto Transportes 3.0

Projeto para atualizar a instalação 2.2 de um motorista, com SQL 009 já aplicado.

## Instalação

1. Faça backup e aguarde uma janela sem corridas ativas. No Supabase do projeto, abra SQL Editor, cole o conteúdo de sql/010_pix.sql uma vez e execute. Confira o resultado 010 OK antes do push. Não execute 008 ou 009 outra vez. Não aceite novos pedidos durante a transição entre versões.
2. Extraia o ZIP fora do repositório. Em GitHub Desktop, use Show in Explorer. Copie todo o conteúdo para a raiz, incluindo netlify, src/vendor, public, sql e tests. Mescle as pastas. Preserve .git, as configurações locais e as variáveis do Netlify. Não publique .env, node_modules ou dist.
3. No terminal da pasta do projeto execute npm ci, npm test e npm run build, um de cada vez. Use Node 22.12 ou superior. Em Changes confira os arquivos da versão 3.0. Faça um commit e Push origin. Aguarde Published no Netlify. Não é necessário gerar novas chaves. A função agenda continua executando a cada minuto e pode consumir créditos.
4. Atualize o site, feche e reabra o aplicativo nos dois aparelhos. No telefone de Mateus use a área Motorista. Mantenha o Waze instalado. Verifique se a versão do navegador permite links externos e notificações.

## Experiência do cliente

Digite o destino, escolha uma sugestão e marque o embarque por GPS ou texto. O tipo Agora exige pontos válidos e motorista disponível. Para agendar, escolha um horário futuro de Brasília e confira os dados. Serviços por período e viagens por km ficam em Mais opções. O CEP 06606-230 pode sugerir um ponto aproximado na Rua Catarina. Confira a marcação e informe o número. A tarifa estimada depende das informações cadastradas. Para lugares sem preço o motorista informa o valor.

O cliente acompanha o pedido pelo link privado. Quem possuir o link poderá acessar a viagem. Não divulgue. A página consulta o status a cada 5 segundos enquanto está visível. Antes do embarque mostra o motorista indo ao ponto A. Depois do início, mostra o deslocamento para B. Sem leitura recente, o carro desaparece em até 45 segundos da última posição recebida. A rota é estimada e não copia o trajeto escolhido pelo Waze. A posição de uma viagem anterior não é exibida ao próximo passageiro da fila.

## Pix e confirmação

Para novas solicitações Pix, Mateus primeiro aceita e informa o valor. O cliente pode então copiar o Pix ou exibir o QR Code. A chave é teteucastrioto@gmail.com. O QR usa MATEUS CASTRIOTO e BARUERI como nome e cidade de referência. Antes de oferecer o serviço, valide no banco o titular, a chave, o município e o valor exibido sem concluir a transferência. Ajustes ficam em src/trip.mjs. Não há consulta automática ao banco.

Já paguei comunica o motorista. Esse aviso não prova a liquidação. Mateus deve conferir o extrato e só então usar Conferir recebimento. O SQL 010 bloqueia o início da viagem Pix até essa confirmação. Na conclusão, a viagem vai para o financeiro como paga. Reservas anteriores ao SQL conservam a regra antiga. Dinheiro e cartões continuam no fluxo anterior. Em caso de cancelamento com Pix recebido, o motorista deve conferir o extrato e tratar a devolução manualmente. Não há estorno automático.

## Teste parado em dois aparelhos

- No Android do motorista, permita Localização e Notificações no site e no sistema. Abra Corrida, toque em Ativar alertas e depois Testar em 10 s. Bloqueie a tela imediatamente. Reabra e teste som e vibração. O serviço aceitar o envio não garante entrega. Verifique modo silencioso, Não perturbe, permissões do Chrome e economia de bateria. Não use o mesmo navegador para testar as assinaturas do motorista e do passageiro.
- Faça um pedido imediato de teste combinado com o motorista. Confira o cartão com preço, tempo, embarque e destino. Se o preço estiver em branco, preencha antes de aceitar. O prazo de 60 segundos começa no servidor. Enquanto o painel está visível, a cada 4 segundos há uma tentativa de som e vibração até a resposta ou o fim do prazo. Para cancelar ou recusar, informe o motivo.
- Após o aceite imediato sem fila, o painel tenta iniciar o deslocamento e abrir o Waze para o embarque. Se a abertura automática for bloqueada, toque em Waze. Volte à Castrioto para registrar Cheguei e confirmar o Pix no extrato. Ao iniciar a viagem, o Waze recebe o destino. Pedidos na fila aguardam a conclusão da viagem anterior. Nas reservas, use Ir ao embarque na hora certa.
- O mapa interno tenta obter instruções e, se elas falharem, busca o traçado simples. A voz e os alertas são independentes. Confira Som, voz e fila. Três leituras de desvio com boa precisão acionam o recálculo após o intervalo mínimo de 15 segundos. O Waze realiza sua própria navegação. Não opere o aparelho ao dirigir.
- Um PWA pode ter o GPS suspenso com a tela bloqueada ou ao abrir o Waze. O sistema exige GPS recente para pedidos imediatos. Após 90 segundos sem atualização, o motorista poderá aparecer apenas para agendamentos. Para testar alertas com a tela bloqueada independentemente do GPS use Testar em 10 s. A notificação não mantém o GPS ativo.
- Teste também o agendamento com o motorista indisponível, a fila, a recusa, o cancelamento e o registro de pagamentos. Confira os logs de api e agenda sem divulgar dados pessoais ou chaves.

## Manutenção

As variáveis existentes são VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY, ORS_API_KEY, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY e VAPID_SUBJECT. Mantenha os segredos apenas nas funções. Nunca publique chaves privadas. A agenda depende das chaves VAPID e de assinaturas válidas. Não há WhatsApp automático. Endereços e coordenadas são tratados por Supabase, HeiGIT e o serviço de mapas. Ao abrir o Waze, o destino da etapa é enviado a ele. Reveja permissões, retenção de dados e limites de uso antes de operar.

Referências técnicas
- https://developers.google.com/waze/deeplinks
- https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf
- QRCode for JavaScript incluído localmente. Consulte src/vendor/QR-LICENSE.txt.
