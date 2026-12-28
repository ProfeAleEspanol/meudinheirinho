# Status

## Fase 0 — base visual
- [x] Expo Router/React Native/TypeScript, tela de apresentação, área demonstrativa de criança e responsável.
- [x] Navegação, interações em memória, dados fictícios.
- [x] Verificação TypeScript, 2 testes unitários, lint e exportação web sem falhas.
- [x] Smoke test Chromium: navegação, marcação de atividade e abas carteira/cofrinho.
- [ ] Autenticação e banco.
- [ ] Permissões e isolamento de famílias comprovados com testes.
- [ ] Aprovações, valores reais, carteira persistente e notificações.
- [ ] Testes em dispositivos iOS/Android e configuração de distribuição.

A fase 0 era demonstrativa, sem dados reais. Consulte fase 1 para o estado atual. Este repositório público não deve conter informação pessoal.

## Fase 1 — autenticação (em desenvolvimento)
- [x] Cliente Supabase com chave publicável, login e saída, sessão em memória, consulta de vínculo e perfis via RLS.
- [x] Migration famílias, memberships, children e políticas com grants mínimos.
- [x] Testes locais com Postgres WASM e Auth simulado: isolamento de duas famílias, criança, responsável, conta não vinculada, revogação e bloqueio de escrita. 3 testes (incluindo dinheiro e progresso); TypeScript, lint, export web.
- [x] Criar projeto de desenvolvimento dedicado com custo adicional cotado em zero.
- [x] Aplicar migration inicial e verificar RLS/grants no projeto dedicado.
- [ ] Configurar Auth hospedado: endpoint de configurações confirmou cadastro público ainda habilitado; desabilitar no painel, verificar login anônimo, exigência de senha e expiração. Sem vínculo, RLS continua negando acesso.
- [x] Preparar fluxo de provisionamento da conta adulta e gerenciamento infantil (cadastro e bloqueio) com RPCs restritas e Edge Function.
- [x] Testes locais: 5 testes passaram, incluindo transações, autorização do responsável, bloqueio de cliente e operações entre famílias.
- [x] Implantação autorizada da migration de gerenciamento e Edge Function no ambiente dedicado. Verificação remota de privilégios: somente service_role executa as três RPCs; nenhuma advertência/issue reportada pelos checks de segurança, performance e saúde no momento da consulta.
- [x] Deno check do ponto de entrada, TypeScript, lint e export web concluídos.
- [x] Teste HTTP hospedado: 401 sem login, com chave publicável sem usuário e com JWT inválido.
- [ ] Validar JWTs reais com contas fictícias e configurar acesso inicial adulto; recuperação e reativação administrativas.
- [ ] Sessão segura persistente e testes iOS/Android.
A base inicial e o gerenciamento de acessos foram implantados no projeto dedicado. Não utilizar dados reais até os testes reais.
- [x] Smoke web: sem configuração continua em demonstração; com configuração sintética abre login, valida campos e bloqueia as rotas de demonstração. Sem autenticação real testada.
