# 💰 Controle de Finanças

[![CI](https://github.com/caike7735-sys/controle-financas/actions/workflows/ci.yml/badge.svg)](https://github.com/caike7735-sys/controle-financas/actions/workflows/ci.yml)
[![Licença: MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue.svg)](LICENSE)

Aplicativo de finanças pessoais **multiplataforma** (Android + iPhone/web) com **funcionamento offline** e sincronização automática na nuvem.

Um único código em React Native gera o **APK para Android** e o **PWA para iPhone**. Cada usuário tem login próprio e só vê os próprios dados.

---

## 📸 Telas

| Início | Extrato | Contas e receitas fixas — despesas |
|:---:|:---:|:---:|
| <img src="docs/prints/inicio.png" width="230" alt="Início: saldo e fixos do mês"> | <img src="docs/prints/extrato.png" width="230" alt="Extrato"> | <img src="docs/prints/fixos-despesas.png" width="230" alt="Contas e receitas fixas: despesas"> |
| **Contas e receitas fixas — receitas** | **Receita em partes** | **Calendário** |
| <img src="docs/prints/fixos-receitas.png" width="230" alt="Contas e receitas fixas: receitas"> | <img src="docs/prints/receita-em-partes.png" width="230" alt="Receita fixa em partes"> | <img src="docs/prints/calendario.png" width="230" alt="Calendário para escolher a data"> |
| **Dívidas** | **Cofres** | **Esqueci a senha** |
| <img src="docs/prints/dividas.png" width="230" alt="Dívidas"> | <img src="docs/prints/cofres.png" width="230" alt="Cofres"> | <img src="docs/prints/esqueci-senha.png" width="230" alt="Recuperação de senha"> |
| **Categorias com avatar** | **Exportar para planilha** | |
| <img src="docs/prints/categorias.png" width="230" alt="Categorias: avatares, editar e excluir"> | <img src="docs/prints/exportar.png" width="230" alt="Tela Mais: exportar para planilha"> | |

<sub>Dados fictícios de demonstração.</sub>

## ✨ Funcionalidades

- **Início:** saldo disponível, previsão de quanto **vai sobrar ou faltar** no fim do mês, receitas e despesas extras, quanto falta receber e pagar das fixas ("5/6 pagas") e gráfico de rosca por **categoria**, que alterna entre despesas e receitas (toque numa categoria para ver as contas dela).
- **Virada do mês automática:** o saldo que sobrou, ou faltou, passa para o mês seguinte, e o que ficou **sem pagar ou receber** vai junto, marcado como atrasado.
- **Extrato:** lançamentos agrupados por dia, com filtro de receitas e despesas e caixinha para marcar as despesas extras como pagas (só então descontam do saldo).
- **Contas e receitas fixas** em duas abas, **Despesas** e **Receitas**, que se repetem todo mês:
  - cada aba mostra o total do mês, quanto **falta pagar/receber**, "X de Y" e barra de progresso;
  - caixinha para **marcar como paga/recebida**: a conta paga é descontada do saldo; a receita recebida entra nele (desmarcar desfaz);
  - conta que só começa no mês seguinte fica separada, fora das somas do mês;
  - **controle de parcelas** ("Parcela 4 de 10"), que encerra sozinho após a última;
  - **receita em partes** (ex.: salário com adiantamento + restante), cada parte com dia e valor próprios;
  - **avatar** (emoji) ao lado da descrição; categoria opcional.
- **Calendário** próprio para escolher datas.
- **Dívidas:** quem te deve e a quem você deve, com saldo por pessoa.
- **Cofres:** dinheiro guardado com meta e barra de progresso.
- **Categorias** com **avatar** (emoji escolhido numa grade), botões de **editar** e **excluir** e cores acessíveis (paleta validada para daltonismo). O avatar aparece também na escolha da categoria ao lançar uma transação ou gasto fixo.
- **Exportar para planilha** (CSV): o mês atual ou tudo, para Excel ou Google Planilhas, até sem internet.
- **Tema escuro e claro.**
- **Offline-first:** tudo funciona sem internet e sincroniza quando a conexão volta.
- **Esqueci a senha:** código de 6 dígitos enviado por e-mail.

## 🛠️ Tecnologias

| Camada | Tecnologias |
|---|---|
| **App** | React Native 0.88, Expo SDK 58, TypeScript, Expo Router, react-native-svg |
| **Web/PWA** | Expo Web, Service Worker próprio (abre offline desde a 1ª visita) |
| **API** | Python, FastAPI, SQLAlchemy 2, Pydantic, Alembic |
| **Banco** | Turso (libSQL) em produção, SQLite em desenvolvimento |
| **Segurança** | JWT, senhas com Argon2, limite de tentativas de login, CORS restrito |
| **Deploy** | Vercel (API serverless + PWA, só publica se os testes passarem), EAS Build (APK) |
| **Qualidade** | testes da API (pytest) e das regras do app (Node), TypeScript, ESLint e Prettier; CI no GitHub Actions |

## 🏗️ Arquitetura

```
┌──────────────────────┐        POST /sync        ┌──────────────────────┐
│  App (Android / PWA) │  ─────────────────────▶  │   API FastAPI        │
│  dados no aparelho   │  ◀─────────────────────  │   (Vercel)           │
│  + fila de pendentes │     alterações novas     └──────────┬───────────┘
└──────────────────────┘                                     │
                                                  ┌──────────▼───────────┐
                                                  │  Turso (libSQL)      │
                                                  └──────────────────────┘
```

- Os registros usam **UUID gerado no aparelho**, então podem ser criados offline.
- A sincronização é **incremental** (contador de versão por usuário), com **exclusão lógica**.
- Em conflito, vence a alteração mais recente, pela **hora do servidor**: o app corrige o relógio do aparelho a cada sincronização.

## 💡 Problemas resolvidos

| Problema | Solução |
|---|---|
| Usar sem internet e em mais de um aparelho | Tudo é salvo primeiro no aparelho; uma fila guarda as alterações e envia quando a conexão volta |
| Dois aparelhos lançarem a mesma conta do mês | ID determinístico (UUID v5 do mês + conta): os dois geram o mesmo registro, sem duplicar |
| Dois aparelhos sincronizarem no mesmo instante e um não receber os dados do outro | O próprio banco soma a versão antes de gravar; um teste com chamadas simultâneas garante que nada se perde |
| Celular com a hora errada vencer um conflito | O app mede a diferença para a hora do servidor e corrige; a API não aceita hora no futuro |
| APK antigo apagar campos que não conhece | A API só altera os campos opcionais que o app enviou |
| Publicar uma versão com erro | A Vercel só coloca a versão nova no ar depois que os testes do GitHub Actions passam |
| Erros que só aparecem com meses de uso | Um teste simula um ano inteiro, dia a dia, em dois celulares, e confere o saldo todo mês |
| Erros de arredondamento em dinheiro | As somas do app são feitas em centavos inteiros |

## 📁 Estrutura

```
app/                  App React Native (Expo)
  src/app/            Telas (rotas do Expo Router)
  src/components/     Componentes visuais e gráficos
  src/contexts/       Autenticação, dados offline/sync e mês selecionado
  src/lib/            Regras: parcelas, dívidas, cofres, formatação, API
  tests/              Testes do saldo, da sincronização e da planilha; simulação de 12 meses
  public/             PWA: index.html, manifest e service worker
backend/              API FastAPI
  app/routers/        auth (login, cadastro, senha) e sync (sincronização)
  migrations/         Migrações Alembic
  tests/              Testes automatizados
```

## 🚀 Como rodar localmente

**API**
```bash
cd backend
python -m venv .venv
.venv\Scripts\pip install -r requirements-dev.txt
.venv\Scripts\python run.py          # http://127.0.0.1:8000/docs
.venv\Scripts\python -m pytest       # testes
```

**App**
```bash
cd app
npm install
npx expo start                       # Expo Go (Android) ou "w" para web
npm test                             # testes das regras do app
npm run format                       # padroniza a formatação (Prettier)
```

Para apontar o app para outra API, copie `app/.env.example` para `app/.env`.

## 📲 Experimente

- **Web/iPhone (PWA):** https://controle-financas-gules.vercel.app — no iPhone, abra no Safari e use *Compartilhar → Adicionar à Tela de Início*.
- **Android:** baixe o APK em **https://controle-financas-gules.vercel.app/baixar/controle-financas.apk** (sempre a versão mais nova) ou na página de [Releases](https://github.com/caike7735-sys/controle-financas/releases).

## 📄 Licença

[MIT](LICENSE)
