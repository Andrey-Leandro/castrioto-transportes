# Validação local da versão 3.1

- 56 testes automatizados em tests. Execute `npm test`. Cobrem API com respostas simuladas, tarifas, horários, busca, GPS, fila, raio, acompanhamento, navegação, dados do Pix, alertas e ícones.
- Chromium em 360, 412 e 1280 px com APIs e localização simuladas. Verificados agendamento de Guarulhos, preço, QR Pix, aviso de pagamento, ON/OFF após recarga, busca de Aldeia da Serra, marcadores, rota, aceite, chegada e troca do destino nos links de Waze e Google Maps.
- PostgreSQL local via PGlite com tabelas mínimas representativas. Duas execuções do 011 depois do 010. Conferidos OFF, oferta sem GPS, bloqueio de aceite sem validação, avanço com GPS, bloqueio do início sem Pix confirmado e conclusão após confirmação.
- Testes locais não comprovam o cadastro atual de tarifas, as permissões e funções pré-existentes do Supabase de produção, a cobertura do provedor de mapas, a entrega de push, a abertura dos aplicativos no Android ou recebimento bancário. Faça o roteiro de dois aparelhos no README antes de liberar para clientes.
