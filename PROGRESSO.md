# PROGRESSO — Controle de Finanças

App de finanças pessoais **offline-first** (dados no aparelho + sincronização). Um só código em React Native (Expo):
**Android** pelo APK e **iPhone** pela PWA. Cada pessoa tem login próprio e só vê os próprios dados.

## 1. Situação atual (2026-12-28)

| Item | Situação |
|---|---|
| PWA | https://controle-financas-gules.vercel.app |
| API | https://controle-financas-api.vercel.app (banco Turso) |
| Repositório | github.com/caike7735-sys/controle-financas (público, MIT) |
| Última Release do APK | v14 (`v1.0.14`) |
| `versionCode` no código | 16 |

**Pendências**
- Testar no iPhone se o flash branco da abertura sumiu.
- Testar o APK v16 no celular e só depois criar a Release `v1.0.16` (a v15 foi só de teste, sem Release).

## 2. Regras do app

**Saldo e gastos fixos** (`app/src/lib/assinaturas.ts`, `resumos.ts` e `contexts/DadosContext.tsx`)

| Situação | Receitas | Despesas | Saldo |
|---|---|---|---|
| Conta fixa venceu e não foi paga | – | entra | não muda |
| Conta fixa marcada como paga | – | sai | desconta |
| Receita fixa ainda não recebida | não entra | – | não muda |
| Receita fixa marcada como recebida | entra | – | soma |
| Lançamento manual (botão Lançar) | entra | entra | muda na hora |

- Desmarcar a caixinha desfaz tudo. A caixinha fica em `pago_mes`; o lançamento, em `transacoes.paga`.
- O que ficou em aberto passa para o mês seguinte (dia 1º, "atrasada de dez/2026") e soma com o novo. Vale a partir de 2026-12 (`INICIO_ATRASOS`).
- **Saldo disponível** = sobra dos meses anteriores + resultado do mês. **Saldo previsto no fim do mês** = saldo depois de receber e pagar tudo.
- Conta paga e receita não recebida não aparecem no Extrato, só em Contas e receitas fixas. Apagar do Extrato uma receita recebida desmarca a caixinha.
- Conta paga antes de receber: o saldo mostra R$ 0,00 em vez de negativo (`saldoVisivel`) enquanto a receita fixa por receber cobrir a diferença; se não cobrir, mostra o negativo. Esse negativo também não aparece nos meses seguintes (`totaisVisiveis`). Embaixo do cartão ficam "Receitas fixas recebidas" (já incluídas em Receitas) e "Despesas fixas pagas" (fora de Despesas).
- Fixo que só vence no mês seguinte (cadastrado depois do dia dele) aparece como "Começa em…", sem caixinha, e fica fora da previsão, do "falta pagar" e do "X de Y" (`contaNoMes`).
- Cada fixo gera um lançamento por mês, com ID = UUID v5(fixo, mês): não duplica entre aparelhos.
- Parcelados: `parcelas` e `parcela_inicio`. Receita "Em partes": 2 a 4 fixos "Nome (nª parte)".
- `ativa` (antigo "Pausado") continua no banco por causa dos APKs antigos; salvar um fixo pausado o reativa.
- Na tela, a área se chama **Contas e receitas fixas** (no código: `fixos`/`assinaturas`); as regras ficam em "Como funciona?".
- Na web o `hitSlop` não vale: área de toque pequena precisa de tamanho real (44×44).

**Outras telas**
- **Início:** "Lançar" (cartão roxo) cria uma transação; "Novo fixo" (flutuante) cria uma conta ou receita fixa; rosca das despesas fixas por categoria.
- **Extrato:** filtro Todas/Despesas/Receitas, agrupado por dia.
- **Dívidas** (`lib/dividas.ts`): saldo por pessoa. **Cofres** (`lib/cofres.ts`): guardar/retirar, meta opcional.
- **Categorias:** avatar em emoji (`components/AvatarCategoria.tsx`), editar e excluir (toque duplo).
- **Esqueci a senha:** código de 6 dígitos por e-mail (15 min, 5 erros invalidam). Limites por hora: 3 códigos por e-mail, 10 pedidos e 20 tentativas por IP.

## 3. Arquitetura

