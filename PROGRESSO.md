# PROGRESSO — Controle de Finanças

App de finanças pessoais **offline-first** (dados no aparelho + sincronização). Um só código em React Native (Expo):
**Android** pelo APK e **iPhone** pela PWA. Cada pessoa tem login próprio e só vê os próprios dados.

## 1. Situação atual (2027-01-01)

| Item | Situação |
|---|---|
| PWA | https://controle-financas-gules.vercel.app |
| API | https://controle-financas-api.vercel.app (banco Turso) |
| Repositório | github.com/caike7735-sys/controle-financas (público, MIT) |
| Última Release do APK | v17 (`v1.0.17`) |
| `versionCode` no código | 17 |

**Pendências**
- Testar o APK v17 no celular, principalmente **Mais → Exportar para planilha**.
- Testar no iPhone se o flash branco da abertura sumiu.

## 2. Regras do app

**Palavras usadas no app**
- **Fixas:** contas e receitas que se repetem todo mês (tela Contas e receitas fixas).
- **Extras:** o que é lançado à parte, pelo botão Lançar.

**Saldo** (`app/src/lib/assinaturas.ts`, `resumos.ts` e `estado.ts`)

Saldo disponível = saldo dos meses anteriores + receitas − despesas **pagas**. Pode ficar negativo.

| Situação | Saldo |
|---|---|
| Conta fixa ou despesa extra sem marcar | não muda |
| Conta fixa ou despesa extra marcada como paga | desconta |
| Receita fixa ainda não recebida | não muda |
| Receita fixa marcada como recebida | soma |
| Receita extra | soma na hora |

- Desmarcar a caixinha desfaz tudo. A caixinha da fixa fica em `pago_mes`; a do lançamento, em `transacoes.paga`.
- **Onde marcar:** fixas em Contas e receitas fixas; despesas extras no Extrato.
- **Saldo previsto** ("Vai sobrar"/"Vai faltar") = saldo depois de receber e pagar tudo do mês.

**Virada do mês** (`lancarAssinaturas`, em `estado.ts`; testada em `app/tests/`)
- O saldo do mês, positivo ou negativo, passa para o seguinte só depois da virada.
- O que ficou em aberto (fixa ou extra) passa para o mês atual, com data no dia 1º, e desconta no mês em que for pago. O que foi pago fica no mês em que foi pago.
- Rótulo: "ATRASADA DO MÊS ANTERIOR" ou, se for mais antiga, "ATRASADA DE NOV/2026". O mês original fica no fim da descrição ("· atrasada de dez/2026").
- Vale a partir de 2026-12 (`INICIO_ATRASOS`); as despesas de antes contam como pagas (`despesaEmAberto`).

**Fixas**
- Fixo que só vence no mês seguinte (cadastrado depois do dia dele) aparece como "Começa em…", sem caixinha, e fica fora da previsão, do "falta pagar" e do "X de Y" (`contaNoMes`).
- Cada fixo gera um lançamento por mês, com ID = UUID v5(fixo, mês): não duplica entre aparelhos.
- Excluir uma receita fixa apaga também o que não foi recebido (senão contaria como receita extra no saldo).
- Parcelados: `parcelas` e `parcela_inicio`. Receita "Em partes": 2 a 4 fixos "Nome (nª parte)".
- `ativa` (antigo "Pausado") continua no banco por causa dos APKs antigos; salvar um fixo pausado o reativa.
- Na tela, a área se chama **Contas e receitas fixas** (no código: `fixos`/`assinaturas`); as regras ficam em "Como funciona?".
- Na web o `hitSlop` não vale: área de toque pequena precisa de tamanho real (44×44).

**Outras telas**
- **Início, cartão roxo:** saldo, previsão do mês, "Receitas extras" e "Despesas extras" (só as não pagas); o toque abre o Extrato filtrado. "Lançar" cria uma transação.
- **Início, cartão das fixas:** "A receber" e "A pagar" mostram quanto falta no mês e o contador "5/6" (inclui as atrasadas); o toque abre a aba certa. O gráfico alterna entre Despesas e Receitas; o centro ("Todo mês") soma todas as fixas, até as que só começam no mês seguinte. "Novo fixo" cria uma conta ou receita fixa.
- **Extrato:** filtro Todas/Despesas/Receitas, agrupado por dia. O filtro Despesas mostra só as extras. Em Todas, as fixas pagas ficam no fim, em "Contas fixas pagas neste mês". Receita fixa não recebida não aparece; apagar do Extrato uma recebida desmarca a caixinha.
- **Dívidas** (`lib/dividas.ts`): saldo por pessoa. **Cofres** (`lib/cofres.ts`): guardar/retirar, meta opcional.
- **Mais → Exportar para planilha** (`lib/exportar.ts`): CSV com `;`, vírgula decimal e marca UTF-8 (Excel em português). Celular compartilha, computador baixa (`lib/compartilhar.ts` e `.web.ts`). No Android precisa de APK v17 ou mais novo.
- **Categorias:** avatar em emoji (`components/AvatarCategoria.tsx`), editar e excluir (toque duplo).
- **Esqueci a senha:** código de 6 dígitos por e-mail (15 min, 5 erros invalidam). Falha no envio responde igual para qualquer e-mail (não revela quem tem conta). Limites por hora: 3 códigos por e-mail, 10 pedidos e 20 tentativas por IP.

