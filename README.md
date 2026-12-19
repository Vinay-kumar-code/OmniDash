# 🔮 OmniDash AI — Universal Visual Intelligence & Research Dashboard

**OmniDash AI** is a full-stack, data-driven visual intelligence platform that conducts deep research and dynamically renders interactive dashboards for **any topic**—spanning Science, Technology, Agriculture, History, Finance, Medicine, and Engineering.

Powered by Next.js 16 (App Router), TypeScript, Tailwind CSS, SQLite, and OpenRouter LLMs, it renders structured research with a deterministic visual engine. Verify any important claims against the linked sources.

---

## ✨ Features

- 🌐 **Universal Knowledge Coverage**: Research and generate structured intelligence on any subject (e.g., Quantum Computing, Tomato Cultivation, CRISPR, Roman Republic, Stock Valuation, Nuclear Fusion).
- 🛡️ **Deterministic Visual Engine**:
  - Multi-stage HTML parser that strips reasoning traces (`<think>...</think>`) and conversational preambles.
  - Responsive dashboards rendered from structured research, with a web-only research fallback when no document is attached.
- 📄 **Document-Grounded Research**: Upload reference PDF (`unpdf`) or Word DOCX (`mammoth`) documents to contextualize topic research with personal or domain-specific data.
- 🔒 **Server-side API Key Storage & Masking**:
  - API keys are stored server-side in SQLite and are never exposed in client bundles.
  - Settings UI returns masked keys (`sk-or-v1-••••••••42b1`).
  - Dashboard output is sanitized with `DOMPurify` before it is saved and displayed.
- ⚙️ **In-App Dynamic Model Configuration**: Seamlessly switch between free models (e.g. `meta-llama/llama-3.3-70b-instruct:free`, `deepseek/deepseek-r1:free`) and premium models (`anthropic/claude-3.5-sonnet`) directly within the app without restarting the server.
- 🌓 **Synchronized Light & Dark Mode**: Native theme switching synchronized between the main application and nested dashboard iframe containers.

---

## 🛠 Tech Stack

| Layer | Technology |
|---|---|
| **Framework** | [Next.js 16 (App Router)](https://nextjs.org/) |
| **Language** | [TypeScript](https://www.typescriptlang.org/) |
| **Styling** | [Tailwind CSS v4](https://tailwindcss.com/) & CSS Variables |
| **Database** | [SQLite3 (`better-sqlite3`)](https://github.com/WiseLibs/better-sqlite3) with WAL Mode |
| **AI LLM API** | [OpenRouter API](https://openrouter.ai/) (Multi-model compatibility) |
| **Document Parsing** | `unpdf` (PDF) & `mammoth` (DOCX) |
| **Sanitization** | `isomorphic-dompurify` |
| **Theme** | `next-themes` |
| **Icons** | `lucide-react` |

---

## 📁 Repository Structure

```text
OmniDash/
├── app/
│   ├── api/
│   │   ├── dashboard/generate/  # Resilient HTML dashboard generator
│   │   ├── research/            # Universal topic intelligence pipeline
│   │   ├── settings/            # Masked API key & model settings route
│   │   ├── topics/              # Discoveries index route
│   │   └── upload/              # Document parser API (PDF / DOCX)
│   ├── browse/                  # Topic directory & historical discoveries
│   ├── dashboard/[slug]/        # Rendered dashboard route
│   ├── globals.css              # Design system tokens & dark mode
│   ├── layout.tsx               # Root layout & providers
│   └── page.tsx                 # Universal search & category pills
├── components/
│   ├── DashboardFrame.tsx       # Theme-synchronized iframe container
│   ├── FileUpload.tsx           # Context document upload component
│   ├── Navbar.tsx               # Header branding, browse, & settings
│   ├── SearchBox.tsx            # Universal topic search input
│   ├── SettingsModal.tsx        # Masked API key & model settings modal
│   └── ThemeProvider.tsx        # Theme context provider
├── lib/
│   ├── dashboardTemplate.ts     # Deterministic visual dashboard engine
│   ├── db.ts                    # SQLite database connection & schema
│   └── settings.ts              # SQLite settings persistence
├── .env.example                 # Environment blueprint
├── .gitignore                   # Strict security ignore rules
├── next.config.ts               # Turbopack configuration
└── package.json                 # Project dependencies & scripts
```

---

## 🚀 Quick Start Guide

### Prerequisites
- **Node.js**: Node 22.18 or newer
- **Package Manager**: `npm` (v10+)
- **OpenRouter API Key**: Obtain a key from [openrouter.ai/settings/keys](https://openrouter.ai/settings/keys).

---

### 1. Installation
```bash
git clone https://github.com/YOUR_USERNAME/OmniDash.git
cd OmniDash
npm install
```

---

### 2. Environment Setup
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```

Configure your credentials in `.env.local`:
```env
OPENROUTER_API_KEY=sk-or-v1-YOUR_OPENROUTER_KEY
OPENROUTER_MODEL=meta-llama/llama-3.3-70b-instruct:free
```

> **Note**: You can also configure your API key and model directly inside the running app via the **Settings** button in the top navigation bar.

---

Run this app locally or behind authentication on a trusted network. Dashboard history, uploaded context and settings share one server-side database; the app has no per-user accounts.

When a document is attached, an available research model is required. Web-only fallback does not read uploaded context.

### 3. Run Development Server
```bash
npm run dev
```
Open **[http://localhost:3000](http://localhost:3000)** in your browser.

---

### 4. Production Build
```bash
npm run build
npm run start
```

---

### Regression tests

Run `npm test` to verify topic URL handling against an in-memory SQLite database. Tests do not need provider keys.

---

## 🔒 Security Practices

1. **API Key Isolation**: The API key is stored only in SQLite (`omnidash.db`) or `.env.local` on your local server. Client browsers only see masked representations.
2. **Git Safeguards**: `.gitignore` strictly blocks all `.env*` files, SQLite database files (`*.db`, `*.db-wal`, `*.db-shm`), and build outputs from ever being pushed to version control.
3. **HTML Sanitization**: All incoming HTML is parsed and sanitized by `DOMPurify` before database persistence.

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).
