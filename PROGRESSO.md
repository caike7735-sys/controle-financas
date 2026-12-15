# PROGRESSO — Controle de Finanças

## Objetivo
App pessoal em **React Native (Expo)**, um único código:
- Eu: Android → testes no Expo Go → APK via EAS build (instalado pelo arquivo, sem loja).
- Esposa: iPhone → PWA (Expo web).
- Cada um com login próprio; ninguém vê os dados do outro.
- Funciona **com e sem internet** (offline-first: dados locais + sincronização com a API).

## Status atual (2026-12-10)
- **API:** https://controle-financas-api.vercel.app · **PWA:** https://controle-financas-gules.vercel.app (Vercel, deploy automático a cada push no `main`). Banco: Turso.
- **APK v9** (versionCode 9) na Release `v1.0.9`. PWA atualizado automaticamente (Vercel).
- **Repositório público** (licença MIT), CI no GitHub Actions (pytest + tsc a cada push), APK v6 na Release `v1.0.6`. Novos APKs: publicar também como Release.
- Render e UptimeRobot não são mais usados (histórico abaixo).
- Nada pendente. Token do Turso mantido (decisão do usuário: o print só foi enviado ao assistente).

## 2026-12-09 — Backend (etapa 1 concluída)
- Stack: Python 3.14 + FastAPI + SQLAlchemy 2 + SQLite (`backend/financas.db`; trocar via `DATABASE_URL`).
- Estrutura: `backend/app/` → `main`, `config`, `database`, `models`, `schemas`, `security`, `routers/{auth,categorias,transacoes,sync}`; testes em `backend/tests/`.
- **Auth** (JWT, senha com Argon2): `POST /auth/registrar`, `POST /auth/login`, `GET /auth/me`. Token: `Authorization: Bearer <token>`, validade 30 dias.
- ~~CRUD REST de Categorias e Transações~~ (removido em 2026-12-14: o app usa só `/auth` e `/sync`).
- **Offline/sync**: IDs UUID (podem ser gerados no app), `modificado_em`, exclusão lógica (`excluido`), contador `versao` por usuário.
  - `POST /sync` `{desde, categorias[], transacoes[]}` → aplica alterações do app e devolve `{versao, reset, categorias[], transacoes[], ignorados[]}`.
  - Conflito: vence o `modificado_em` mais recente. `reset=true` = app deve recarregar tudo.
- Config por env: `JWT_SECRET` (dev: gerado em `backend/.jwt_secret`), `JWT_EXPIRA_DIAS`, `PERMITIR_CADASTRO`, `CORS_ORIGINS` (padrão inclui Expo web `localhost:8081`), `API_HOST`, `API_PORT`, `API_RELOAD`.
- Tabelas criadas no startup (sem Alembic). Mudanças de schema em dev: apagar `financas.db`.
- Testes: `cd backend && .venv\Scripts\python -m pytest` (6 passando).
- Rodar: `cd backend && .venv\Scripts\python run.py` → http://127.0.0.1:8000/docs
  - Para o celular (Expo Go) acessar: `API_HOST=0.0.0.0` e usar o IP do PC na rede (liberar porta no firewall).

## 2026-12-09 — App Expo (etapa 2 concluída)
- `app/`: Expo SDK 58 + React Native 0.88 + TypeScript + Expo Router (rotas em `app/src/app/`).
- Telas: `login` (entrar/criar conta), `index` (saldo do mês, receitas/despesas, lista, navegação por mês), `transacao` (nova/editar/excluir), `categorias` (criar/renomear/excluir).
- Offline-first (`src/contexts/DadosContext.tsx`): dados no aparelho via AsyncStorage (chave `dados:<usuarioId>`), fila de pendentes, `POST /sync` ao abrir, após alterações, a cada 30s, ao voltar ao app e quando a internet volta (web). Token: SecureStore (Android) / armazenamento do navegador (PWA).
- API: `EXPO_PUBLIC_API_URL` (`.env`); vazio = IP do PC que roda o Expo, porta 8000.
- Testado no navegador (Expo web): cadastro, categorias, transações, edição, exclusão, uso offline + recarregar + sincronizar, sair. `tsc` e `expo-doctor` OK.
- Pendência conhecida (só web): após Enter em "Nova categoria" o campo perde o foco (react-native-web). No Android o foco é mantido (`submitBehavior="submit"`).
- Testar no Expo Go (Android, mesma rede Wi-Fi):
  1. `cd backend && set API_HOST=0.0.0.0 && .venv\Scripts\python run.py` (permitir no Firewall do Windows, rede privada).
  2. `cd app && npx expo start` → ler o QR code com o Expo Go.

