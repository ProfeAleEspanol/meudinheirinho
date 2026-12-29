# Lembretes — Meu Dinheirinho

## Fase 3A: agenda no aplicativo
- Cada atividade individual ou compartilhada aceita até três horários distintos, opcionais, de 00:00 a 23:59. A atribuição compartilhada continua sendo uma linha por perfil e o responsável pode editar cada horário separadamente.
- A recorrência define os dias, e os horários seguem o fuso America/Sao_Paulo. Por exemplo, uma reunião familiar semanal pode ser um hábito sem valor, na segunda-feira, às 20:00, escolhido/confirmado pelos responsáveis.
- No painel infantil, apenas atividades próprias ativas e programadas aparecem. Ocorrência pendente de aprovação ou aprovada deixa a agenda; uma devolvida pode voltar à agenda. O botão de adiar 10 min só altera a agenda da sessão do dispositivo, não o horário registrado. Ao sair, o adiamento é descartado.
- A hora inicial vem do servidor e a tela acompanha o relógio. Durante o uso, os dados são solicitados aproximadamente uma vez por minuto. Ao perder conexão, a agenda não promete entregar lembretes. A contabilidade continua sendo feita pelo servidor.
- Nenhuma notificação de sistema, segundo plano, permissão do navegador ou serviço externo é usada nesta fase. Não há garantia de aviso com a aba suspensa ou o app fechado.

## Fase 3B: notificações de sistema em piloto PWA
Antes de implementar e ativar, confirmar dispositivos (Android/iOS), preferências de silêncio, consentimento do responsável e permissão individual do navegador. Usuários infantis não devem ser expostos a notificações, publicidade ou rastreamento de terceiros.

Projeto técnico proposto:
1. Manifesto, ícone e service worker sem cache de dados autenticados. Em iPhone/iPad, o Web Push exige um app web adicionado à tela inicial e permissão solicitada com gesto do usuário; disponibilidade varia por navegador/versão.
2. Registrar subscription do dispositivo com o usuário autenticado e vínculo ativo; manter endpoint, chaves públicas de criptografia e identificadores do dispositivo em esquema privado, sem leitura pública. Validar a origem HTTPS e os provedores de push permitidos para evitar requisições a destinos arbitrários. Permitir desligamento e remover ou desvincular no logout/revogação. Nunca armazenar tokens de sessão na notificação.
3. Gerar chaves VAPID dedicadas e manter a chave privada e credenciais de agendamento apenas no servidor/Vault. Não registrar segredos, nomes, tarefas, horários ou saldos em notificações. A notificação na tela bloqueada deve ter texto genérico e abrir a tela de login/app.
4. Agendamento pelo Supabase Cron com uma Edge Function autenticada, respeitando a recorrência, janela de silêncio e vínculo ativo. Antes de enfileirar/enviar, excluir atividades já enviadas para aprovação ou aprovadas; revalidar no envio. Chave única por usuário/dispositivo/atividade/data/horário para não duplicar; tratar expiradas e canceladas, limitar tentativas e retirar subscriptions inválidas. Se ocorrer falha/atraso, não enviar uma avalanche de notificações antigas. Não ativar agendamento até revisão, teste e autorização do custo e consentimento.
5. Testes com perfis fictícios em Android e iOS: opt-in, rejeição/silêncio, alteração/arquivamento, revogação, logout/troca de usuário, entrega com app fechado, expiração, conclusão em outro aparelho, duplicação e fallback sem push. A entrega do sistema operacional é de melhor esforço, não uma garantia de horário exato.

Referências oficiais:
- https://supabase.com/docs/guides/cron
- https://supabase.com/docs/guides/functions/schedule-functions
- https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/

## Implementação local da fase 3B — ainda desativada

- PWA com manifesto, ícones e service worker dedicado a Web Push. Nenhum cache de dados, nenhum payload, nenhum token de sessão, nenhum rastreamento. Clique no aviso abre a raiz protegida; sessão continua apenas em memória.
- Liberação explícita por perfil pelos pais, silêncio configurável (sugestão inicial 22:00–07:00, hora de Brasília) e permissão por aparelho. Até cinco inscrições por perfil. Desligar a permissão parental remove todas as inscrições; bloquear conta também desativa a preferência. Sair tenta desligar a inscrição local e seu vínculo remoto. Não reatribui inscrição existente de outra conta.
- Banco privado: `push_preferences`, `push_devices` e `push_attempts`. RPCs de preferências exigem vínculo ativo; as RPCs de processamento são exclusivas do service role. O worker aceita exclusivamente o token separado do agendador e permanece desativado até `PUSH_ENABLED=true`.
- Um aviso genérico por dispositivo/hora-minuto, mesmo quando duas atividades têm o mesmo horário. Fuso de Brasília, recorrência e silêncio conferidos antes da reserva e novamente antes do envio. Cada tentativa é reservada atomicamente e não é repetida quando o resultado é incerto. Avisos vencem em 60 segundos e tentativas antigas expiram em sete dias. A entrega é de melhor esforço; tarefas concluídas/dispositivo desligado durante o envio podem ter um aviso já em trânsito.
- Endpoint limitado a origens Web Push de Google (FCM), Mozilla e Apple; HTTPS sem redirecionamentos. Nenhuma chave privada no cliente. Nenhum endpoint ou body de provedor em logs. Mensagem fixa gerada no service worker, sem nomes/valores/títulos de tarefas.
- A implantação depende de autorização específica. A SQL incremental foi aplicada com autorização e está em `supabase/migrations/20261229022945_push_notifications.sql`, com identificador registrado pelo Supabase.

