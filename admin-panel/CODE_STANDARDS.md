# ChatApp Admin Console — Code Standards & Engineering Guidelines

This document outlines the architectural patterns, styling conventions, and code quality standards required for all contributions to the ChatApp Admin Console.

---

## 1. Component & Function Rules

- **Single Responsibility**: Every component does ONE job.
- **Line Length Limits**:
  - Maximum **120 lines** for any React component.
  - Maximum **150 lines** for any source file.
  - Aim for helper functions under **20 lines**.
- **Separation of Concerns**:
  - Components are strictly presentational / view layer.
  - Never mix data-fetching or complex business logic directly inside JSX.
  - Move stateful logic and data transformations into custom hooks (`useXxx`) or pure helper functions in `lib/` or `utils/`.
- **Nesting**:
  - Early returns are preferred. Maximum 2 levels of indentation/nesting.
- **Export Standards**:
  - Named exports for all components and utility functions (`export function MyComponent()`).
  - Default exports are reserved solely for lazy-loaded route pages.
  - Feature-level barrel exports (`index.ts`) for clean encapsulation.

---

## 2. Reusable UI Components

Prefer generic components over ad-hoc JSX:
- `StatCard`: Standardized metric card supporting titles, icons, values, and trend indicators (with invert support).
- `StatusBadge`: Generic status pill with configurable variants and dot indicators.
- `FormField`: Accessible wrapper standardizing label, hint, error messaging, and optional badges.
- `SectionCard`: Container card with standard icon, title, description, and action slots.
- `DataTable`: Generic typed table with sorting, search filtering, pagination, and skeleton loading.
- `PageHeader`: Clean header with title, description, and breadcrumbs/action buttons.
- `EmptyState`: Standardized placeholder with icon, message, and call-to-action button.
- `ConfirmDialog`: Modal confirmation for destructive operations.

---

## 3. TypeScript & Type Safety

- **Strict Mode**: Enabled at all times in `tsconfig.json`.
- **Zero `any`**: Never use `any`. Use `unknown`, generics, or concrete types.
- **Zod Validation**:
  - All forms validated with Zod schemas; infer TypeScript types with `z.infer<typeof schema>`.
  - Runtime environment variables parsed and validated via Zod in `src/config/env.ts`.
- **API Contracts**:
  - Centralized TypeScript interfaces in `src/types/index.ts`.
  - Standardized error parsing with `parseApiError()` and `AppError`.

---

## 4. State Management & Data Layer

- **Server State**: Managed via TanStack Query (`@tanstack/react-query`).
  - Centralize query keys per feature (`QUERY_KEYS.feature.all`, `QUERY_KEYS.feature.detail(id)`).
  - Set sensible `staleTime` and avoid redundant re-renders.
  - Centralized axios instance in `src/lib/api-client.ts` with auto-refreshing auth interceptors.
- **Client State**:
  - Auth, theme, and global UI state managed via Zustand stores (`src/features/auth/stores/useAuthStore.ts`, `src/hooks/useTheme.ts`).
  - Storage access strictly encapsulated inside `src/lib/auth-storage.ts` using `STORAGE_KEYS`.

---

## 5. Styling & Theme Tokens

- **Palette**: Orange & White theme using CSS variable tokens defined in `src/index.css` and mapped in `tailwind.config.ts`:
  - `--primary`: `#F97316` (orange-500)
  - `--primary-hover`: `#EA580C` (orange-600)
  - `--primary-soft`: `#FFF7ED` (orange-50)
  - `--primary-border`: `#FED7AA` (orange-200)
- **Class Merging**: Always use `cn(...)` from `src/lib/utils.ts` for dynamic or conditional Tailwind classes.
- **No Hardcoded Values**:
  - Use semantic color classes (`text-foreground`, `bg-card`, `border-border`).
  - Constants (storage keys, query keys, pagination defaults) live in `src/config/constants.ts`.

---

## 6. Testing & Tooling

- **Testing**:
  - Framework: Vitest + React Testing Library (`jsdom` environment).
  - Pure functions, formatting utilities, schema validations, and UI components have dedicated unit tests (`*.test.ts`, `*.test.tsx`).
- **NPM Scripts**:
  - `npm run typecheck` — Runs `tsc -b` with strict checking.
  - `npm run lint` — Runs fast AST linting via Oxlint.
  - `npm run test` — Runs Vitest test suites.
  - `npm run format` — Formats source files with Prettier.
  - `npm run build` — Typecheck + Vite production bundle.
