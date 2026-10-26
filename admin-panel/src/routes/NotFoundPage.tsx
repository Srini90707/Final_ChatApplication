import React from 'react'
import { Link } from 'react-router-dom'
import { Home, SearchX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ROUTES } from '@/config/routes'

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-6 text-center bg-background">
      <div className="p-4 bg-muted rounded-full text-muted-foreground mb-4">
        <SearchX className="w-12 h-12" />
      </div>
      <h1 className="text-4xl font-extrabold text-foreground tracking-tight">404</h1>
      <h2 className="text-xl font-semibold text-foreground mt-2">Page Not Found</h2>
      <p className="mt-2 text-sm text-muted-foreground max-w-sm">
        The administration view or resource you are seeking does not exist or has been relocated.
      </p>
      <Link to={ROUTES.DASHBOARD} className="mt-6">
        <Button className="gap-2">
          <Home className="w-4 h-4" /> Return to Dashboard
        </Button>
      </Link>
    </div>
  )
}
