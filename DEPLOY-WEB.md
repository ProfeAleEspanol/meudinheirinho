# Publicação do piloto web
A aplicação Expo Router gera uma SPA estática em `dist/`. O arquivo `vercel.json` define o comando de compilação, diretório de saída, rotas de fallback e cabeçalhos básicos de segurança. O GitHub continua sendo a fonte do código e Supabase é o backend.

1. Escolha um projeto Vercel **pessoal/gratuito**, caso disponível e autorizado. Não contrate plano pago nem altere projetos existentes.
2. Importe o repositório e selecione a branch que contém o piloto autenticado (não publicar a branch demonstrativa por engano). Se necessário, configure a branch de produção do novo projeto como a branch de desenvolvimento aprovada. Em Vercel a primeira publicação do projeto usa as variáveis de produção.
3. Defina somente `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, copiadas do projeto Supabase dedicado. Use as variáveis de ambiente da hospedagem, não arquivos versionados. A chave publicável integra o cliente e não é segredo; a segurança depende de Auth e RLS. Nunca fornecer a chave `sb_secret_`, `service_role`, senha ou token de acesso ao browser ou ao Git.
4. O comando `npm run build:pilot` recusa publicar sem configuração válida de autenticação. O comando `npm run build:web` continua disponível para o desenvolvimento e a demonstração local.
5. Após compilar, confirme o endereço HTTPS e a tela de login. Verifique rotas diretas: a versão configurada não deve mostrar telas demo. Teste primeiro um acesso adulto real pelo próprio responsável, criação de um perfil fictício, tarefa, aprovação, logout e acesso em outro aparelho. Remova o perfil de teste ao concluir.
6. A URL pode servir a página de login sem expor dados privados; nunca habilitar cadastro público de Supabase. Não publicar até autorização. O piloto não é app de loja, não inclui notificações em segundo plano, pagamentos, lembretes ou persistência segura de sessão.

Checklist atual: autenticação real da API validada com usuários fictícios; tarefas implantadas, testes locais e verificação remota inicial de RLS e privilégios. Ainda faltam teste JWT do módulo de tarefas com usuários de teste, concorrência multiconexão, UI real e testes Android/iOS. Não coletar dados reais até esses testes. 

## Resultado do piloto
Primeiro deploy em plano Hobby: READY, commit `960fd67`, branch `feat/auth-family-foundation`, ambiente de publicação do piloto. A raiz e as rotas `/crianca` e `/responsavel` retornaram HTTP 200 com cabeçalhos de segurança; no navegador, as rotas sem sessão redirecionaram ao login. A próxima validação é o login manual do responsável e uma tarefa com perfil fictício; não usar dados de crianças reais antes disso.