## 2026-12-09 — Novo visual (estilo app de banco, referência do usuário)
- Tema azul (`cores` em `src/components/ui.tsx`), cartões com sombra, ícones Ionicons (`@expo/vector-icons`), gráficos em `react-native-svg`.
- Abas (`src/app/(tabs)/`): **Início** (saldo, rosca de despesas por categoria, barras Receitas x Despesas 6 meses, últimas transações), **Extrato** (filtro Todas/Despesas/Receitas, agrupado por dia), **Categorias**. Mês compartilhado via `MesContext`. Cabeçalho azul com sync + mês + sair (`Cabecalho.tsx`).
- Cores de categoria: paleta validada (daltonismo) em `src/lib/resumos.ts`, fixa por categoria (ordem do id); a partir da 8ª categoria fica cinza e entra em "Outras".
- Testado no navegador com dados de exemplo (conta de teste removida depois).

## 2026-12-09 — Etapa 3 (concluída): API publicada
- Banco de produção: **Turso** (libSQL) via `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN` (`app/database.py`). Driver `sqlalchemy-libsql` + `libsql-experimental` só existe até Python 3.13 → Render usa Python 3.13.9; local segue 3.14 + SQLite. Migrações Alembic em `backend/migrations/` (deploy roda `alembic upgrade head`; SQLite local continua com `create_all`).
- `AMBIENTE=producao`: exige `JWT_SECRET` (≥32), desliga `/docs`. Limite de tentativas: login 5 erros/15 min por conta+IP e 30/15 min por IP; cadastro 5/h por IP (`app/limite.py`).
- `requirements.txt` (produção) e `requirements-dev.txt` (testes). 9 testes passando.
- `render.yaml` na raiz (Blueprint): API free no Render, Python 3.13.9, `JWT_SECRET` gerado, `TURSO_DATABASE_URL`/`TURSO_AUTH_TOKEN` informados no painel.
- Repositório git único na raiz (o `app/.git` vazio do template foi removido). Commit inicial feito; e-mail noreply do GitHub configurado só neste repo.
- Hospedagem escolhida: API no Render (free, dorme após 15 min, ~1 min para acordar) + banco no Turso (conta do usuário). Teste real do driver libSQL só no deploy (sem Python 3.13 local).

- **Produção:** https://controle-financas-api-10c3.onrender.com (Render, região Virginia; banco Turso `financas`, AWS US East). Repo privado: github.com/caike7735-sys/controle-financas (deploy automático a cada push no `main`).
- Correção no deploy: token do Turso vai em `connect_args={"auth_token": ...}` (o driver ignora `authToken` na URL).
- Verificado em produção: /health 200, login inexistente 401 (tabelas criadas no Turso), sem token 401, /docs 404, HTTP→HTTPS. Nenhuma conta de teste criada em produção.
- App: `src/lib/config.ts` usa a API de produção no build final; em dev usa `EXPO_PUBLIC_API_URL` do `app/.env` (já apontando para produção) ou a API local se o .env estiver vazio.

