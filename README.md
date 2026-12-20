# Castrioto Transportes · 1.0
Candidata a testes com um motorista. Projeto React, Vite, TypeScript, CSS, Supabase, Leaflet, openrouteservice e Netlify Functions. O site usa a prancha aprovada para o símbolo e uma paisagem ilustrativa de São Paulo. A foto é opcional.

## Instalação no projeto já criado
1. No GitHub Desktop, selecione castrioto-transportes e Show in Explorer. Extraia o conteúdo deste ZIP ali. Na raiz, ao lado da pasta oculta .git, devem aparecer package.json, netlify.toml, src, public, sql e netlify. Preserve .git. Se houver um .gitignore do GitHub, mantenha também as regras fornecidas aqui. Confira se o repositório está privado.
2. No Supabase do projeto, faça uma cópia de segurança e rode apenas sql/008_operacao.sql no SQL Editor. A instalação exige os sete scripts anteriores e o motorista do 007. Este pacote é incremental. A resposta esperada é 008 OK. A migração inclui despesas, link privado, verificação de agenda e limites de pedidos. Não repita os scripts anteriores. Um banco vazio não serve.
3. No GitHub Desktop, confira que não há chave ou arquivo .env real nas mudanças. Faça Commit to main e Push origin.
4. Importe o repositório no Netlify. Base na raiz, comando npm run build, saída dist, functions em netlify/functions, Node 22. O netlify.toml já declara essas opções. Evite upload manual de dist, pois o backend faz parte do projeto.
5. Antes do primeiro deploy, adicione no painel de variáveis do Netlify os quatro nomes abaixo. Se editar depois, faça novo deploy. Não mande as chaves por mensagem ou print.

| Nome | Onde encontrar | Escopo |
|---|---|---|
| VITE_SUPABASE_URL | URL do projeto Supabase, https://SEU-ID.supabase.co | Build e Functions |
| VITE_SUPABASE_PUBLISHABLE_KEY | Supabase, API Keys, publishable ou anon antiga | Build |
| SUPABASE_SECRET_KEY | Supabase, API Keys, secret ou service_role antiga | Apenas Functions |
| ORS_API_KEY | Chave de API no painel do openrouteservice / HeiGIT | Apenas Functions |

Se não houver seletor de escopo, mantenha os nomes exatos. As duas últimas são privadas, nunca use prefixo VITE_ nelas. Não use a senha de banco. Restrinja o acesso a builds de branches não confiáveis. Verifique termos comerciais e cotas de mapas, geocodificação e rotas antes do uso comercial. Não há garantia de custo zero. O mapa usa os tiles públicos do OpenStreetMap sem download em massa. Verifique a política de uso antes de ampliar o tráfego.
6. No Supabase, Authentication → URL Configuration, informe a URL HTTPS definitiva em Site URL e permita o endereço raiz com barra final em Redirect URLs. Verifique envio de e-mail e recuperação. Se não houver cadastro de passageiros, desative novas inscrições. Teste a conta do Matheus e troque a senha temporária em Perfil.
7. Abra o site publicado. O acesso administrativo fica no rodapé ou em /#motorista. No celular, use a opção de instalar ou adicionar à tela de início. Sem conexão as operações ficam suspensas. No iPhone, use o menu Compartilhar do Safari.

## Operação
- O painel deve ficar aberto, com permissão de localização e tela ativa. Ao sair de serviço, toque em Ficar indisponível. Atualização de GPS a cada 30 s quando disponível. O banco exige localização com até 90 s e precisão de até 100 m. O navegador pode suspender o GPS. A tela pública atualiza disponibilidade periodicamente. O servidor confere novamente durante a solicitação.
- Para pedido imediato, marque A e B por busca, GPS ou toque. Use o endereço completo. No aceite a interface solicita nova verificação do deslocamento. O limite de busca inicial é 10 km, configurável. Após a conclusão o motorista volta a ficar offline. Solicitações imediatas expiram para aceite após 5 min. Um pedido expirado pode permanecer como pendente no banco, mas é exibido no histórico como expirado.
- Indisponível ou ocupado permite agendamento pendente. O motorista aceita ou recusa. Para uma reserva aceita, use Agenda → Sair para buscar. O limite escolhido foi duas horas de antecedência. A agenda considera a duração estimada e 30 min de margem. Sem rota usa 60 min, salvo diárias. Não prevê congestionamento ao vivo nem atrasos reais. Confira a agenda antes de confirmar.
- O link privado identifica o pedido sem exigir login do passageiro. O navegador guarda o último código. Copie o link e preserve-o. Acompanhamento por status, sem expor posição do motorista. O WhatsApp abre conversa, sem disparo automático. Pagamento presencial, sem cobrança online. Após finalizar, abra Histórico e registre o recebimento. O PDF mensal usa os recebimentos e as despesas lançadas, sem função fiscal.
- A foto usa recorte central, compressão WebP e bucket público. Use somente material próprio. Mudar o e-mail público não muda o login. O painel permite editar tarifas e desativar destinos pela caixa de seleção.
- As tarifas são consultadas no banco. O passageiro indica a origem e a tarifa de referência, sem validação automática de bairro. Matheus deve conferir os endereços antes de aceitar. A Lapa foi cadastrada por R$ 90 no SQL 003. Grande ABC e tarifas específicas foram mantidas separadas até definição do proprietário. Para viagem por km o trajeto A–B–A já inclui retorno. Pedágios e ajustes são manuais. Fora de Alphaville fica sob consulta, exceto diárias com acréscimo de deslocamento.
- Em caso de falha de mapas, agende com endereço digitado e orçamento manual. Se o backend estiver fora, use o WhatsApp. A tarifa não representa garantia de disponibilidade. Nunca manuseie o celular ao dirigir.

## Teste antes de divulgar
Use dois aparelhos e dados fictícios. Faça os testes parado.
- Sem login, verifique tarifas, Lapa, diária e meia diária. Confira se realmente aparecem os 42 destinos e não há opção bilíngue. Sem sessão, o banco não deve retornar corridas, despesas ou GPS privado.
- No painel teste senha, redefinição, foto, tarifas, forma de pagamento e autorização do GPS. Teste recusa de permissão. Confirme indisponibilidade com GPS vencido.
- Com Matheus offline, envie uma reserva e valide seu link em outro navegador. Tente confirmar duas reservas sobrepostas. Uma deve ser recusada pelo banco. Repita com viagem em andamento.
- Com Matheus online, marque um ponto próximo e outro fora do raio. Compare com rota real. Verifique o fluxo de aceite, saída, chegada, início, conclusão, recebimento, despesa e PDF. Confirme bloqueio de segunda viagem imediata. Verifique custo e uso dos serviços. Teste Android e iOS.
- Antes de abrir ao público, defina retenção e exclusão de dados, revise texto de privacidade, logs, acessos, backups e proteção adicional contra abuso. O limite por IP e telefone não comprova identidade. Considere verificação de telefone se houver trotes.

## Desenvolvimento opcional
Node 22.12+ com npm. Rode npm ci, npm test e npm run build. npm run dev serve só a interface. Para testar também Functions use Netlify Dev com variáveis em .env local ignorado pelo Git e um banco de teste. Sem as variáveis a página institucional abre com WhatsApp e pedidos desabilitados. Os testes automatizados usam dados simulados. Não substituem homologação no projeto real.
