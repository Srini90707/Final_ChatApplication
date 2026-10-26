# ChatApp Production-Grade Admin Web Panel

A modern, high-performance, and feature-rich Admin Web Panel designed for managing the Chat Application ecosystem. Built with **React 18/19**, **Vite**, **TypeScript (Strict Mode)**, **Tailwind CSS**, **shadcn/ui**, **TanStack Query**, **Zustand**, and **React Router v6/v7**.

---

## 🌟 Key Features

1. **Brand-Aligned Auth & Session Security**:
   - Split layout with brand panel on the left and form on the right.
   - Email + Password login with auto-fill demo credentials, show/hide password, and "Remember me" option.
   - Memory access token storage (Zustand) with `auth-storage` persistent refresh token fallback.
   - Automatic 401 JWT refresh retry queue via Axios interceptors.
   - `ProtectedRoute` and `RoleGuard` (`SUPER_ADMIN`, `ADMIN`).
   - "Forgot Password" recovery flow and "Change Password" in settings.

2. **Executive Overview Dashboard**:
   - 6 Key Stat Cards: Total Users, Active Today, New Signups (7d), Total Messages, Reported Items, Online Now (each with trend percentage).
   - Interactive Recharts Daily Signups Area Chart (7 / 30 / 90-day time filter).
   - Messages Sent Per Day Bar Chart.
   - Real-time System Health Card (Spring Boot REST API latency, PostgreSQL pool, CPU & JVM Heap memory bars, last encrypted backup).
   - Recent signups table and recent abuse reports list with quick actions.

3. **User Lifecycle & Device Management**:
   - Server-side paginated, searchable (name, phone `+91...`, email), and filterable (Active, Suspended, Banned, Deleted) TanStack table.
   - User Detail Side Drawer: profile avatar, phone, registered date, last active, messages/media statistics, client device info (iOS/Android/Web, build version, IP address), and moderation violation history.
   - Action controls with `ConfirmDialog`: **Suspend Account**, **Permanently Ban**, **Reactivate**, **Soft Delete**, and **Force Logout** (session revocation).

4. **Abuse Reports & Content Moderation**:
   - Moderation tickets queue with priority badges (`Urgent`, `High`, `Medium`, `Low`) and statuses (`Pending`, `Reviewed`, `Action taken`, `Dismissed`).
   - Detail inspection modal with sanitized reported snippets (XSS protected) and moderation resolution notes.

5. **Privacy-Preserving Message Analytics**:
   - **Zero-Knowledge Admin Compliance**: Admins cannot browse or read private user chat content by default.
   - Aggregate delivery volumes, average latency, peak activity window, and media payload breakdown (Text, Images, Voice Notes, Documents/PDFs, Videos).

6. **Broadcast Push Notifications**:
   - Compose push announcements with target audience segmentation (`All Users`, `Active 7 Days`, `Inactive 30+ Days`).
   - Real-time interactive Mobile Push Lock Screen live preview.
   - Delivery rate and read-receipt metrics history table.

7. **System Configuration & Feature Flags**:
   - Emergency **Maintenance Mode** toggle with custom user-facing downtime banner.
   - Minimum supported SemVer version and **Force-Update** enforcement.
   - Live feature flags: Voice Calling, Video Calling, Group Chats, 24h Stories, Media Upload Limit (MB), Max Group Members.

8. **Administrative Audit Logs**:
   - Immutable audit trail tracking every administrative intervention (who, action code, target, details, IP address, timestamp).

9. **Out-of-the-Box Mock Mode (`VITE_USE_MOCK=true`)**:
   - Fully interactive offline mock data store backed by LocalStorage. Actions like bans, status updates, config modifications, and broadcasts persist across page reloads without requiring backend setup!

---

## 🛠️ Technology Stack

| Layer | Technology |
|---|---|
| **Framework** | React 19 + Vite 8 + TypeScript (Strict) |
| **Styling** | Tailwind CSS v3 + CSS Variables (Dark/Light mode) |
| **Components** | shadcn/ui design patterns + Lucide React icons |
| **Routing** | React Router v7 Data Router (Lazy-loaded code splitting) |
| **State Management** | TanStack Query v5 (Server cache) + Zustand (Auth/UI) |
| **HTTP Client** | Axios with request/response Bearer interceptors & 401 retry queue |
| **Form & Validation** | React Hook Form + Zod |
| **Visualization** | Recharts (Responsive area and bar charts) |
| **Data Tables** | TanStack Table v9 (Sortable, filterable, paginated) |

