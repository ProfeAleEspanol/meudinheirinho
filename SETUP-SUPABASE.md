# Fase 1 — autenticação e diretório da família

**Estado:** preparação local; nenhum projeto remoto foi alterado. A migração precisa ser inspecionada e aplicada somente a um projeto de desenvolvimento dedicado e autorizado.

## Banco
A migration em supabase/migrations cria famílias, vínculos entre Auth e família, perfis infantis. RLS e grants permitem leitura de membros ativos: responsável vê a própria família; criança vê o próprio perfil; conta sem vínculo, desativada ou visitante não vê dados. Escrita e provisionamento são administrativos, não expostos ao cliente. Não tente cadastrar criança pelo cliente ou editar roles em metadata. A função auxiliar fica fora do esquema exposto.

Testes: `npm test` usa PGlite (Postgres local em WASM com Auth e roles simulados) para comprovar políticas, vínculos, isolamento, revogação e proibição de escrita. Isso não substitui teste hospedado com JWTs reais, advisors e testes em dois dispositivos.

## Configuração (não publique credenciais)
- Confirme projeto dedicado, inspecione tabelas existentes e aplique migration versionada. Nunca rode reset remoto.
- No Supabase Auth desabilite cadastro público e sign-in anônimo; use senhas fortes e expiração curta. A config JSONC é apenas do stack local; não assume que configurações remotas foram aplicadas.
- Obtenha URL e chave publicável do projeto autorizado. Copie .env.example para .env.local e preencha EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY. O código aceita somente chave publicável; nunca expor chave privilegiada.
- No piloto, contas de teste e vínculos ainda precisam ser provisionados pela administração do servidor. Não solicite senha por chat nem salve fixture com dado real. A criação de conta infantil pelo responsável e a recuperação/revogação de credenciais serão implementadas como próxima tarefa segura; ainda não há fluxo self-service. Use apenas contas fictícias ao testar. Fixar aliases de login sob domínio/controle do adulto deve ser validado antes de provisionar um menor.
- Sem configuração, o app abre em modo demonstração. Com configuração válida, abre login e não permite acessar as telas fictícias por rotas diretas.
- A sessão fica somente em memória nesta etapa; app fechado/recarregado exige login novamente. Armazenamento seguro nativo e testes em dispositivos são próximos itens. Não inserir dados pessoais antes de verificar controles de Auth/RLS remoto.

Docs oficiais: https://supabase.com/docs/guides/auth/quickstarts/react-native ; https://supabase.com/docs/guides/database/postgres/row-level-security ; https://supabase.com/docs/guides/api/securing-your-api