## 2026-12-09 — Etapa 4 (concluída)
- **PWA publicado:** https://controle-financas-web.onrender.com (site estático no Render, mesmo Blueprint; deploy a cada push).
  - `app/public/`: `index.html` (meta tags iPhone, manifest, registro do SW), `manifest.json`, `sw.js`, `icons/`.
  - `npm run build:web` = `expo export --platform web` + `scripts/gerar-sw.js` (grava no SW a lista de todos os arquivos do build → app abre offline desde a 1ª visita; cache versionado por hash).
  - API: `CORS_ORIGIN_REGEX` libera `controle-financas-web(-sufixo).onrender.com`.
  - Verificado: PWA carrega, SW ativo (35 arquivos), abre offline (teste local com servidor desligado), login inexistente → "E-mail ou senha inválidos" vindo da API (CORS ok).
- Ícone próprio (carteira branca no azul) gerado para Android (adaptativo), iOS, favicon e PWA.
- APK: `app/eas.json` perfil `preview` (buildType apk). EAS logado como `caah988`, projeto `@caah988/controle-financas`, keystore gerada na nuvem (EAS).
  - Build em andamento (fila do plano grátis): https://expo.dev/accounts/caah988/projects/controle-financas/builds/91ee3599-2a91-4430-9be9-06653277cf41
  - Ver status: `cd app && npx eas-cli@latest build:list --platform android --limit 3`
  - Novo APK: `cd app && npx eas-cli@latest build -p android --profile preview` (aumentar `android.versionCode` no app.json a cada versão instalada por cima).
- Correção: app espera a API acordar (cold start ~42 s; timeout 75 s; login acorda a API e avisa se demorar).
- API mantida acordada: monitor no **UptimeRobot** (conta do usuário) pingando `/health` a cada 5 min → sem espera de cold start no login.
- **APK 1.0.0 (versionCode 1) pronto** (commit 3237873): https://expo.dev/artifacts/eas/Kp8YTDm6RgL7NYLgcwidlbHqAVv4pbqiuw_L-v7KDlE.apk

## 2026-12-09 — Etapa 5: Dívidas, Gastos fixos, Cofres e Tema escuro (inspirado no app de um amigo)
- Abas: Início, Extrato, **Dívidas**, **Cofres**, **Mais** (Gastos fixos, Categorias, Tema). Categorias/Fixos são abas sem botão (`tabBarButton: () => null`; `href: null` redireciona nesta versão do expo-router).
- Backend: tabelas `dividas`, `assinaturas`, `cofres`, `movimentos_cofre` (migração `c4c609b3ac8f`, só cria tabelas). Tudo pelo `POST /sync` (listas novas opcionais → APK antigo continua funcionando). Excluir categoria desvincula assinaturas; excluir cofre exclui seus movimentos. 11 testes.
- App: `DadosContext` genérico por coleção (dados antigos do aparelho são completados em `normalizar`). Funções `salvar(colecao, dados, id?)` / `excluir(colecao, id)`.
- **Dívidas**: movimentos por pessoa (emprestei/recebi/peguei/paguei); saldo por pessoa = soma (`lib/dividas.ts`); "Liquidado" quando zera.
- **Gastos fixos**: `dia` + `proximo`; o app lança no extrato quando `proximo <= hoje` (após sync ok ou offline). ID da transação = UUID v5(assinatura, mês) → sem duplicar entre aparelhos. Dia 29–31 vira último dia em meses curtos.
- **Cofres**: guardar/retirar (não mexe no saldo do mês), meta opcional com barra de progresso.
- **Tema**: claro/escuro em Mais; salvo em SecureStore (Android) / localStorage (web); trocar recarrega o app. Sem escolha, segue o tema do aparelho (`userInterfaceStyle: automatic`).
- `versionCode` 2 (novo APK necessário para ver as novidades no Android).
- Teste local: não usar `CI=1` no `expo start` (desliga a atualização do código).

