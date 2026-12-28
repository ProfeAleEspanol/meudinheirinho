# Fase 2 — atividades e mesada
A interface autenticada permite ao responsável cadastrar um título, selecionar um ou mais perfis ativos, tipo, valor e recorrência. A criança conclui somente atividades previstas para hoje. O responsável aprova ou devolve. Não há penalidade automática.
- Mesada regular: crédito efetivo na aprovação, até 5.000 centavos por mês da conclusão e por criança.
- Hábito: sempre 0 centavos, com aprovação.
- Desafio extra: valor independente do limite regular.
- Compartilhado: ao selecionar vários perfis, cria uma atribuição individual para cada um (cada criança pode concluir); não divide um prêmio único.
- Diária, semanal (dia da semana) ou pontual (data); calendário no servidor usando America/Sao_Paulo. Não retroage à data anterior à criação. Não há lembretes/horários nesta fase.
- Pedido de aprovação repetido não gera novo crédito; nova submissão permitida apenas no mesmo dia após devolução. Arquivamento preserva completions e eventos. Não há edição retroativa de créditos.
- O histórico apresenta as 30 revisões mais recentes do mês; data e saldo são baseados em respostas da API, não em saldo local persistente.
- O limite é fixo em R$ 50 por criança. Para atingir o teto com todas as tarefas, a soma programada deve ser de pelo menos R$ 50 no mês, sem contar extras. Planejamento dos valores por calendário e painel de fechamento mensal ainda são necessários.
- Os RPCs públicos são SECURITY INVOKER; as funções de escrita ficam em esquema privado, validam auth.uid() e vínculo ativo. Leituras limitadas por RLS e sem escrita direta por clientes. Crédito mensal calculado dentro da transação com lock por criança. Teste de concorrência em conexões reais ainda pendente.
- Migration implantada com autorização no ambiente dedicado. Histórico do arquivo alinhado à versão registrada no Supabase. RLS, grants, advisors e quatro requisições anônimas (HTTP 401) verificados. Aprovações com JWT real, concorrência e UI autenticada ainda devem ser testadas antes de cadastrar atividades reais. Os testes locais não substituem essa validação. Aviso de proteção de senhas vazadas desativada: https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection (recurso Pro ou superior; nenhum upgrade contratado).
- Lembretes, fechamento mensal, descontos revisados, pagamentos externos registrados, cofrinhos e distribuição ainda pendentes.
