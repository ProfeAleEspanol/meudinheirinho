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
- [x] Configuração hospedada verificada: cadastro público e login anônimo desativados, login por e-mail ativo.
- [ ] Confirmar exigências globais de senha e expiração de JWT; as senhas de criação de perfil infantil já são validadas no servidor.
- [x] Preparar fluxo de provisionamento da conta adulta e gerenciamento infantil (cadastro e bloqueio) com RPCs restritas e Edge Function.
- [x] Testes locais: 5 testes passaram, incluindo transações, autorização do responsável, bloqueio de cliente e operações entre famílias.
- [x] Implantação autorizada da migration de gerenciamento e Edge Function no ambiente dedicado. Verificação remota de privilégios: somente service_role executa as três RPCs; nenhuma advertência/issue reportada pelos checks de segurança, performance e saúde no momento da consulta.
- [x] Deno check do ponto de entrada, TypeScript, lint e export web concluídos.
- [x] Teste HTTP hospedado: 401 sem login, com chave publicável sem usuário e com JWT inválido.
- [x] Testes reais no projeto dedicado: dois responsáveis e dois perfis infantis fictícios; login, conta sem vínculo (zero dados/403), criação pelo responsável, isolamento entre famílias, bloqueio de escrita/RPC por criança, bloqueio cruzado negado e revogação com token já emitido.
- [x] Todos os vínculos fictícios foram desativados após os testes; nenhuma informação pessoal usada.
- [ ] Remover usuários fictícios no painel Auth e registros de teste remanescentes; configurar acesso inicial adulto. Recuperação e reativação administrativas.
- [ ] Sessão segura persistente e testes iOS/Android.
A base inicial e o gerenciamento de acessos foram implantados no projeto dedicado. Os testes reais da API passaram. Acesso adulto inicial, configuração global adicional de Auth e testes de interface/dispositivos permanecem pendentes.
- [x] Smoke web: sem configuração continua em demonstração; com configuração sintética abre login, valida campos e bloqueia as rotas de demonstração. A autenticação real da API foi testada separadamente conforme acima; falta smoke test da interface autenticada.
