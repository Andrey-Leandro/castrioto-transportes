# Castrioto Transportes 3.1

Atualização de uma instalação 3.0 com o SQL 010 aplicado. A versão 3.1 mantém a identidade visual e usa as tarifas ativas da sua instalação. Não substitui preços nem cria cobranças.

## Como publicar

1. Faça backup e escolha um horário sem viagens ativas. No SQL Editor do Supabase do Castrioto, execute apenas `sql/011_disponibilidade.sql`. Aguarde o resultado `011 OK`. Se ocorrer erro, interrompa a publicação e confira o projeto e as migrações anteriores. Não repita os scripts 008 a 010.
2. Extraia o ZIP em uma pasta separada. Copie todo o conteúdo para a raiz do repositório atual, incluindo netlify, public, src, sql, tests e os arquivos de configuração. Preserve .git e as variáveis locais. Não inclua .env, node_modules ou dist no commit.
3. Com Node 22.12 ou superior, execute `npm ci`, `npm test` e `npm run build`. Faça commit e push na branch conectada ao Netlify. O netlify.toml já configura o build e as funções. Não arraste somente dist para publicação. A função agenda continua executando a cada minuto.
4. Aguarde Published. Atualize os dois navegadores. Se o Android mantiver o ícone antigo, remova o atalho e instale novamente pelo navegador. Confira as permissões e reative os alertas se necessário.
5. No painel, abra Mais → Tarifas e confira com Mateus os preços ativos, incluindo aeroportos, Lapa, quilômetro, meia diária, diária e deslocamento. Se faltar uma tarifa, cadastre o destino e a zona no painel. Atualize a página do passageiro e confira Serviços. Os preços usados nos testes são exemplos.

## Como usar

- Em Serviços, toque no destino, na viagem por km ou no período. O pedido abre no agendamento. Para corrida comum, Agora também aparece quando o motorista está disponível. Confira os endereços, o horário de Brasília e a estimativa. O servidor calcula de novo antes de gravar.
- As tarifas fixas exigem saída de Alphaville identificada no texto do embarque. Se o GPS omitir o bairro, confira e complete o endereço. Para outras origens, Mateus confirma o valor. Diárias têm adicional de deslocamento fora de Alphaville. A viagem por km considera ida e volta mais pedágios.
- Com permissão previamente concedida e boa precisão, o GPS preenche o embarque. Também é possível tocar em GPS. Digite pelo menos três caracteres e escolha uma sugestão. Enter seleciona a opção destacada ou a primeira. O mapa é opcional. Agora precisa dos dois pontos confirmados. Reservas podem usar texto e nesse caso o navegador externo pesquisa o endereço. A praça de Aldeia da Serra é uma referência aproximada, confirme o ponto desejado.
- O botão ON/OFF aceita toque ou deslize. O estado é lido do Supabase. Fechar o painel não envia OFF. Com ON e sem GPS recente, um pedido imediato pode entrar em espera por até 60 segundos. O motorista precisa abrir o painel, atualizar o GPS e estar no raio para aceitar. O modo de fila continua exigindo GPS recente. Agendamentos permanecem disponíveis com OFF.
- O link de acompanhamento é privado. A página visível verifica a viagem a cada 5 segundos. Uma posição com 45 segundos ou mais não aparece como atual. O mapa interno não reproduz a rota escolhida pelo aplicativo externo.

## Pix e confirmação

Para novas solicitações Pix, Mateus primeiro aceita e informa o valor. O cliente pode então copiar o Pix ou exibir o QR Code. A chave é teteucastrioto@gmail.com. O QR usa MATEUS CASTRIOTO e BARUERI como nome e cidade de referência. Antes de oferecer o serviço, valide no banco o titular, a chave, o município e o valor exibido sem concluir a transferência. Ajustes ficam em src/trip.mjs. Não há consulta automática ao banco.

Já paguei comunica o motorista. Esse aviso não prova a liquidação. Mateus deve conferir o extrato e só então usar Conferir recebimento. O SQL 010 bloqueia o início da viagem Pix até essa confirmação. Na conclusão, a viagem vai para o financeiro como paga. Reservas anteriores ao SQL conservam a regra antiga. Dinheiro e cartões continuam no fluxo anterior. Em caso de cancelamento com Pix recebido, o motorista deve conferir o extrato e tratar a devolução manualmente. Não há estorno automático.

## Teste parado em dois aparelhos

- No Android do motorista, permita Localização e Notificações no site e no sistema. Abra Corrida, toque em Ativar alertas e depois Testar em 10 s. Bloqueie a tela imediatamente. Reabra e teste som e vibração. O serviço aceitar o envio não garante entrega. Verifique modo silencioso, Não perturbe, permissões do Chrome e economia de bateria. Não use o mesmo navegador para testar as assinaturas do motorista e do passageiro.
- Faça um pedido imediato de teste combinado com o motorista. Confira o cartão com preço, tempo, embarque e destino. Se o preço estiver em branco, preencha antes de aceitar. O prazo de 60 segundos começa no servidor. Enquanto o painel está visível, a cada 4 segundos há uma tentativa de som e vibração até a resposta ou o fim do prazo. Para cancelar ou recusar, informe o motivo.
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
