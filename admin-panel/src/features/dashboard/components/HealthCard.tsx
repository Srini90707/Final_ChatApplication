import React from 'react'
import { Activity, Database, Server, CheckCircle2, ShieldCheck } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

interface HealthCardProps {
  health?: {
    apiStatus: 'HEALTHY' | 'DEGRADED' | 'DOWN'
    dbStatus: 'HEALTHY' | 'DEGRADED' | 'DOWN'
    lastBackup: string
    apiLatencyMs: number
    cpuUsage: number
    memoryUsage: number
  }
}

export function HealthCard({ health }: HealthCardProps) {
  if (!health) return null

  return (
    <Card className="h-full flex flex-col justify-between">
      <CardHeader className="pb-4 flex flex-row items-center justify-between">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <Activity className="w-4 h-4 text-orange-500" /> System Infrastructure Health
        </CardTitle>
        <Badge variant="success" className="text-xs px-2.5 py-0.5 rounded-full">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1.5 animate-pulse" />
          All Services Operational
        </Badge>
      </CardHeader>
      <CardContent className="space-y-4 pt-0">
        <div className="grid grid-cols-2 gap-3 text-sm">
          {/* Spring Boot REST API Status */}
          <div className="p-3 rounded-xl border border-border bg-stone-50/50 dark:bg-stone-900/30">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-1.5">
                <Server className="w-3.5 h-3.5 text-orange-500" /> REST API (8085)
              </span>
              <span className="text-xs font-semibold text-emerald-600 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> 99.98%
              </span>
            </div>
            <div className="flex items-baseline justify-between mt-2">
              <span className="text-xs font-medium text-stone-500">Latency</span>
              <span className="text-xs font-bold text-stone-900 dark:text-stone-100">{health.apiLatencyMs}ms</span>
            </div>
          </div>

          {/* PostgreSQL DB Status */}
          <div className="p-3 rounded-xl border border-border bg-stone-50/50 dark:bg-stone-900/30">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-orange-500" /> PostgreSQL 16
              </span>
              <span className="text-xs font-semibold text-emerald-600 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Connected
              </span>
            </div>
            <div className="flex items-baseline justify-between mt-2">
              <span className="text-xs font-medium text-stone-500">Pool Conn.</span>
              <span className="text-xs font-bold text-stone-900 dark:text-stone-100">12 / 50</span>
            </div>
          </div>
        </div>

        {/* CPU & Memory bars with orange gradient */}
        <div className="space-y-3.5 pt-1">
          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-stone-500 dark:text-stone-400">Server CPU Utilization</span>
              <span className="font-semibold text-stone-900 dark:text-stone-100">{health.cpuUsage}%</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-orange-400 via-orange-500 to-orange-600 rounded-full transition-all duration-500"
                style={{ width: `${health.cpuUsage}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-stone-500 dark:text-stone-400">JVM Heap Memory</span>
              <span className="font-semibold text-stone-900 dark:text-stone-100">{health.memoryUsage}% (512MB / 1024MB)</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-orange-400 via-orange-500 to-orange-600 rounded-full transition-all duration-500"
                style={{ width: `${health.memoryUsage}%` }}
              />
            </div>
          </div>
        </div>

        {/* Backup footer */}
        <div className="flex items-center justify-between text-xs pt-3 border-t border-border text-stone-500">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            Last Encrypted Backup
          </span>
          <span className="font-medium text-stone-900 dark:text-stone-100">{health.lastBackup}</span>
        </div>
      </CardContent>
    </Card>
  )
}
