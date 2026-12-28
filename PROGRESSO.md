# PROGRESSO — Controle de Finanças

## Objetivo
App de finanças pessoais em **React Native (Expo)**, um único código:
- Android → APK via EAS build (instalado pelo arquivo, sem loja).
- iPhone → PWA (Expo web).
- Login próprio por pessoa; ninguém vê os dados do outro.
- **Offline-first**: dados no aparelho + sincronização com a API.

## Status atual (2026-12-28)
- **API:** https://controle-financas-api.vercel.app · **PWA:** https://controle-financas-gules.vercel.app — Vercel, deploy automático a cada push no `main`. Banco: Turso.
- **Repositório público** (MIT): github.com/caike7735-sys/controle-financas. CI no GitHub Actions: API (pytest) e App (tsc + lint).
- **Último APK:** v14 (versionCode 14) na Release `v1.0.14`. Próximo build: versionCode 15.

## Arquitetura
- **Backend** (`backend/`): Python 3.14 local / 3.13 na Vercel, FastAPI, SQLAlchemy 2, Alembic.
  - `app/`: `main` (migra ao iniciar: `_migrar`), `config`, `database` (Turso via `TURSO_DATABASE_URL`/`TURSO_AUTH_TOKEN`; sem eles, SQLite `financas.db`), `models`, `schemas`, `security` (JWT + Argon2), `limite` (limite de tentativas no banco), `email` (SMTP), `routers/{auth,sync}`.
  - Rotas: `/auth/registrar`, `/auth/login`, `/auth/me`, `/auth/esqueci-senha`, `/auth/redefinir-senha`, `POST /sync`, `/health`.
  - Sync: IDs UUID gerados no app, `modificado_em` (vence o mais recente), exclusão lógica, `versao` por usuário, `reset=true` = app recarrega tudo. Listas: categorias, transacoes, dividas, assinaturas, cofres, movimentos_cofre (listas novas opcionais → APK antigo continua funcionando).
  - Migrações: `46a38fe7a11f` inicial · `c4c609b3ac8f` dívidas/assinaturas/cofres · `c8631997fa7d` tentativas · `d1f3a9b27c10` pago/parcelas · `e7b2c4d9f501` códigos de senha · `f3a1c7e9b2d4` avatar da categoria (`categorias.icone`) · `a8d2e5f1c3b7` avatar do fixo (`assinaturas.icone`). `icone` só é alterado quando o app envia o campo (APK antigo não apaga).
  - Testes: `cd backend && .venv\Scripts\python -m pytest` (14).
- **App** (`app/`): Expo SDK 58, React Native 0.88, TypeScript, Expo Router (`src/app/`).
  - Abas: Início, Extrato, Dívidas, Cofres, Mais (Gastos fixos e Categorias são abas sem botão).
  - `contexts/DadosContext`: AsyncStorage (`dados:<usuarioId>`), fila de pendentes, sync ao abrir/voltar ao app, a cada 30 s, 0,8 s após alterações e ao reconectar (`expo-network` no APK, evento `online` na web). Token: SecureStore (Android) / localStorage (web).
  - `lib/config.ts`: `EXPO_PUBLIC_API_URL` (`app/.env`, hoje aponta para produção); build final = produção; dev sem .env = API local na porta 8000.
  - Tema escuro padrão (claro em Mais), cores em `components/ui.tsx`; gráficos em react-native-svg.
  - Tela de abertura: mesmo visual nos dois (carteira em degradê, fundo `#0A0D24`) até a primeira tela ficar pronta (`lib/abertura.ts`). APK: plugin `expo-splash-screen` + `assets/splash-icon.png` (só muda com APK novo). PWA: `#abertura` no `public/index.html`; iPhone: `public/abertura/` (uma imagem por tamanho de tela).
  - PWA: `public/` (index.html, manifest, sw.js, ícones); `npm run build:web` = export + `scripts/gerar-sw.js` (cache offline versionado).

