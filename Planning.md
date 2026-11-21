# 🚀 OmniPulse Studio — Project Master Plan & Roadmap

> **Project Concept**: A high-performance, open-source desktop database client for PostgreSQL, MySQL, MongoDB, SQLite, and Redis with a zero-blind-write AI safety protocol.

---

## 1. Executive Summary & Objective

OmniPulse Studio is designed to address key pain points in existing database clients:
1. **Memory Inefficiency**: Crashing on loading or exporting multi-gigabyte queries.
2. **AI Safety Hazard**: AI tools executing accidental destructive queries (`DROP`, `DELETE` without `WHERE`).
3. **Bloated / Dated UIs**: Outdated desktop interfaces with sluggish rendering.

### Our Solution
- **Streaming-first engine**: Queries and exports pipe data in chunks, keeping RAM usage low.
- **Zero-Blind-Write AI**: Dry-run simulation of any AI query + visual side-by-side diff (Old Row vs New Row) requiring user cryptographic approval.
- **Modern Responsive Desktop UI**: React 19, Tailwind CSS, Monaco Editor, and TanStack Virtual rendering.

---

## 2. Technology Stack & Justification

| Layer | Technology | Purpose & Why Chosen | Cost |
| :--- | :--- | :--- | :--- |
| **Desktop Runtime** | Electron (v34+) + TypeScript | Cross-platform desktop shell with full Node.js access for native OS I/O, streams, and keychain. | Free & Open Source |
| **Frontend Framework** | React 19 + TypeScript | High performance, component-driven UI with strong typing. | Free & Open Source |
| **Styling & Icons** | Tailwind CSS + Lucide React | Modern dark aesthetic; lightweight utility styling. | Free & Open Source |
| **Code / SQL Editor** | Monaco Editor (`@monaco-editor/react`) | VS Code's editor engine: auto-completion, linting, syntax highlighting. | Free & Open Source |
| **Data Grid** | TanStack Table v8 + TanStack Virtual | Virtual DOM rendering — renders only visible rows (DOM stays fast even with 100k+ rows). | Free & Open Source |
| **Inter-Process Comm.** | Electron IPC (`contextBridge`) | Strict security boundary: UI cannot directly touch sockets/files without validation. | Built-in |
| **Database Drivers** | `better-sqlite3`, `pg`, `mysql2`, `ioredis`, `mongodb` | Industry-standard, fast native database connectors. | Free & Open Source |
| **AI Assistant Engine** | Ollama (`localhost:11434`) | 100% offline local AI (Llama 3 / Qwen Coder) — zero data leaks, zero API costs. | Free & Open Source |
| **Credential Security** | Electron `safeStorage` (OS Keychain) | Encrypts database passwords using Windows DPAPI / macOS Keychain. | Built-in |

---

## 3. High-Level Architecture

```
+---------------------------------------------------------------------------------+
|                               RENDERER PROCESS (UI)                             |
|  - Monaco Query Editor (Tabs)                                                   |
|  - Virtual Data Table (TanStack Virtual)                                        |
|  - Schema Explorer Tree (Databases, Tables, Columns)                            |
|  - AI Side-panel with Visual Diff Modal (Red vs Green)                          |
+---------------------------------------+-----------------------------------------+
                                        |
                            Electron IPC (contextBridge)
                           Typed Request / Response API
                                        |
+---------------------------------------+-----------------------------------------+
|                                MAIN PROCESS (Node.js)                           |
|  - Connection Manager (Pools for PG, MySQL, Mongo, Redis, SQLite)               |
|  - Streaming Export Engine (Direct DB -> Disk pipeline)                         |
|  - SafeStorage (Encrypted credentials)                                          |
|  - Dry-Run Transaction Engine (Rollback & compute mutation diff)               |
+---------------------------------------+-----------------------------------------+
                                        |
                       +----------------+----------------+
                       |                                 |
              Target Databases                     Local Ollama AI
       (Postgres, SQLite, Redis, etc.)            (localhost:11434)
```

---

## 4. Phased Implementation Roadmap

### 📍 Phase 1: Environment & Project Foundation
- **Step 1.1**: Verify local Node.js and npm versions.
- **Step 1.2**: Initialize monorepo structure (`src/main`, `src/preload`, `src/renderer`).
- **Step 1.3**: Configure TypeScript, Vite, Tailwind CSS, and build scripts.
- **Step 1.4**: Launch the first minimal "Hello OmniPulse" Electron window.

### 📍 Phase 2: Pluggable Database Driver Core
- **Step 2.1**: Define common `DatabaseDriver` TypeScript interface & connection configuration types.
- **Step 2.2**: Implement SQLite driver (`better-sqlite3`) as the reference local implementation.
- **Step 2.3**: Implement PostgreSQL driver (`pg`) with connection pooling.
- **Step 2.4**: Wire IPC bridge to test connection and execute basic `SELECT` queries from UI.

### 📍 Phase 3: Workbench UI & Virtualized Grid
- **Step 3.1**: Layout Shell: Collapsible sidebar, tabbed query area, bottom results panel.
- **Step 3.2**: Integrate Monaco Editor with SQL syntax highlight and multi-tab state.
- **Step 3.3**: Build Schema Explorer (Fetch databases, tables, columns and show as tree).
- **Step 3.4**: Integrate TanStack Virtual Grid for smooth 100k+ row display.

### 📍 Phase 4: Streaming Engine & Performance Optimizations
- **Step 4.1**: Keyset / Cursor-based pagination logic (avoiding heavy `OFFSET`).
- **Step 4.2**: Instant row count estimator using DB statistics (`pg_class.reltuples`).
- **Step 4.3**: Stream-to-Disk export handler (Direct DB query stream -> CSV/JSON file on disk).

### 📍 Phase 5: Zero-Blind-Write AI Assistant
- **Step 5.1**: Connect to local Ollama instance (`localhost:11434`).
- **Step 5.2**: Build Natural Language to SQL generation with schema context.
- **Step 5.3**: Dry-run transaction runner: execute `UPDATE`/`DELETE` inside an uncommitted transaction and compute row diffs.
- **Step 5.4**: Visual Diff Modal UI (Red = Old data, Green = New proposed data) + explicit approval before commit.

### 📍 Phase 6: Multi-DB Expansion & Polish
- **Step 6.1**: Implement Redis Key-Value inspector (TTL, types, memory footprint).
- **Step 6.2**: Implement MySQL & MongoDB drivers.
- **Step 6.3**: Secure password management using Electron `safeStorage`.
- **Step 6.4**: Final packaging & GitHub release auto-updater setup.

---

## 5. Development Principles
1. **One Step at a Time**: Never execute multi-step operations without user confirmation.
2. **Clarity First**: Explain the purpose of each step before execution.
3. **No Shortcuts / Placeholders**: Write fully-typed, production-quality code.
4. **Zero Unnecessary Cost**: Maximum reliance on free, open-source, and local resources.
