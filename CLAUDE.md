# OmniPulse Studio — Claude & Developer Reference (CLAUDE.md)

This file documents operational commands, code style rules, and testing workflows for OmniPulse Studio.

---

## 1. Primary Commands

```bash
# Start local Electron development with Hot Module Reloading (HMR)
npm run dev

# TypeScript type check (Main, Preload, and Renderer)
npx tsc --noEmit

# Production build (bundles main, preload, and renderer into dist/)
npm run build
```

---

## 2. Code Quality & Architecture Conventions

- **Strict TypeScript**: Always define explicit interfaces or types. No `any` casting unless strictly required by 3rd-party un-typed libraries.
- **Process Separation**:
  - `src/main`: Node.js environment only. Native DB drivers, disk streams, OS credentials.
  - `src/preload`: `contextBridge` exposed typed APIs only.
  - `src/renderer`: Pure UI. Never use Node.js `fs`, `path`, or `net` directly.
- **Error Handling**: Every DB query and IPC handler must be wrapped in `try/catch` and return standardized `{ success: boolean, data?: T, error?: string }` responses.
- **Styling**: Tailwind CSS utility classes; avoid inline styles.

---

## 3. Database Security Protocol

- Never execute queries with raw unescaped string interpolation. Always use parameterized queries (`$1`, `?`).
- Destructive operations (`UPDATE`, `DELETE`, `DROP`, `ALTER`) triggered by AI must execute in a preview transaction with rollback first to calculate diffs.
