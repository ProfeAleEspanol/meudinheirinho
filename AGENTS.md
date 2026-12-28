# Meu Dinheirinho — instruções de desenvolvimento

- Este repositório é público: nunca versionar nomes, rotinas ou dados pessoais, documentos privados, senhas, tokens, chaves, exports ou fixtures reais. Use exemplos fictícios. Não publique logs com informações pessoais.
- Preserve código existente. Antes de editar, verifique estado do Git e scripts. Trabalhe em fases curtas; execute testes, lint, typecheck e compile quando possível. Documente resultados e limitações.
- Stack: React Native, Expo Router, TypeScript, Supabase Auth/Postgres com RLS, privilégios mínimos e operações transacionais. Consulte documentação oficial para versões e integrações.
- Esta fase é uma prévia, sem login real nem banco. Não simule segurança ou pagamento. Não permitir uso real antes de testar isolamento de contas.
- Todo acesso e operação financeira precisa ser validado em servidor: não confiar em IDs, valores, papéis/claims editáveis ou estado enviados pelo cliente. Use centavos inteiros, transações, idempotência, trilha de auditoria e testes de concorrência/RLS. Teto de mesada configurável, extras separados, hábito sem dinheiro, aprovação parental, descontos apenas revisados. Sem saldo negativo, sem duplicar ganhos.
- Nenhum serviço pago, migração remota, deploy, notificação real ou submissão às lojas sem confirmação explícita. Configure e teste projeto Supabase de desenvolvimento distinto.
- Não usar publicidade, tracking infantil, ranking entre crianças, rede social, punições automáticas ou envio de dados infantis a serviços externos de IA.
- Atualize STATUS.md. Nunca afirmar sucesso de teste não executado.