## 2026-12-09 — Migração Render → Vercel (concluída)
- **API:** https://controle-financas-api.vercel.app (projeto Vercel `controle-financas-api`, time `financas-44b6`, região iad1, Python 3.13 via `backend/.python-version`, detectada em `app/main.py`).
- **PWA:** https://controle-financas-gules.vercel.app (projeto `controle-financas`; `app/vercel.json`: build `npm run build:web`, saída `dist`, rewrite SPA, cache do sw.js/index.html).
- Root Directory dos projetos: `backend` e `app`. Deploy manual pela raiz do repo (`.vercelignore` na raiz) com `VERCEL_ORG_ID`/`VERCEL_PROJECT_ID` do `.vercel/project.json` de cada pasta. GitHub conectado: deploy automático a cada push no `main` (API e PWA).
- Variáveis (Production): `AMBIENTE`, `PERMITIR_CADASTRO`, `CORS_ORIGINS=http://localhost:8081`, `CORS_ORIGIN_REGEX` (só o domínio do PWA), `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `JWT_SECRET` (mesmo do Render → sessões continuam válidas).
- Mudanças para serverless: migrações Alembic rodam ao iniciar a instância (`_migrar` em `main.py`); limite de tentativas agora no banco (tabela `tentativas`, migração `c8631997fa7d`); IP do cliente via `x-vercel-forwarded-for`.
- Sem "sono": UptimeRobot deixa de ser necessário.
- Verificado: /health 200 (~0,9 s a frio), login inexistente 401 (Turso ok, migrações aplicadas), CORS só para o PWA, PWA 200 com SW ativo e bundle apontando para a API da Vercel.
- Render: serviços controle-financas-api/web apagados e Blueprint "finança" desconectado (o serviço "endemias" é de outro projeto). APK v2 (versionCode 2): build https://expo.dev/accounts/caah988/projects/controle-financas/builds/630f4158-b882-42f4-8d3c-22d491245511
- Pós-migração (2026-12-10): APK v6 instalado, PWA da esposa atualizado, UptimeRobot fora de uso. Token do Turso mantido (decisão do usuário).

## 2026-12-09 — Visual novo (estilo app de banco escuro, referência do usuário)
- Tema escuro é o padrão (sem preferência salva): fundo azul-marinho `#0A0D24`, cartões `#141938` com borda, destaque violeta `#7C5CFF`.
- Degradê roxo→azul (`Degrade`/`CartaoDestaque` em `ui.tsx`, via react-native-svg, sem dependência nova): cabeçalho, cartão de saldo, botão +, login.
- Chips escolhem texto branco/escuro pelo contraste (`textoSobre`). Tema Claro continua em Mais.
- APK v2 (sem o visual) cancelado; APK v3 (versionCode 3) com o visual novo.
- **APK v3 pronto** (versionCode 3, visual novo, API na Vercel): https://expo.dev/artifacts/eas/JEHhUKnTARwYCH6FIFZelko8uT8wVyIn8pCmtWAVtx0.apk
- Correção Android: `Degrade` mede o tamanho real (onLayout) — no Android o SVG com "100%" não preenchia o cartão/cabeçalho. Receitas/Despesas do cartão de saldo abrem o Extrato filtrado (`/extrato?filtro=receita|despesa`). APK v4 (versionCode 4).
- 2026-12-09: iPhone (PWA) — `AreaSegura` garante margens do entalhe/tracinho; barra de abas mais alta (74px + área segura), centralizada (máx. 440px), ícones 26px e nomes inteiros. Auditoria: expo-font instalado, react-native 0.88.2, `voltar` duplicado removido (expo-doctor 20/20). APK v4 cancelado; APK v5 (versionCode 5) com tudo isso.