**App** (`app/`): Expo SDK 58, React Native 0.88, TypeScript, Expo Router
- `src/app/` telas · `src/components/` visuais · `src/contexts/` login, dados e mês · `src/lib/` regras.
- `DadosContext`: AsyncStorage (`dados:<usuarioId>`) + fila de pendentes. Sincroniza ao abrir/voltar, a cada 30 s, 0,8 s após alterar e ao reconectar.
- Token: SecureStore (Android) / localStorage (web).
- `EXPO_PUBLIC_API_URL` em `app/.env` (hoje aponta para produção); sem ela, API local na porta 8000.
- Abertura: carteira em degradê, fundo `#0A0D24`, até a primeira tela ficar pronta (`lib/abertura.ts`). APK: `assets/splash-icon.png` (só muda com APK novo). PWA: `#abertura` no `public/index.html` e `public/abertura/` (iPhone).
- PWA: `public/sw.js` abre a página salva primeiro; versão nova aparece na abertura seguinte. `scripts/gerar-sw.js` versiona o cache.

**API** (`backend/`): FastAPI, SQLAlchemy 2, Alembic (Python 3.14 local, 3.13 na Vercel)
- Rotas: `/auth/{registrar,login,me,esqueci-senha,redefinir-senha}`, `POST /sync`, `/health`.
- Sync: vence o `modificado_em` mais recente; exclusão lógica; `versao` por usuário; `reset=true` recarrega tudo.
- Campo ou lista que o APK antigo não envia nunca é apagado (`icone`, `paga`).
- As migrações rodam sozinhas quando a API inicia em produção. No SQLite local, coluna nova é adicionada à mão (`create_all` não altera tabelas).

| Migração | O que fez |
|---|---|
| `46a38fe7a11f` | inicial |
| `c4c609b3ac8f` | dívidas, assinaturas e cofres |
| `c8631997fa7d` | tentativas (limites) |
| `d1f3a9b27c10` | pago e parcelas |
| `e7b2c4d9f501` | códigos de senha |
| `f3a1c7e9b2d4` | avatar da categoria |
| `a8d2e5f1c3b7` | avatar do fixo |
| `b4e8c1d7a205` | `transacoes.paga` |

## 4. Publicação

- **Push no `main`** → GitHub Actions roda `API (pytest)` e `App (TypeScript + ESLint)`; a Vercel gera a versão nova, mas **só a coloca no ar se os dois passarem** (Deployment Checks nos dois projetos). Os checks usam o nome do job: se renomear um job no `ci.yml`, atualizar na Vercel.
- Mudou API e app juntos: publicar a API primeiro, confirmar e depois o app.
- Projetos na Vercel: `controle-financas-api` (raiz `backend`) e `controle-financas` (raiz `app`).
- **Variáveis da API:** `AMBIENTE=producao` (exige `JWT_SECRET` com 32+ caracteres e desliga `/docs`), `JWT_SECRET`, `PERMITIR_CADASTRO`, `CORS_ORIGINS`, `CORS_ORIGIN_REGEX`, `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`.
- **E-mail (Gmail do app):** `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USUARIO`, `SMTP_SENHA` (senha de app), `EMAIL_REMETENTE`. Sem elas, o envio do código falha (503). Para trocar a senha: gerar em myaccount.google.com/apppasswords, atualizar `SMTP_SENHA` e republicar a API.
- **APK:** subir `android.versionCode`, gerar no EAS (`@caah988/controle-financas`), testar no celular e criar a Release com o arquivo **`controle-financas.apk`** (sempre esse nome: o link `/baixar/controle-financas.apk` aponta para a última Release).

## 5. Comandos

| Para | Comando |
|---|---|
| API local | `cd backend && .venv\Scripts\python run.py` |
| Testes da API | `cd backend && .venv\Scripts\python -m pytest` |
| App local | `cd app && npx expo start` (web: `--web`) |
| App local com a API local | definir `EXPO_PUBLIC_API_URL=http://localhost:8000` |
| Verificar o app | `cd app && npx tsc --noEmit && npm run lint && npm run format:check` |
| Formatar | `cd app && npm run format` |
| Gerar o APK | `cd app && npx eas-cli@latest build -p android --profile preview` |

Sem SMTP, em desenvolvimento, o código de senha aparece no terminal da API.

## 6. Versões do APK

Os arquivos ficam nas [Releases](https://github.com/caike7735-sys/controle-financas/releases).

| Versão | Commit | Novidades |
|---|---|---|
| v16 | em teste | Caixinhas mexem no saldo, atrasadas passam de mês, saldo previsto, telas mais limpas |
| v14 | `ac09dfb` | Nova tela de abertura (aprovada no Android) |
| v13 | `d56c5b2` | Gráfico por categoria, avatar nos fixos, sem "Pausado", 66 avatares |
| v12 | `501f0b0` | Avatar nas categorias, botões editar/excluir |
| v11 | `69902b8` | "+" no cartão de saldo, "+" flutuante abre gasto fixo |
| v10 | `c04e87d` | – |
| v9 | `d9fe091` | – |

Também há Releases da v6 e da v7.
