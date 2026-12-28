# Meu Dinheirinho

Aplicativo multiplataforma de organização familiar e educação financeira, em desenvolvimento. **Pequenas atitudes, grandes conquistas.**

A versão inicial é uma prévia visual em React Native, Expo, Expo Router e TypeScript, com dados fictícios. A base do banco foi aplicada ao ambiente dedicado de desenvolvimento, com autenticação e gerenciamento de acessos ainda em validação; o módulo de atividades foi implantado no banco dedicado, com testes locais e verificação remota inicial de permissões. Ainda não há notificações, pagamentos ou movimentação financeira real.

## Executar localmente

Pré-requisitos: Node.js 22.18+ (recomendado Node LTS) e npm.

```sh
npm ci
npm run web
```

Para abrir Expo CLI: `npm start`. Os builds nativos e distribuição nas lojas ainda não foram validados.

## Verificações

```sh
npm run typecheck
npm test
npm run lint
npm run build:web
```

## Etapas de desenvolvimento

1. Base visual e navegação demonstrativa.
2. Autenticação, perfis e autorização server-side no Supabase.
3. Tarefas, hábitos, recorrência, desafios e aprovações.
4. Controle de mesada em centavos, pagamentos registrados e cofrinhos.
5. Lembretes, testes, distribuição beta e eventual publicação nas lojas.

## Privacidade

O repositório contém somente código genérico. Mantenha dados pessoais, rotinas familiares, documentos privados, credenciais e chaves administrativas fora do Git. O arquivo `.env.example` contém apenas nomes de variáveis sem valores. Nenhum dado real deve ser usado até que autenticação, permissões no servidor e testes de isolamento estejam concluídos.

Este projeto não movimenta dinheiro real. O arquivo THIRD_PARTY_NOTICES.txt preserva os termos do template Expo; o código próprio não possui licença pública escolhida.

## Autenticação em desenvolvimento
Veja [DEPLOY-WEB.md](DEPLOY-WEB.md) para preparar a hospedagem do piloto e [SETUP-SUPABASE.md](SETUP-SUPABASE.md) para o estado da integração, migration e testes locais. Não há credenciais neste repositório.
