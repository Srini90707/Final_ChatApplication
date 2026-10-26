import React, { lazy, Suspense } from 'react'
import { createBrowserRouter, Navigate } from 'react-router-dom'
import { ROUTES } from '@/config/routes'
import { ProtectedRoute } from './ProtectedRoute'
import { NotFoundPage } from './NotFoundPage'
import { ForbiddenPage } from './ForbiddenPage'
import { DashboardLayout } from '@/components/layout/DashboardLayout'
import { AuthLayout } from '@/components/layout/AuthLayout'
import { Loader } from '@/components/common/Loader'

// Lazy-loaded route pages via feature barrels
const LoginPage = lazy(() => import('@/features/auth').then((m) => ({ default: m.LoginPage })))
const ForgotPasswordPage = lazy(() =>
  import('@/features/auth').then((m) => ({ default: m.ForgotPasswordPage }))
)
const DashboardOverviewPage = lazy(() =>
  import('@/features/dashboard').then((m) => ({ default: m.DashboardOverviewPage }))
)
const BroadcastPage = lazy(() =>
  import('@/features/notifications').then((m) => ({ default: m.BroadcastPage }))
)
const AppConfigPage = lazy(() =>
  import('@/features/app-config').then((m) => ({ default: m.AppConfigPage }))
)
const AuditLogsPage = lazy(() =>
  import('@/features/audit-logs').then((m) => ({ default: m.AuditLogsPage }))
)
const SettingsPage = lazy(() =>
  import('@/features/settings').then((m) => ({ default: m.SettingsPage }))
)

const withSuspense = (Component: React.ComponentType) => (
  <Suspense fallback={<Loader fullScreen text="Loading portal view..." />}>
    <Component />
  </Suspense>
)

export const router = createBrowserRouter([
  // Public Auth Routes
  {
    element: <AuthLayout />,
    children: [
      { path: ROUTES.LOGIN, element: withSuspense(LoginPage) },
      { path: ROUTES.FORGOT_PASSWORD, element: withSuspense(ForgotPasswordPage) },
    ],
  },

  // Protected Dashboard Routes
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <DashboardLayout />,
        children: [
          { path: ROUTES.DASHBOARD, element: withSuspense(DashboardOverviewPage) },
          { path: ROUTES.NOTIFICATIONS, element: withSuspense(BroadcastPage) },
          { path: ROUTES.APP_CONFIG, element: withSuspense(AppConfigPage) },
          { path: ROUTES.AUDIT_LOGS, element: withSuspense(AuditLogsPage) },
          { path: ROUTES.SETTINGS, element: withSuspense(SettingsPage) },
        ],
      },
    ],
  },

  // Error & Fallback Routes
  { path: ROUTES.FORBIDDEN, element: <ForbiddenPage /> },
  { path: ROUTES.NOT_FOUND, element: <NotFoundPage /> },
  { path: '*', element: <Navigate to={ROUTES.NOT_FOUND} replace /> },
])
