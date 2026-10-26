import React from 'react'
import { Link } from 'react-router-dom'
import { Home, ShieldAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ROUTES } from '@/config/routes'

export function ForbiddenPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-6 text-center bg-background">
      <div className="p-4 bg-destructive/10 text-destructive rounded-full mb-4">
        <ShieldAlert className="w-12 h-12" />
      </div>
      <h1 className="text-4xl font-extrabold text-foreground tracking-tight">403</h1>
      <h2 className="text-xl font-semibold text-foreground mt-2">Access Denied</h2>
      <p className="mt-2 text-sm text-muted-foreground max-w-sm">
        You do not possess the necessary administrative permissions (SUPER_ADMIN) to view or modify this resource.
      </p>
      <Link to={ROUTES.DASHBOARD} className="mt-6">
        <Button className="gap-2">
          <Home className="w-4 h-4" /> Return to Dashboard
        </Button>
      </Link>
    </div>
  )
}
