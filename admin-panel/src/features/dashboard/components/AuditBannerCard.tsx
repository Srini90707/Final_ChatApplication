import React from 'react'
import { Link } from 'react-router-dom'
import { FileText, ArrowRight } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { ROUTES } from '@/config/routes'

export const AuditBannerCard: React.FC = () => {
  return (
    <Card className="h-full flex flex-col justify-between p-6">
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-orange-50 dark:bg-orange-950/60 text-orange-500 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" strokeWidth={1.75} />
          </div>
          <div>
            <h4 className="text-sm font-bold text-stone-900 dark:text-stone-100">
              Audit Logging Active
            </h4>
            <p className="text-xs text-stone-500">All administrative interventions are recorded</p>
          </div>
        </div>
        <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed pt-1">
          Every status toggle, broadcast transmission, and feature flag modification is stamped with
          the administrator ID and IP address in compliance with security audit policies.
        </p>
      </div>
      <div className="pt-4 flex justify-end">
        <Link to={ROUTES.AUDIT_LOGS}>
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5 text-xs border-orange-200 hover:border-orange-300 hover:text-orange-600 dark:border-stone-700 dark:hover:text-orange-400"
          >
            Inspect Audit Logs <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </Link>
      </div>
    </Card>
  )
}
