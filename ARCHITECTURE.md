# 🏛️ OmniPulse Studio — System Architecture & Data Flow (ARCHITECTURE.md)

This document details the internal systems design, inter-process communication (IPC), and data pipeline architectures.

---

## 1. High-Level Process Topology

```
+-----------------------------------------------------------------------------+
|                            Electron Window (Renderer)                       |
|   React 19  |  Monaco Editor  |  TanStack Virtual Data Grid  |  Lucide UI   |
+---------------------------------------+-------------------------------------+
                                        |
                 contextBridge IPC API: `window.api.db` & `window.api.ai`
                                        |
+---------------------------------------v-------------------------------------+
|                            Electron Main (Node.js)                          |
|                                                                             |
|  +------------------------+  +----------------------+  +-----------------+  |
|  | ConnectionPoolFactory  |  | StreamingExportPipe  |  | SafeStorage Key |  |
|  +-----------+------------+  +----------+-----------+  +--------+--------+  |
|              |                          |                       |           |
|  +-----------v--------------------------v-----------------------v--------+  |
|  |                      DatabaseDriver (Strategy Pattern)                |  |
|  |  - PostgresDriver (pg-query-stream)                                   |  |
|  |  - SQLiteDriver (better-sqlite3)                                      |  |
|  |  - MySQLDriver (mysql2/promise)                                       |  |
|  |  - RedisDriver (ioredis)                                              |  |
|  |  - MongoDriver (mongodb)                                              |  |
|  +--------------------------------------+--------------------------------+  |
+-----------------------------------------+-----------------------------------+
                                          |
                         +----------------+----------------+
                         |                                 |
                 Target Databases                   Local Ollama AI
          (TCP Sockets / Local Files)             (HTTP POST /api/chat)
```

---

## 2. Pluggable Database Driver Interface (Strategy Pattern)

Every supported database implements the unified `DatabaseDriver` interface:

```typescript
export interface QueryResult<T = Record<string, unknown>> {
  columns: Array<{ name: string; type: string }>;
  rows: T[];
  rowCount: number;
  executionTimeMs: number;
}

export interface DatabaseDriver {
  connect(config: ConnectionConfig): Promise<void>;
  disconnect(): Promise<void>;
  query(sql: string, params?: unknown[]): Promise<QueryResult>;
  getSchema(): Promise<DatabaseSchema>;
  streamQuery(sql: string, onChunk: (rows: unknown[]) => void): Promise<void>;
}
```

---

## 3. Zero-Blind-Write AI Flow

```
User Prompt ("Update discount for inactive users")
                   │
                   ▼
       Local Ollama (localhost:11434)
                   │
                   ▼ Generates SQL Mutation Query
       Main Process Dry-Run Simulator
                   │
   ┌───────────────┴──────────────────────────────┐
   │ 1. BEGIN TRANSACTION;                        │
   │ 2. Fetch affected rows BEFORE query (Old)    │
   │ 3. Execute Mutation Query                    │
   │ 4. Fetch affected rows AFTER query (New)     │
   │ 5. ROLLBACK TRANSACTION; (Zero commit)       │
   └───────────────┬──────────────────────────────┘
                   │
                   ▼
     Renderer Displays Visual Diff Modal
     - Old Row Data (Red highlight)
     - New Row Data (Green highlight)
                   │
    [User Review & Explicit Click "Apply"]
                   │
                   ▼
      Main Executes & Commits Mutation
```