## 2026-12-10 — Gastos fixos: "paga este mês" e parcelas
- Assinaturas ganharam `pago_mes` ("AAAA-MM"), `parcelas` (total; vazio = sem fim) e `parcela_inicio` ("AAAA-MM" da 1ª). Migração `d1f3a9b27c10`. No `/sync` esses campos só são gravados se o app enviar (APK antigo não apaga). 12 testes.
- Lista de Gastos fixos: círculo discreto à direita das despesas ativas marca/desmarca "Paga este mês" (vale só para o mês atual; no mês seguinte volta a ficar em aberto). Cartão mostra "Pagas este mês: X de Y".
- Parcelado (Duração → Parcelado; total + nº da próxima parcela): lança "Descrição (n/N)" no extrato, para após a última, mostra "Parcela n de N", "Última parcela lançada" e depois "Quitado" (fora dos totais, no fim da lista). Formulário mostra quanto falta e o mês da última. Lógica em `lib/assinaturas.ts` (`numeroParcela`, `quitada`, `encerrada`, `somarMeses`).
- Testado local (API + Expo web com banco temporário). Publicado (commit b6c7461, Vercel).
- **APK v6 pronto** (versionCode 6): https://expo.dev/artifacts/eas/j5dJVsWojg829zjQk2eamrmw6iGcwZwrSqzGw21eU3I.apk
- Auditoria: sem arquivos/deps mortos; removidas cores antigas do app.json; `financas.db` local recriado com o esquema novo. README do projeto criado.
- 2026-12-11: barra de abas do iPhone (PWA) ajustada (commit e52a2c5, Vercel):
  - Barra compacta e responsiva só na PWA: ícones 22 / nomes 11 (telas < 360px: 20 / 10).
  - `AreaSegura`: no app instalado, o iOS pode mostrar a página só até ~47px antes do fim da tela; essa faixa escondida (screen.height − innerHeight, até 60px) é descontada da margem de baixo e a barra encosta nela (`iphoneComFaixaEscondida`). O app usa só a área visível (o iOS não desenha o que passa dela).
  - `public/index.html`: fundo da página = cor da barra (`#0E1230` escuro / `#FFFFFF` claro) → a faixa de baixo parece parte da barra.
  - Android: barra idêntica ao APK v6 (ícones 26, altura 74 + área segura) — `Platform.OS === 'android'` em `(tabs)/_layout.tsx`. versionCode continua 6 (subir para 7 no próximo APK).
  - Limpeza: `MAX_DIGITOS` exportado só de `components/ui.tsx`; caches locais removidos; histórico do GitHub organizado (ajustes da barra num único commit).

## 2026-12-13 — Início: cartão "Gastos fixos" com gráfico
- Novo cartão logo após o saldo: despesas fixas/mês, receitas fixas/mês, "Sobra após os fixos", "Pagas este mês: X de Y" (só no mês atual) e rosca com uma fatia por conta fixa (maiores primeiro; cor estável por conta; além de 7 → "Outras contas"). Link "Ver fixos".
- Lógica em `lib/resumos.ts` (`resumoFixos`, `fixoValendo`), respeita o mês escolhido no cabeçalho (parcelado encerrado não conta).
- Testado local (API + Expo web, banco temporário). Ainda não publicado.
- **APK v7 pronto** (versionCode 7, com o cartão Gastos fixos no Início): https://expo.dev/artifacts/eas/C8vpEDPCmeowp8m66MOdVkQ-Xo-OQQAdDCcrsnuat8c.apk

