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
- [x] Usuários fictícios removidos do Auth; conta adulta inicial vinculada e verificada.
- [ ] Remover famílias fictícias vazias remanescentes; recuperação e reativação administrativas.
- [ ] Sessão segura persistente e testes iOS/Android.
A base inicial e o gerenciamento de acessos foram implantados no projeto dedicado. Os testes reais da API passaram. Configuração global adicional de Auth, login da conta adulta na interface e testes de dispositivos permanecem pendentes.
- [x] Smoke web: sem configuração continua em demonstração; com configuração sintética abre login, valida campos e bloqueia as rotas de demonstração. A autenticação real da API foi testada separadamente conforme acima; falta smoke test da interface autenticada.


## Fase 2 — tarefas, hábitos, desafios e aprovações
- [x] Migration local com tarefas por perfil, atribuição compartilhada, recorrência diária/semanal/pontual, RLS e grants restritos.
- [x] Interface autenticada para criar, arquivar, concluir e revisar atividades. Hábitos sem pagamento; extras separados; créditos regulares em centavos limitados a R$ 50/mês/criança por data da atividade. Aprovação idempotente, bloqueio por perfil e trilha de eventos.
- [x] Sete testes locais (incluindo isolamento, dupla aprovação, teto, extras, hábitos, devolução/reenviar e arquivamento); TypeScript, lint e export web passaram.
- [x] Migration autorizada aplicada no projeto dedicado. Verificadas três tabelas vazias com RLS ativo, sem leitura anônima e sem escrita direta autenticada. Funções públicas invoker, funções privadas definer, negação de execução anônima.
- [x] Quatro requisições anônimas hospedadas (três leituras e uma aprovação) retornaram HTTP 401.
- [ ] Validar fluxos de atividades com JWTs reais e concorrência multiconexão. Teste funcional até aqui usa Postgres WASM local.
- [ ] Aviso do Supabase: proteção de senhas vazadas desativada (recurso Pro ou superior); não contratar plano pago. Confirmar senha adulta forte/única e requisitos globais.
- [x] Configuração da publicação web preparada (build com chave publicável obrigatória, rotas e cabeçalhos). Primeiro piloto HTTPS publicado em projeto Hobby Vercel, a partir do commit 960fd67 da branch de desenvolvimento. A configuração contém somente a URL e a chave publicável do projeto dedicado (não versionadas).
- [x] Smoke test da hospedagem: raiz e rotas de criança/responsável HTTP 200 com cabeçalhos noindex, no-referrer, DENY; ambas as rotas redirecionaram para o login no navegador sem sessão.
- [ ] Testes de interface autenticada em dispositivos com perfil fictício, lembretes com horário, descontos revisados, fechamento mensal, pagamentos e cofrinhos.
- Atribuição compartilhada cria uma atividade por criança, sem dividir automaticamente um único valor. Atividades recorrentes vigentes a partir da criação; submissão apenas na data prevista em horário de São Paulo. Teto fixo nesta fase, sujeito à configuração futura. O teto não garante R$ 50 se as tarefas aprovadas somarem menos. Não usar como carteira financeira ou em produção antes de validar os fluxos hospedados.

## Fase 3A — agenda de lembretes (em desenvolvimento)
- [x] Cadastro/edição de até três horários (HH:MM) por atividade, opcionais, em `America/Sao_Paulo`.
- [x] Migração incremental local mantém tarefas antigas com lista vazia. Nova RPC de criação atômica e edição parental, validação SQL e compatibilidade com clientes anteriores; sem alteração no cálculo de créditos.
- [x] Agenda individual atualizada durante o uso: alerta visual, horários futuros, adiar 10 minutos nesta sessão, concluir atividade; suprime agenda quando a ocorrência está pendente ou aprovada. Atualização periódica dos dados para incorporar alterações dos pais. Não há alerta com aplicativo fechado.
- [x] Melhorias de formulário: seleção inicial quando há um único perfil ativo, valor com prefixo R$, mensagens de validação próximas ao formulário e orientação sobre conflito de e-mail. Nenhum dado familiar incluído no código.
- [x] Nove testes automatizados locais aprovados, incluindo agenda, fuso/virada do dia, compatibilidade de atividades antigas, atomicidade/idempotência, RLS, criação/edição e supressão após envio/aprovação. TypeScript, lint e compilação web concluídos.
- [x] Fluxo hospedado anterior: login adulto, criação de perfil fictício e duas atividades via API confirmados; etapa não garante conclusão/aprovação autenticada.
- [x] Migração autorizada aplicada no Supabase dedicado. Conferidos RLS, preservação de todas as tarefas e perfis existentes, ausência de leitura anônima, negação de escrita direta e execução anônima das novas RPCs.
- [x] Publicação web da fase 3A concluída (commit 3e3cc5c). Login observado na raiz e redirecionamento de ambas as áreas sem sessão. Testes autenticados dos lembretes nos aparelhos continuam pendentes.
- [ ] Fase 3B: entrega de notificações com app fechado, consentimento por dispositivo, silêncio, opt-out/saída/revogação, fila idempotente, testes Android/iOS, sem conteúdo pessoal na tela bloqueada. Consulte REMINDERS.md.

