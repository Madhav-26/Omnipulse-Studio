# OmniPulse Studio

**OmniPulse Studio** is a high-performance, open-source desktop database client built with **Electron**, **React 19**, **TypeScript**, and **Monaco Editor**. Inspired by modern analytical workbenches like Databricks, it supports **SQLite**, **PostgreSQL**, and **MySQL** with a **Zero-Blind-Write** mutation safety protocol.

---

## Key Features

- **Multi-Database Pluggable Drivers (Strategy Pattern)**
  - **SQLite** (`better-sqlite3` with WAL mode & foreign keys enabled, plus native OS file browser).
  - **PostgreSQL** (`pg` connection pooling, SSL/TLS mode toggle, and `information_schema` introspection).
  - **MySQL** (`mysql2/promise` connection pooling and `information_schema` introspection).
- **Validated Connection Workflow**
  - Dedicated **Test Connection** verification before connecting, surfacing exact connection errors (host unreachable, authentication failed, database not found).
  - **Connect** stays disabled until the connection test succeeds.
  - Save and reuse connection profiles across sessions.
- **Zero-Blind-Write Mutation Guard**
  - Mutating SQL queries (`UPDATE`, `DELETE`, `INSERT`, `DDL`) run inside an uncommitted transaction dry-run (`BEGIN` ... `ROLLBACK`) to preview a **Visual Row Diff (Red = Old, Green = New)** before committing changes.
- **Databricks-Style Analytical Workbench**
  - Offline-bundled **Monaco SQL Editor** (`@monaco-editor/react` + `monaco-editor`) with custom dark and light themes (`Ctrl/Cmd + Enter` execution).
  - Multi-tab SQL worksheets with inline rename and right-click context menu (`Copy path`, `Rename`, `Delete`).
  - Functional sidebar views: **+ New**, **Home**, **Workspace**, **Recents** (session query audit log), **Dashboards** (live schema & connection telemetry), and **SQL Editor**.
  - **AI Assistant Side-Panel** for conversational guidance, schema inspection, and one-click SQL insertion into the active editor tab.
- **High-Speed Stream-to-Disk Exporter**
  - Streams large query result sets directly to `.csv` or `.json` files on disk via Node.js stream pipelines without loading the entire dataset into memory.
- **OS Keychain Credential Security**
  - Encrypts database passwords using Electron `safeStorage` (Windows DPAPI / OS keychain) into a local `.credentials.vault`.
- **Strict Electron IPC Security**
  - `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true` with all database operations routed through a typed `contextBridge` API (`window.api`).

---

## Tech Stack

- **Desktop Runtime:** Electron, Vite (`vite-plugin-electron`), TypeScript
- **Frontend:** React 19, Monaco Editor, Lucide React
- **Database Drivers:** `better-sqlite3`, `pg`, `mysql2`
- **Testing:** Node.js built-in test runner (`node --test`)

---

## Project Structure

```text
src/
├── main/
│   ├── index.ts                 # Electron main process, window lifecycle & IPC handlers
│   ├── db/
│   │   ├── index.ts             # ConnectionManager singleton & driver factory
│   │   ├── types.ts             # Unified DatabaseDriver, QueryResult & Schema interfaces
│   │   ├── aiSafety.ts          # Zero-Blind-Write operation detector & diff types
│   │   ├── streamExport.ts      # Stream-to-disk CSV/JSON export engine
│   │   └── drivers/
│   │       ├── sqlite.ts        # SQLite driver (WAL mode + dry-run simulation)
│   │       ├── postgres.ts      # PostgreSQL driver (pg pool + dry-run simulation)
│   │       └── mysql.ts         # MySQL driver (mysql2 pool + dry-run simulation)
│   └── security/
│       └── keychain.ts          # OS keychain encryption via Electron safeStorage
├── preload/
│   └── index.ts                 # Typed contextBridge IPC API exposed to renderer
└── renderer/
    ├── main.tsx                 # React entry point
    └── App.tsx                  # Workbench UI, Monaco Editor, Modals & AI Assistant
```

---

## Getting Started

### 1. Install Dependencies

```bash
npm install
```

### 2. Run in Development Mode

```bash
npm run dev
```

### 3. Typecheck & Production Build

```bash
npm run build
```

---

## Running Tests

Run the automated backend unit tests using Node.js native TypeScript support:

```bash
node --experimental-strip-types --test test_sqlite.test.ts test_factory.test.ts test_ai_safety.test.ts test_stream_export.test.ts test_keychain.test.ts
```

---

## License

MIT
