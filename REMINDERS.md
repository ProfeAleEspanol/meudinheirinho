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
