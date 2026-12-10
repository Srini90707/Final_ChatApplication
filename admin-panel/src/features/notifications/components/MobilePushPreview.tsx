import React from 'react'
import { Smartphone, BellRing, Wifi, Battery } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { sanitizeSnippet } from '@/lib/sanitize'

interface MobilePushPreviewProps {
  title?: string
  body?: string
  highPriority?: boolean
  targetLabel?: string
}

export const MobilePushPreview: React.FC<MobilePushPreviewProps> = ({
  title,
  body,
  highPriority = true,
  targetLabel = 'All Registered Users',
}) => {
  return (
    <Card className="flex-1 flex flex-col border-[#E2E8F0] dark:border-stone-800 bg-white dark:bg-stone-900 shadow-xs rounded-xl">
      <CardHeader className="pb-4 border-b border-slate-100 dark:border-stone-800/80">
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle className="text-[18px] sm:text-[19px] font-semibold leading-[1.35] text-[#172033] dark:text-stone-100 flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 dark:bg-stone-800 text-[#64748B]">
                <Smartphone className="w-4 h-4" />
              </span>
              Live Notification Preview
            </CardTitle>
            <CardDescription className="text-[14px] font-normal leading-[1.5] text-[#64748B] dark:text-stone-400 mt-1">
              Preview how your notification appears on a mobile device.
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex-1 flex flex-col items-center justify-center py-6 px-5 bg-[#F8FAFC]/60 dark:bg-stone-950/30">
        {/* Realistic Compact Smartphone Frame */}
        <div className="w-full max-w-[290px] rounded-[28px] border-[6px] border-slate-800 bg-slate-900 p-3.5 text-white shadow-lg">
          {/* Top Notch / Status Bar */}
          <div className="flex items-center justify-between text-[10px] text-slate-300 px-1 mb-4 font-medium">
            <span>9:41</span>
            <div className="h-3.5 w-16 rounded-full bg-slate-950 border border-slate-800" />
            <div className="flex items-center gap-1.5">
              <Wifi className="w-3 h-3" />
              <Battery className="w-3.5 h-3.5" />
            </div>
          </div>

          {/* Lock Screen Time */}
          <div className="text-center mb-4">
            <div className="text-2xl font-light tracking-tight text-white">09:41</div>
            <div className="text-[10px] text-slate-400">Thursday, Dec 10</div>
          </div>

          {/* Push Notification Banner */}
          <div className="rounded-2xl bg-slate-800/95 border border-slate-700/80 p-3.5 shadow-md">
            <div className="flex items-center justify-between text-xs mb-2">
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 rounded-md bg-[#F97316] flex items-center justify-center text-[11px] font-bold text-white">
                  C
                </div>
                <span className="font-semibold text-white text-[12px] tracking-wide">ChatApp</span>
                {highPriority && (
                  <span className="inline-flex items-center gap-1 rounded bg-orange-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-orange-300">
                    <BellRing className="w-3 h-3" /> Urgent
                  </span>
                )}
              </div>
              <span className="text-[11px] text-slate-400">now</span>
            </div>

            <h5 className="text-[13px] font-semibold leading-[1.35] text-slate-100 line-clamp-1">
              {title ? sanitizeSnippet(title, 60) : 'Notification Title'}
            </h5>
            <p className="text-[12px] text-slate-300 mt-1 line-clamp-3 leading-[1.45]">
              {body
                ? sanitizeSnippet(body, 160)
                : 'Your announcement message will appear here in real time.'}
            </p>
          </div>

          {/* Home Indicator */}
          <div className="mt-5 flex justify-center">
            <div className="h-1 w-20 rounded-full bg-slate-700" />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
