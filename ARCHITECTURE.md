# FARAI — Architecture Guide

This repository follows a layered React + Vite architecture with clear separation between UI components, page views, state/hooks, domain services, constants, and pure utilities.

## Directory Structure

```text
├── public/                     # Static assets (logo, robot.gif, previews, face-api models)
├── mcp-server/                 # Google Workspace MCP server (Calendar / Meet / Reminders)
├── src/
│   ├── components/             # Reusable UI & feature components + barrel export (index.js)
│   │   ├── BulkEmployeeImportModal.jsx
│   │   ├── PaginationFooter.jsx
│   │   ├── AdminRagChat.jsx
│   │   ├── WorkspaceCollabPanel.jsx
│   │   ├── MeetingAlertMonitor.jsx
│   │   ├── EmployeeLayout.jsx
│   │   ├── Sidebar.jsx
│   │   ├── TopBar.jsx
│   │   ├── ThemeToggle.jsx
│   │   └── BrandLogo.jsx
│   ├── constants/              # Single source of truth for app routes & storage keys
│   │   ├── routes.js
│   │   └── storageKeys.js
│   ├── context/                # React Context definitions & providers (Auth, Theme)
│   ├── hooks/                  # Reusable custom hooks + barrel export (index.js)
│   │   ├── useAuth.js
│   │   ├── useTheme.js
│   │   └── usePagination.js
│   ├── lib/                    # External SDK client initialization (Supabase)
│   ├── services/               # Data-access & mutation layer + barrel export (index.js)
│   │   ├── employeeService.js  # Employee CRUD cache helpers & resilient bulk import
│   │   └── index.js            # Re-exports employeeService & taskService
│   ├── utils/                  # Pure helpers & specialized integrations
│   │   ├── dateUtils.js
│   │   ├── faceApi.js
│   │   ├── taskService.js
│   │   ├── byokLlmClient.js
│   │   ├── hybridRagEngine.js
│   │   └── googleWorkspaceMcpClient.js
│   ├── pages/
│   │   ├── Home/
│   │   ├── admin/              # Manager/Admin routes (Overview, Employees, Tasks, Attendance)
│   │   └── employee/           # Employee portal routes (Login, Attendance, Dashboard, Reports)
│   ├── App.jsx                 # Route tree & role-based ProtectedRoute guards
│   ├── main.jsx                # Application entry point
│   └── index.css               # Design tokens & light/dark theme styles
├── .env.example                # Environment variable template (no secrets)
├── ARCHITECTURE.md
└── README.md
```

## Key Engineering Conventions

1. **Multi-tenant scoping:** All manager/admin queries filter `employees.admin_id = user.id`. Employees can belong to multiple company sites using the same credentials.
2. **Centralized pagination:** Every data table uses `usePagination(items, pageSize)` + `<PaginationFooter />` with consistent rows-per-page dropdown, page clamping, and filter reset behavior.
3. **Resilient bulk import:** `bulkInsertEmployees()` performs a fast batch insert first and falls back to per-row inserts if a unique constraint conflict occurs, reporting exact failed rows without losing valid entries.
4. **Constants over magic strings:** Route paths and `localStorage` keys live in `src/constants/`.
5. **Static asset base paths:** Public assets use `import.meta.env.BASE_URL` so builds work on both root deployments (Vercel/local) and subpath deployments (GitHub Pages).