### Checklist de implantação (não executar sem autorização)

1. Aplicar a migração somente no projeto dedicado, verificar RLS, grants, anon 401/403 e preservação dos cadastros existentes. Verificar advisors.
2. Gerar par ECDSA P-256 dedicado e segredo aleatório do cron (32 bytes ou mais). Em armazenamento seguro, manter a chave privada JWK em `PUSH_VAPID_PRIVATE_JWK`, a URL HTTPS pública verificada em `PUSH_VAPID_SUBJECT`, o segredo do cron em `PUSH_CRON_TOKEN` e inicialmente `PUSH_ENABLED=false`. Armazenar o token correspondente somente no Vault para o agendamento. Não publicar esses valores no Git nem mostrar em logs/chat. O valor público VAPID é um ponto EC não comprimido de 65 bytes (0x04, x de 32 bytes e y de 32 bytes), base64url sem padding.
3. Implantar `send-reminders` com verify_jwt=false; o handler valida o segredo dedicado, não aceita chave pública ou JWT de usuário. Confirmar 401 sem segredo e 503 com segredo enquanto pausado. Autorizar a chave VAPID **pública** no ambiente de produção Vercel, `EXPO_PUBLIC_VAPID_KEY`, e publicar o commit correto. Chave de assinatura privada permanece só no Supabase. Se a chave pública estiver ausente, não exibir o painel de push.
4. Ainda sem cron, testar um perfil fictício em um dispositivo real com autorização dos responsáveis: conectar, conceder/negar permissão, ver o ícone instalado, desligar, sair, bloquear acesso e não vazar conteúdo. Só depois habilitar worker e fazer teste controlado com uma atividade fictícia e uma chamada autenticada no minuto previsto. Não usar crianças reais no primeiro teste. Exercitar Android e iOS; cobertura de navegadores/provedores não é garantida.
5. Só com autorização, instalar/habilitar `pg_cron` e `pg_net`, usar Vault para o token dedicado e URL do projeto, configurar POST por minuto com `x-reminder-token` e timeout suficiente. Não incluir valores de token no comando persistido de cron; selecionar o segredo do Vault no momento da chamada. Agendamento não deve receber/tratar dados dos clientes. Restringir acesso à fila pg_net. Ativar `PUSH_ENABLED` após inspeção, considerar aproximadamente 44.640 invocações por mês de 31 dias (antes de outras funções), dentro da franquia Free anunciada de 500.000, sem garantia de disponibilidade/cota; confirmar plano e uso antes de agendar. Não contratar serviço pago.
6. Desativação imediata: pausar job e colocar `PUSH_ENABLED=false`. Usuário/parent mantém agenda da fase 3A sem depender do envio push.

Referências adicionais: https://supabase.com/docs/guides/functions/pricing ; https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers ; https://developer.mozilla.org/en-US/docs/Web/API/PushManager/subscribe .


### Situação do piloto hospedado
Migração e função implantadas no projeto dedicado. Segredos configurados no dashboard Edge Function Secrets e token correspondente no Vault (nome meudinheirinho_push_cron_token). O worker permanece com PUSH_ENABLED=false; teste HTTP sem token retornou 401 e com token válido 503 Disabled. Teste transacional fictício no Postgres hospedado passou e foi revertido. Nenhuma inscrição de dispositivo real, cron ou notificação ativa. A interface informa modo piloto. Ainda é necessário teste de recebimento em aparelho real antes de habilitar o agendamento.

### Teste manual em Android/iPhone (sem cron)
- Migração `20261229132928_push_device_test.sql`: autorização temporária de **um perfil fictício previamente confirmado** via tabela privada `push_test_targets`. Não habilitar perfis reais. O administrador define expiração, recomendação 48 horas.
- A tela infantil só exibe o botão de teste se o próprio perfil tem a liberação parental, o aparelho possui uma inscrição válida e a autorização temporária do teste está vigente. O login JWT é verificado no servidor; somente a inscrição do próprio usuário/aparelho pode ser usada. A função rejeita origens não autorizadas, endpoints não cadastrados, usuários sem liberação e chamadas repetidas no mesmo aparelho por cinco minutos. O teste manual é explicitamente iniciado no aparelho e não depende de horário/tarefa; não altera a mesada.
- O provedor pode aceitar a requisição sem garantir a exibição. Confirmar visualmente no Android e no iPhone, fechar ou minimizar o app sem tocar em Sair (que revoga a inscrição), e verificar também o desligamento. Não enviar real para perfis não autorizados; retirar autorização/inscrições de teste ao concluir. O agendamento permanece pausado.
- Android: abrir no Chrome, menu e instalar/adicionar à tela inicial, abrir pelo ícone. iPhone: Safari > Compartilhar > Adicionar à Tela de Início (Abrir como app, se disponível), depois abrir pelo ícone. Entrar no perfil fictício, autorizar avisos e pressionar o botão de teste.