## Funcionalidades
- **Início:** saldo disponível = sobra dos meses anteriores + resultado do mês; botão "+" no cartão de saldo abre `/transacao` (receita/despesa do mês); botão flutuante "+" abre `/fixo` (novo gasto fixo); cartão Gastos fixos com rosca (só despesas fixas; uma fatia por categoria, com as contas listadas ao tocar; conta sem categoria = fatia própria com a descrição; `lib/resumos.ts` `resumoFixos`), pagas/recebidas no mês.
- **Extrato:** filtro Todas/Despesas/Receitas, agrupado por dia.
- **Gastos fixos** (`lib/assinaturas.ts`): abas Despesas/Receitas, cada uma com total/mês, quanto falta pagar/receber, "X de Y" e barra; caixinha paga/recebida (`pago_mes`); parcelados (`parcelas`, `parcela_inicio`); receita "Em partes" (2–4 fixos "Nome (nª parte)"); avatar opcional ao lado da descrição (`CampoComAvatar`); categoria opcional. A opção "Pausado" saiu do formulário: salvar um fixo antigo pausado o reativa (`ativa` continua no banco para o APK antigo). O app lança no extrato quando `proximo <= hoje`; ID da transação = UUID v5(assinatura, mês), sem duplicar entre aparelhos.
- **Categorias:** avatar em emoji (`categorias.icone`, até 16 caracteres; `components/AvatarCategoria.tsx`: lista `AVATARES`, botão "Escolher avatar" que abre uma grade), botões Editar (nome + avatar) e Excluir (toque duplo para confirmar). Chips de categoria em transação e fixo mostram o emoji. SQLite local antigo: a coluna foi adicionada à mão (`create_all` não altera tabelas).
- **Dívidas** (`lib/dividas.ts`): movimentos por pessoa, saldo por pessoa.
- **Cofres** (`lib/cofres.ts`): guardar/retirar, meta opcional.
- **Calendário** próprio (`components/CampoData.tsx`) em transação, dívida e fixo.
- **Esqueci a senha:** código de 6 dígitos por e-mail (hash, 15 min, 5 erros invalidam). Limites: 3 códigos/e-mail/h, 10 pedidos e 20 tentativas/IP/h. Sem SMTP em dev o código aparece no terminal da API.

## Produção (Vercel)
- Projetos: `controle-financas-api` (Root Directory `backend`) e `controle-financas` (Root Directory `app`, `app/vercel.json`).
- Variáveis da API: `AMBIENTE=producao` (exige `JWT_SECRET` ≥32, desliga `/docs`), `PERMITIR_CADASTRO`, `CORS_ORIGINS`, `CORS_ORIGIN_REGEX` (domínio do PWA), `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `JWT_SECRET`.
- E-mail de recuperação (configurado): Gmail próprio do app como remetente, `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USUARIO`, `SMTP_SENHA` (senha de app), `EMAIL_REMETENTE` (só o endereço; o nome "Controle de Finanças" é posto pelo código). Sem elas, o envio do código falha (503). Testado em produção em 2026-12-15: o código chegou. Para trocar a senha de app: gerar outra em myaccount.google.com/apppasswords (logado no Gmail do app), atualizar `SMTP_SENHA` na Vercel e republicar a API.

## Comandos
- API local: `cd backend && .venv\Scripts\python run.py` → http://127.0.0.1:8000/docs (`API_HOST=0.0.0.0` para acesso pela rede).
- App local: `cd app && npx expo start` (web: `--web`). Para usar a API local com o `.env` de produção: `EXPO_PUBLIC_API_URL=http://localhost:8000`.
- Verificação: `cd app && npx tsc --noEmit && npm run lint && npm run format:check`.
- Formatação: Prettier (`app/.prettierrc.json`: aspas simples, 120 colunas) → `cd app && npm run format`.
- APK: `cd app && npx eas-cli@latest build -p android --profile preview` (EAS `@caah988/controle-financas`; subir `android.versionCode` a cada versão; publicar também como Release no GitHub com o arquivo **`controle-financas.apk`** (sempre esse nome: o link fixo `/baixar/controle-financas.apk` do PWA redireciona para a última Release; ver `app/vercel.json`).

## Histórico de APKs
- v14 (versionCode 14, commit ac09dfb): https://expo.dev/artifacts/eas/a5x8R9sQT5z3Rh654N_KeyKR4IYcw94s7uyDXJA0yC8.apk — Release `v1.0.14` (nova tela de abertura).
- v13 (versionCode 13, commit d56c5b2): https://expo.dev/artifacts/eas/T3xArQQwklNEW9d97jvFeRnhpuAwryOB5-rFu7nDBbU.apk — Release `v1.0.13` (gráfico por categoria; avatar nos fixos; sem "Pausado"; 66 avatares). Falta testar no celular.
- v12 (versionCode 12, commit 501f0b0): https://expo.dev/artifacts/eas/B8ocEBe-Y2urkjMiFfixudE6wvefmY3JZn8hoEJ-fns.apk — Release `v1.0.12` (avatar nas categorias; botões editar/excluir). Falta testar no celular.
- v11 (versionCode 11, commit 69902b8): https://expo.dev/artifacts/eas/Eq76ZTq8p8IrtbjQALnR6x9gJYR50fizUtCYghbSE5w.apk — Release `v1.0.11` (botão + no cartão de saldo; botão flutuante abre gasto fixo). Instalado e testado no celular em 2026-12-16.
- v10 (versionCode 10, commit c04e87d): https://expo.dev/artifacts/eas/T-AWlKMe1HxREoRhYJDadoyBHHSHGXlEznvDiFPRYOc.apk — Release `v1.0.10`.
- v9 (versionCode 9, commit d9fe091): https://expo.dev/artifacts/eas/jC61hmPPSNPyoC1Lb5uqb6pgg7CbGG69W29sZIxb9GM.apk — Release `v1.0.9`.
- Releases anteriores no GitHub: `v1.0.9`, `v1.0.7`, `v1.0.6`.
