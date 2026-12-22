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