---

## 📁 Feature-Based Folder Structure

```
admin-panel/
├── public/
├── src/
│   ├── app/                      # App shell, Providers (QueryClient, ErrorBoundary), Router
│   ├── assets/                   # Static logos and assets
│   ├── components/
│   │   ├── ui/                   # shadcn primitives (button, input, card, dialog, badge, select, switch, textarea, table, tabs, dropdown-menu)
│   │   ├── layout/               # Sidebar, Topbar, PageHeader, DashboardLayout, AuthLayout
│   │   └── common/               # DataTable, StatCard, EmptyState, ConfirmDialog, Loader, ErrorBoundary
│   ├── config/                   # env.ts, constants.ts, routes.ts, queryKeys.ts
│   ├── features/
│   │   ├── auth/                 # api, hooks, pages, schemas, store (Zustand), types
│   │   ├── dashboard/            # api, hooks, components (charts, health card), pages
│   │   ├── users/                # api, hooks, components (user detail drawer), pages, schemas, types
│   │   ├── reports/              # api, hooks, components (moderation modal), pages
│   │   ├── messages/             # api, hooks, pages (privacy analytics)
│   │   ├── notifications/        # api, hooks, pages (broadcast composer & history), schemas
│   │   ├── app-config/           # api, hooks, pages (maintenance & feature flags)
│   │   ├── audit-logs/           # api, hooks, pages (action audit trail)
│   │   └── settings/             # pages (admin profile, change password, theme toggle)
│   ├── hooks/                    # Shared hooks (useDebounce, useDisclosure, useTheme)
│   ├── lib/                      # api-client.ts, auth-storage.ts, mock-data.ts, formatters.ts, utils.ts
│   ├── routes/                   # ProtectedRoute, RoleGuard, NotFoundPage, ForbiddenPage, router definitions
│   ├── types/                    # Global TypeScript interfaces
│   ├── main.tsx
│   └── index.css
├── docs/
│   └── API_CONTRACT.md           # Spring Boot REST API contract specifications
├── .env.example
├── .env
├── package.json
├── tailwind.config.ts
├── tsconfig.app.json
├── vite.config.ts
└── README.md
```

---

## 🚀 Getting Started

### 1. Prerequisites
- **Node.js**: v18.0.0 or higher
- **npm** or **pnpm** or **yarn**

### 2. Installation
Navigate into the `admin-panel` directory and install dependencies:
```bash
cd admin-panel
npm install
```

### 3. Environment Setup
The project includes pre-configured `.env` and `.env.example` files:
```env
# URL where your Spring Boot backend runs
VITE_API_BASE_URL=http://localhost:8085

# Enable interactive mock data store (set to false to connect directly to Spring Boot REST APIs)
VITE_USE_MOCK=true

# Application branding title
VITE_APP_TITLE=ChatApp Admin Portal
```

### 4. Running the Development Server
```bash
npm run dev
```
Open your browser at **`http://localhost:5173`**.

---

## 🔑 Demo Credentials

When `VITE_USE_MOCK=true` is enabled:
- **Email**: `admin@chatapp.io`
- **Password**: `admin123`
*(A convenient **"Auto-fill Demo Credentials"** button is also available on the login screen).*

---

## 🧪 Build & Type-Check Verification

To test strict TypeScript compliance and generate a production build:
```bash
npm run build
```
To preview the production bundle locally:
```bash
npm run preview
```

---

## 🌐 Free Production Deployment (Vercel & Netlify)

### Deploying to Vercel
1. Install the Vercel CLI: `npm i -g vercel` or link your GitHub repository on [vercel.com](https://vercel.com).
2. Set the **Root Directory** to `admin-panel`.
3. Build Settings:
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
4. In Environment Variables, configure:
   - `VITE_API_BASE_URL`: `https://api.yourdomain.com` (your hosted Spring Boot server URL)
   - `VITE_USE_MOCK`: `false` (or `true` for a demo deployment)
5. Add a `vercel.json` rewrite rule for single page application routing:
   ```json
   {
     "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
   }
   ```

### Deploying to Netlify
1. Connect repository on [netlify.com](https://netlify.com).
2. Base directory: `admin-panel`
3. Build command: `npm run build`
4. Publish directory: `admin-panel/dist`
5. Create a `public/_redirects` file with:
   ```
   /*    /index.html   200
   ```
