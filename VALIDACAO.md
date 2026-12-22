# Atualização 3.3.0 (candidata)

- 71 testes Node aprovados; TypeScript e Vite concluíram o build. 
- Oito cenários de aceite em Chromium local com serviços simulados: vazio sem tarifa, pedido antigo com distância e tarifa cadastrais, GPS antigo, GPS atrasado (segunda consulta), aceite normal, falha na transição para on_the_way, falha na leitura posterior ao aceite e resposta de aceite perdida. Todos aprovados.
- Em 360 e 412 px: layout com embarque antes do destino, referência do ícone atual, ativação de alertas com autorização única, registro, teste e desativação com respostas simuladas.
- A revalidação do raio, retorno de zero linhas, valor cadastrado e preço não calculável foram cobertos por testes da API/regras. As RPCs e os serviços externos nos testes são simulados. 
- O ícone antigo foi preservado para as instalações existentes; caminhos versionados foram adicionados. O volume do áudio do painel ativo foi ajustado com compressão e ganho moderado. O volume de push em segundo plano depende do Android. 
- Não executado: SQL em produção, entrega real de push, alto-falante físico, bloqueio de tela, aceite real em Supabase e deploy. Os painéis exigiram login. Validar políticas, logs e uma corrida real de teste antes de publicação definitiva.
- Não é necessário novo SQL se o banco já estiver na versão 011. Não foram criadas políticas mais permissivas nem desligadas validações de Pix, fila, GPS, prazo ou raio.
- Os testes adicionais de interface estão em tests/browser (requerem Chromium e Python Playwright; ambiente de simulação com VITE_SUPABASE_URL=https://mock.supabase.co e uma chave publicável fictícia na compilação, nunca em produção).

# Atualização 3.2.2

Build concluído e 68 testes locais aprovados. Os novos testes usam coordenadas simuladas, inclusive no caso com o texto Rua Olga. Verificam aproximação curta, pedido sem tarifa fixa, falhas distintas e recuperação por trechos. O destino real do vídeo e a resposta do provedor em produção são desconhecidos.

# Atualização 3.2.1

Build aprovado e 65 testes passando. Em Chromium com serviços e permissões simulados, nas larguras 360 e 412 px, o primeiro ON acionou a solicitação de permissão e o cadastro. Após recarregar, a autorização não foi pedida novamente. A desativação foi mantida. Sem ensaio de alto-falante, bloqueio físico ou entrega real de Web Push.

# Validação local 3.2

65 testes automatizados em três rodadas. Incluem a validade dos lembretes e o encerramento ao aceitar, recusar, cancelar, iniciar deslocamento ou expirar. O teste do service worker usa uma implementação simulada da exibição de notificações.

Interface em Chromium a 360 e 412 px, com permissões, assinatura e respostas do servidor simuladas. Verificados ativação, restauração após recarga, botão de teste e persistência da desativação. O áudio MP3 foi decodificado e medido localmente.

Pendências de campo incluem o Android bloqueado, permissões, entrega Web Push, Netlify, Supabase e reprodução pelo alto-falante. Consulte README.md.

## Histórico da versão anterior

# Validação local da versão 3.1

- 56 testes automatizados em tests. Execute `npm test`. Cobrem API com respostas simuladas, tarifas, horários, busca, GPS, fila, raio, acompanhamento, navegação, dados do Pix, alertas e ícones.
- Chromium em 360, 412 e 1280 px com APIs e localização simuladas. Verificados agendamento de Guarulhos, preço, QR Pix, aviso de pagamento, ON/OFF após recarga, busca de Aldeia da Serra, marcadores, rota, aceite, chegada e troca do destino nos links de Waze e Google Maps.
- PostgreSQL local via PGlite com tabelas mínimas representativas. Duas execuções do 011 depois do 010. Conferidos OFF, oferta sem GPS, bloqueio de aceite sem validação, avanço com GPS, bloqueio do início sem Pix confirmado e conclusão após confirmação.
- Testes locais não comprovam o cadastro atual de tarifas, as permissões e funções pré-existentes do Supabase de produção, a cobertura do provedor de mapas, a entrega de push, a abertura dos aplicativos no Android ou recebimento bancário. Faça o roteiro de dois aparelhos no README antes de liberar para clientes.