## 3. Arquitetura

**App** (`app/`): Expo SDK 58, React Native 0.88, TypeScript, Expo Router
- `src/app/` telas · `src/components/` visuais · `src/contexts/` login, dados e mês · `src/lib/` regras · `tests/` testes das regras (Node puro, sem dependências; `preparar.mjs` troca o que é do React Native; `doze-meses.test.ts` simula um ano em dois celulares).
- `DadosContext`: AsyncStorage (`dados:<usuarioId>`) + fila de pendentes. Sincroniza ao abrir/voltar, a cada 30 s, 0,8 s após alterar e ao reconectar.
- Token: SecureStore (Android) / localStorage (web).
- `EXPO_PUBLIC_API_URL` em `app/.env` (hoje aponta para produção); sem ela, API local na porta 8000.
- Abertura: carteira em degradê, fundo `#0A0D24`, até a primeira tela ficar pronta (`lib/abertura.ts`). APK: `assets/splash-icon.png` (só muda com APK novo). PWA: `#abertura` no `public/index.html` e `public/abertura/` (iPhone).
- PWA: `public/sw.js` abre a página salva primeiro; versão nova aparece na abertura seguinte. `scripts/gerar-sw.js` versiona o cache.

**API** (`backend/`): FastAPI, SQLAlchemy 2, Alembic (Python 3.14 local, 3.13 na Vercel)
- Rotas: `/auth/{registrar,login,esqueci-senha,redefinir-senha}`, `POST /sync`, `/health`.
- Sync: vence o `modificado_em` mais recente (hora do servidor: a resposta traz `agora`, o app guarda o `desvio` do relógio e a API trata hora futura como agora); exclusão lógica; `versao` por usuário; `reset=true` recarrega tudo.
- O lançamento automático das fixas avança `modificado_em` só 1 ms: a caixinha marcada em outro aparelho sempre vence.
- Caixinha da fixa: se `pago_mes` e o lançamento do mês (`paga`) discordam, vale o lançamento (`conferirCaixinha`). Assim, editar o fixo em outro aparelho não marca nem desmarca nada.
- "Hoje" e o mês atual (`dataIso`) também seguem a hora do servidor.
- O token leva uma marca da senha (`pwd`): trocar a senha desconecta os outros aparelhos. Token antigo, sem a marca, vale até expirar.
- `versao` é somada pelo próprio banco (UPDATE antes de ler): dois aparelhos juntos nunca recebem a mesma. Sync sem novidade faz só 2 consultas.
- `REVISAO` (`estado.ts`): aumentar faz cada aparelho baixar tudo de novo uma vez.
- Descrição acima de 200 letras é cortada, não recusada (recusar travaria o envio inteiro).
- Falha ao ler o aparelho mostra "Tentar de novo" e não grava por cima; falha ao gravar mostra um aviso na nuvem do cabeçalho.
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

- **Push no `main`** → GitHub Actions roda `API (pytest)` e `App (TypeScript + ESLint)` (que também confere a formatação e roda os testes do app); a Vercel gera a versão nova, mas **só a coloca no ar se os dois passarem** (Deployment Checks nos dois projetos). Os checks usam o nome do job: se renomear um job no `ci.yml`, atualizar na Vercel.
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
| Testes do app | `cd app && npm test` |
| Verificar o app | `cd app && npx tsc --noEmit && npm run lint && npm run format:check` |
| Formatar | `cd app && npm run format` |
| Gerar o APK | `cd app && npx eas-cli@latest build -p android --profile preview` |

Sem SMTP, em desenvolvimento, o código de senha aparece no terminal da API.

## 6. Versões do APK

Os arquivos ficam nas [Releases](https://github.com/caike7735-sys/controle-financas/releases).

| Versão | Commit | Novidades |
|---|---|---|
| v17 | `ef84f98` | Exportar para planilha, nova regra do saldo, Início simplificado, sincronização pela hora do servidor |
| v16 | `ea5d971` | Caixinhas mexem no saldo, atrasadas passam de mês, saldo previsto, telas mais limpas |
| v14 | `ac09dfb` | Nova tela de abertura (aprovada no Android) |
| v13 | `d56c5b2` | Gráfico por categoria, avatar nos fixos, sem "Pausado", 66 avatares |
| v12 | `501f0b0` | Avatar nas categorias, botões editar/excluir |
| v11 | `69902b8` | "+" no cartão de saldo, "+" flutuante abre gasto fixo |
| v10 | `c04e87d` | – |
| v9 | `d9fe091` | – |

Também há Releases da v6 e da v7.
