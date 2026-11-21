# 🤖 OmniPulse Studio — AI Agent & Developer Guidelines (AGENTS.md)

This file sets the governing operating rules, architecture standards, and execution constraints for any AI agent or engineer working on **OmniPulse Studio**.

---

## 1. Operating Rules & Core Principles (STRICT)

1. **Step-by-Step Execution**:
   - NEVER execute or propose multiple complex implementation phases in a single turn.
   - Always do one task at a time, verify it, and obtain explicit user confirmation before proceeding to the next step.

2. **Explain File & Lines**:
   - Every file created or edited must be clearly documented with file path links and a breakdown of what the code does (line-by-line or section-by-section) in simple, accessible language.

3. **No Shortcuts or Placeholders**:
   - All TypeScript code must be production-grade, strictly typed, and complete (no `TODO`, no pseudo-code, no `any` abuse).

4. **Zero-Blind-Write AI Governance**:
   - Any AI capability modifying database records MUST run inside an uncommitted transaction dry-run and require visual diff confirmation (Red = Old, Green = New) before committing.

5. **Resource Efficiency**:
   - 100% free and open-source tech stack. Local AI (Ollama at `localhost:11434`), native OS keychain (`safeStorage`), and native DB streaming.

---

## 2. Architecture & Monorepo Boundaries

```
src/
├── main/       # Electron Main Process (Node.js runtime, native drivers, DB connection pools, safeStorage)
├── preload/    # Electron Preload Scripts (Isolated contextBridge IPC API)
└── renderer/   # React 19 UI (Tailwind CSS, Monaco Editor, TanStack Table & Virtual)
```

### IPC Security Boundary Rules:
- The `renderer` must **NEVER** directly access the filesystem, Node.js APIs, or database sockets.
- All database queries and operations must traverse typed IPC channels via `contextBridge.exposeInMainWorld('api', {...})`.

---

## 3. Technology Stack Specification

- **Runtime**: Electron 34+ with TypeScript
- **Frontend**: React 19, Tailwind CSS v4, Lucide React, shadcn/ui
- **SQL Editor**: Monaco Editor (`@monaco-editor/react`)
- **Data Table**: TanStack Table v8 + TanStack Virtual (100k+ rows virtualized rendering)
- **Database Drivers (Pluggable Strategy Pattern)**:
  - SQLite: `better-sqlite3`
  - PostgreSQL: `pg` + `pg-query-stream`
  - MySQL: `mysql2/promise`
  - Redis: `ioredis`
  - MongoDB: `mongodb`
- **Local AI**: Ollama (`localhost:11434`) with streaming token response

---

## 4. Key Workflows & Commands

```bash
# Start development server with Hot Module Reloading & Electron window
npm run dev

# Typecheck and build application
npm run build
```
