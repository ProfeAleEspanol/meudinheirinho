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

Não utilizar para dados reais nesta fase. Este é um repositório público e não deve conter informação pessoal. Configuração de servidor, permissões, migrações, credenciais e implantação não foram executadas.

## Fase 1 — autenticação (em desenvolvimento)
- [x] Cliente Supabase com chave publicável, login e saída, sessão em memória, consulta de vínculo e perfis via RLS.
- [x] Migration famílias, memberships, children e políticas com grants mínimos.
- [x] Testes locais com Postgres WASM e Auth simulado: isolamento de duas famílias, criança, responsável, conta não vinculada, revogação e bloqueio de escrita. 3 testes (incluindo dinheiro e progresso); TypeScript, lint, export web.
- [ ] Criar/selecionar projeto dedicado com autorização de custo.
- [ ] Aplicar migration e configurar Auth no ambiente dedicado.
- [ ] Criar fluxo de provisionamento administrativo de perfis/contas e recuperação/revogação; validar autorização com tokens reais.
- [ ] Sessão segura persistente e testes iOS/Android.
A base não foi aplicada remotamente. Não utilizar dados reais ainda.
- [x] Smoke web: sem configuração continua em demonstração; com configuração sintética abre login, valida campos e bloqueia as rotas de demonstração. Sem autenticação real testada.
