# 💰 Controle de Finanças

[![CI](https://github.com/caike7735-sys/controle-financas/actions/workflows/ci.yml/badge.svg)](https://github.com/caike7735-sys/controle-financas/actions/workflows/ci.yml)
[![Licença: MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue.svg)](LICENSE)

Aplicativo de finanças pessoais **multiplataforma** (Android + iPhone/web) com **funcionamento offline** e sincronização automática na nuvem.

Um único código em React Native gera o **APK para Android** e o **PWA para iPhone**. Cada usuário tem login próprio e só vê os próprios dados.

---

## 📸 Telas

| Início | Gastos fixos no Início | Gastos fixos |
|:---:|:---:|:---:|
| <img src="docs/prints/inicio.png" width="230" alt="Início"> | <img src="docs/prints/inicio-fixos.png" width="230" alt="Gráfico dos gastos fixos no Início"> | <img src="docs/prints/fixos.png" width="230" alt="Gastos fixos"> |
| **Extrato** | **Dívidas** | **Cofres** |
| <img src="docs/prints/extrato.png" width="230" alt="Extrato"> | <img src="docs/prints/dividas.png" width="230" alt="Dívidas"> | <img src="docs/prints/cofres.png" width="230" alt="Cofres"> |

<sub>Dados fictícios de demonstração.</sub>

## ✨ Funcionalidades

- **Painel do mês:** saldo, receitas e despesas do mês, gastos fixos com gráfico de rosca por conta (sobra após os fixos e contas pagas) e últimas transações.
- **Extrato:** lançamentos agrupados por dia, com filtro de receitas e despesas.
- **Gastos fixos:** contas e assinaturas lançadas automaticamente todo mês, com:
  - botão para **marcar como paga** no mês e contador "Pagas: X de Y";
  - **controle de parcelas** ("Parcela 4 de 10"), que encerra sozinho após a última.
- **Dívidas:** quem te deve e a quem você deve, com saldo por pessoa.
- **Cofres:** dinheiro guardado com meta e barra de progresso.
- **Categorias** com cores acessíveis (paleta validada para daltonismo).
- **Tema escuro e claro.**
- **Offline-first:** tudo funciona sem internet e sincroniza quando a conexão volta.

## 🛠️ Tecnologias

| Camada | Tecnologias |
|---|---|
| **App** | React Native 0.88, Expo SDK 58, TypeScript, Expo Router, react-native-svg |
| **Web/PWA** | Expo Web, Service Worker próprio (abre offline desde a 1ª visita) |
| **API** | Python, FastAPI, SQLAlchemy 2, Pydantic, Alembic |
| **Banco** | Turso (libSQL) em produção, SQLite em desenvolvimento |
| **Segurança** | JWT, senhas com Argon2, limite de tentativas de login, CORS restrito |
| **Deploy** | Vercel (API serverless + PWA), EAS Build (APK) |
| **Testes** | pytest, TypeScript (CI no GitHub Actions) |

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
- Em conflito, vence a alteração mais recente.

## 📁 Estrutura

```
app/                  App React Native (Expo)
  src/app/            Telas (rotas do Expo Router)
  src/components/     Componentes visuais e gráficos
  src/contexts/       Autenticação, dados offline/sync e mês selecionado
  src/lib/            Regras: parcelas, dívidas, cofres, formatação, API
  public/             PWA: index.html, manifest e service worker
backend/              API FastAPI
  app/routers/        auth, sync, categorias, transações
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
```

Para apontar o app para outra API, copie `app/.env.example` para `app/.env`.

## 📲 Experimente

- **Web/iPhone (PWA):** https://controle-financas-gules.vercel.app — no iPhone, abra no Safari e use *Compartilhar → Adicionar à Tela de Início*.
- **Android:** baixe o APK na página de [Releases](https://github.com/caike7735-sys/controle-financas/releases).

## 📄 Licença

[MIT](LICENSE)