## 2026-12-14 — Início mais limpo + gráfico dos fixos sem "Outras"
- Removidos do Início os cartões "Despesas por categoria" e "Receitas x Despesas" (o cartão Gastos fixos é o principal). `GraficoBarras`, `despesasPorCategoria` e `serieMensal` removidos depois (sem uso).
- Rosca dos fixos: uma fatia por conta, sempre com o nome (sem "Outras contas"), ordem por valor; cores = paleta base + 6 extras (`PALETA_FIXOS`), cinza só a partir da 14ª conta. Legenda mostra "<1%" em vez de "0%".
- Motivo do bug: as 7 cores iam para as 7 primeiras contas pelo id, não pelo valor — as maiores caíam em "Outras".
- versionCode 8.
- ESLint (`eslint-config-expo`, `npm run lint`) adicionado e no CI (job App: tsc + lint). Avisos antigos corrigidos: `DadosContext` (refs de sync declaradas no topo; troca de usuário limpa o estado na renderização, sem efeito), `extrato` (filtro vindo do link ajustado na renderização), `_layout` (imports no topo). Testado no navegador (sync inicial, extrato filtrado, sair).
- **APK v8 pronto** (versionCode 8, commit 8941dd0 — sem o ESLint/correções de hooks, que entram no próximo): https://expo.dev/artifacts/eas/kf_weWo89epqHJwPY6PpaNe8Wi3hPfOGScXkXbBe-w0.apk
- API: removidas as rotas REST `/categorias` e `/transacoes` (e seus schemas), sem uso pelo app. Ficam `/auth/*`, `/sync` e `/health`. Testes reescritos para usar o `/sync` (10 testes).
- **APK v9 pronto** (versionCode 9, commit d9fe091, com ESLint/correções de hooks): https://expo.dev/artifacts/eas/jC61hmPPSNPyoC1Lb5uqb6pgg7CbGG69W29sZIxb9GM.apk — publicado na Release `v1.0.9`.

## 2026-12-15 — Saldo que passa de mês, receitas em partes, calendário, esqueci a senha
- Início: "Saldo disponível" = sobra dos meses anteriores + resultado do mês (`totaisDoMes` → `anterior`, `saldoMes`, `saldo`). Receitas/Despesas continuam só do mês. Extrato usa o mesmo saldo.
- Fixos: receita nova pode ser "Em partes" (2–4 partes, cada uma vira um fixo "Nome (nª parte)" com dia/valor próprios). Receitas ganharam a caixinha "Recebida este mês" (reusa `pago_mes`). Cartão mostra "Falta receber este mês" + barra + "X de Y recebidas"; Início mostra "Recebidas este mês".
- Calendário próprio (`components/CampoData.tsx`, sem dependência) em transação, dívida e fixo (fixo: data do próximo lançamento, mínimo hoje; mantém o dia 31 se a data não mudar).
- Esqueci a senha: `POST /auth/esqueci-senha` (código de 6 dígitos, hash, 15 min, resposta igual exista ou não a conta) e `POST /auth/redefinir-senha` (5 erros invalidam o código; troca a senha e já devolve a sessão). Tabela `codigos_senha` (migração `e7b2c4d9f501`). Limites: 3 códigos/e-mail/h, 10 pedidos e 20 tentativas/IP/h. Envio por SMTP (`app/email.py`); sem SMTP em desenvolvimento o código aparece no terminal da API.
  - Produção precisa de: `SMTP_HOST`, `SMTP_PORT` (465), `SMTP_USUARIO`, `SMTP_SENHA` (Gmail: senha de app), opcional `EMAIL_REMETENTE`. Sem isso, o pedido de código responde 503.
- App: tela de login com "Esqueci minha senha" (`components/RecuperarSenha.tsx`), senha com mostrar/ocultar (`CampoSenha`).
- Testado local (API + Expo web, banco temporário). 12 testes da API. Ainda não publicado.
- Cabeçalho: tirado o texto "Sincronizado"; fica só a nuvem (certinho = tudo salvo na nuvem; nuvem com ponto laranja = alteração só no aparelho; cortada = sem internet). Aparece também nas telas com voltar. Toque = salvar agora.
- Envio automático ao reconectar: `expo-network` (addNetworkStateListener) no APK — quando a internet volta, sincroniza em 1,5 s. Web continua pelo evento `online`. Já existia: ao abrir/voltar ao app, a cada 30 s e 0,8 s após cada alteração. Precisa de APK novo (módulo nativo). Com o app fechado não sincroniza (envia ao abrir).
- Publicado (commit d22dad6): API e PWA na Vercel verificados (/health 200, /auth/esqueci-senha 202, PWA com o código novo). versionCode 10 no app.json; build do APK v10 cancelado a pedido (versionCode 10 continua livre para o próximo).