## Fase 3B — Web Push (piloto hospedado; envio desativado)
- [x] PWA instalável, manifesto, ícones, service worker sem cache e aviso de texto fixo.
- [x] Preferências parentais, silêncio inicial sugerido 22h–07h, opt-in do aparelho e revogação na saída/bloqueio.
- [x] SQL incremental em supabase/migrations, worker com VAPID ES256, validação de origens, segredo separado do agendador e tentativas idempotentes em esquema privado.
- [x] Testes locais de autorização, silêncio, conclusão, bloqueio, duplicação, assinatura VAPID, handler e conteúdo fixo.
- [x] Migração 20261229022945 aplicada no Supabase dedicado, RLS/privacidade e grants confirmados. Os cadastros e atividades anteriores foram preservados. Função send-reminders v1 implantada; chaves VAPID e token dedicados configurados em Secrets e token no Vault. PUSH_ENABLED=false; nenhum job ou envio real ativado.
- [x] Teste remoto com perfis fictícios em transação revertida: isolamento, liberação parental, reserva única, supressão de tarefa pendente, revogação. Não houve criação persistente de usuário nem envio. HTTP 401 sem token e 503 Disabled com token válido confirmados na função hospedada. Advisors: advertência de proteção de senhas vazadas já existente; RLS sem policy intencional nas três tabelas privadas, índices novos sem uso e avisos informativos de índices existentes.
- [x] Interface piloto publicada manualmente (commit 17f7c65). Chave VAPID pública configurada na Vercel, sem segredo privado. Build local e hospedado aprovados; 13 testes automatizados. Login observado, manifesto/service worker/ícones HTTP 200 e quatro chamadas RPC anônimas HTTP 401.
- [ ] Testar recebimento em aparelho real com perfil fictício, autorizar agendamento e envio. PUSH_ENABLED=false; não há cron nem avisos automáticos.
- CLI Supabase e runtime Deno indisponíveis localmente. Teste Postgres via PGlite e handler via Node. O ponto de entrada Edge exige validação na hospedagem antes de habilitar. Consulte REMINDERS.md.
- A branch de desenvolvimento não dispara deploy automático (vercel.json); a publicação continua manual e explícita.

## Fase 3B — teste manual por aparelho
- [x] Migração 20261229132928 aplicada; tabela privada de perfis temporariamente autorizados, sem nenhum perfil marcado. RLS ativa, acesso direto e anônimo negados, reserva de teste somente service role.
- [x] Função hospedada atualizada com teste por JWT, perfil fictício autorizado e inscrição do próprio aparelho, limite de 5 minutos, sem agendamento. Teste transacional remoto passou e foi revertido; perfis e tarefas anteriores preservados.
- [x] 15 testes automatizados locais aprovados, incluindo isolamento, expiração, limitação e rejeição de origem/JWT no endpoint de teste.
- [x] Interface publicada na Vercel (commit 20e2e4b), bundle do botão verificado HTTP 200. Edge: preflight HTTP 204, JWT ausente/inválido 401, origem errada 403, cron sem token 401; RPCs anônimas 401.
- [ ] Confirmar perfil fictício com responsável, marcar autorização com prazo, ativar no Android e iPhone e confirmar recebimento em cada aparelho. Nenhum push real/enviador automático ativado.
